# Put CA Attack View online

The site is a folder of static files. A visitor reaches it like this:

Cloudflare (HTTPS) → Cloudflare Tunnel → nginx on the Pi, port 8085 → the files

The tunnel connects outwards from the Pi, so you don't open any ports on your router. nginx listens only to the Pi itself, so nothing else on your network can reach the site directly.

This guide uses `attack-view.mellorsec.co.uk`. The app needs an address of its own, not a folder of another site. To use a different one, change it in `nginx.conf` and all three `wrangler.toml` files too.

## First time

1. Download `ca-attack-view.tar.gz` from the [latest release](https://github.com/JackMellor321/ca-attack-view/releases/latest) and copy it to the Pi:

   ```
   scp ca-attack-view.tar.gz pi@your-pi:/tmp/
   ```

2. On the Pi, unpack it into a folder named after the version, then point `current` at it:

   ```
   VERSION=0.4.0
   sudo mkdir -p /var/www/ca-attack-view/$VERSION
   sudo tar -xzf /tmp/ca-attack-view.tar.gz --no-same-owner -C /var/www/ca-attack-view/$VERSION
   sudo ln -sfn /var/www/ca-attack-view/$VERSION /var/www/ca-attack-view/current
   ```

3. Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/ca-attack-view` on the Pi. It needs no certificate, because Cloudflare handles HTTPS.

4. Turn it on:

   ```
   sudo ln -s /etc/nginx/sites-available/ca-attack-view /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

5. Check that the Pi serves it. This should print `200`:

   ```
   curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: attack-view.mellorsec.co.uk' http://127.0.0.1:8085/
   ```

6. Add the address to the tunnel you already have, as below.

## Add it to your tunnel

A tunnel gets its settings from the Cloudflare dashboard or from a file on the Pi. To find out which, run this on the Pi:

```
systemctl cat cloudflared | grep -c -- --token
```

It only counts matching lines, so it doesn't show your token. Don't paste the token anywhere, because anyone who has it can run your tunnel.

| Answer | Your tunnel is set up in |
|---|---|
| 1 or more | The dashboard |
| 0 | A file on the Pi |
| An error | Neither as a normal service. It may run in Docker, where `127.0.0.1` means the container and not the Pi, so these steps need changing |

### In the dashboard

1. In Cloudflare, go to **Networking**, then **Tunnels**, and select your tunnel.
2. Under **Routes**, select **Add route**, then **Published application**.
3. Enter `attack-view` as the subdomain and choose `mellorsec.co.uk`.
4. For **Service URL**, enter `http://127.0.0.1:8085`, then select **Add route**.
5. Under **DNS** for the domain, check that `attack-view` is listed and proxied. If it's missing, add a CNAME called `attack-view` that points to `<tunnel ID>.cfargotunnel.com`.

Cloudflare's [setup page](https://developers.cloudflare.com/tunnel/get-started/) shows the same steps.

### In a file on the Pi

1. Open the file, usually `/etc/cloudflared/config.yml`. Add these two lines above the last rule. That one has no hostname, and it has to stay last:

   ```yaml
     - hostname: attack-view.mellorsec.co.uk
       service: http://127.0.0.1:8085
   ```

2. Check the file, using its real path:

   ```
   sudo cloudflared tunnel --config /etc/cloudflared/config.yml ingress validate
   ```

3. Point the address at the tunnel, using the name or ID from `cloudflared tunnel list`:

   ```
   cloudflared tunnel route dns <tunnel name> attack-view.mellorsec.co.uk
   ```

4. Restart the tunnel. Your main site drops out for a few seconds while it reconnects:

   ```
   sudo systemctl restart cloudflared
   ```

Cloudflare's [configuration file page](https://developers.cloudflare.com/tunnel/advanced/local-management/configuration-file/) covers the format.

## Update automatically

GitHub can't push to the Pi, because nothing on the Pi is open to the internet. Instead, the Pi checks for a new release every hour and puts it online. It checks the download against GitHub's checksum first. If anything goes wrong, the current version stays up.

1. Create a [GitHub token](https://github.com/settings/personal-access-tokens/new?name=ca-attack-view-pi&expires_in=366&contents=read) that can only read this repository. Under **Repository access**, choose **Only select repositories** and pick `ca-attack-view`. The Pi can't read a private repository without it. If the repository is public, the token still works, and GitHub allows more requests with one.

2. On your PC, from the repository folder:

   ```
   scp -r deploy/auto-update pi@your-pi:/tmp/
   ```

3. On the Pi, install it:

   ```
   sudo apt install -y jq
   sudo install -m 755 /tmp/auto-update/ca-attack-view-update /usr/local/sbin/
   sudo install -m 644 /tmp/auto-update/ca-attack-view-update.service /tmp/auto-update/ca-attack-view-update.timer /etc/systemd/system/
   sudo install -d -m 700 /etc/ca-attack-view
   ```

4. Save the token. Run this line by itself, paste the token and press Enter. Nothing shows as you paste:

   ```
   read -rsp 'Token: ' T && echo "$T" | sudo tee /etc/ca-attack-view/github-token > /dev/null; unset T
   ```

5. Turn it on and try it:

   ```
   sudo systemctl daemon-reload
   sudo systemctl enable --now ca-attack-view-update.timer
   sudo systemctl start ca-attack-view-update
   journalctl -u ca-attack-view-update -n 5 --no-pager
   ```

   The log should say that the version is online.

To update straight away, run `sudo systemctl start ca-attack-view-update`. The token lasts a year. When it runs out, the site stays up but stops updating, and the log says so. Create a new one and repeat step 4.

## Update or go back by hand

| To | Do this |
|---|---|
| Update | Repeat steps 1 and 2 of "First time" with the new version number |
| Go back | Run the `ln -sfn` line with the older version number. If automatic updates are on, first run `sudo systemctl disable --now ca-attack-view-update.timer`, or the next check puts the latest version back |

nginx doesn't need a reload for either.

## Check it

```
curl -sI https://attack-view.mellorsec.co.uk/ | grep -i content-security-policy
```

The answer should include `connect-src 'none'`. That line makes the browser refuse background uploads from the page. It can still ask this site for a file, which is how reports are counted.

Cloudflare can add things of its own to a page:

| Feature | What it does here | What to do |
|---|---|---|
| Web Analytics | Adds a script. The security policy refuses to run it | Nothing. `no-transform` in `nginx.conf` [stops it being added](https://developers.cloudflare.com/web-analytics/faq/) |
| Rocket Loader, Email Obfuscation | Change scripts and addresses in the page | If either is on, turn it off for this address with a [configuration rule](https://developers.cloudflare.com/rules/configuration-rules/settings/) |
| Bot Fight Mode | Adds a script. The security policy refuses to run it, which shows as an error in the browser console | Nothing. The error is harmless |
| Network Error Logging | Asks browsers to tell Cloudflare when the site fails to load. The security policy can't stop this | Turn it off for the domain under [**Network**](https://developers.cloudflare.com/network-error-logging/get-started/) |

## Count visits

The counter on the main mellorsec.co.uk site works by the page sending a request to `/api/views`. This page isn't allowed to send requests, so it has a counter of its own.

`visit-counter` is a small Cloudflare Worker. It counts each page view as the page passes through Cloudflare, so the page itself sends nothing for this. It works the same with a tunnel.

| It records | It never records |
|---|---|
| A total for each day | The time of day, or the IP address |
| The name of the site that linked here | Browser or device |
| | Cookies, or anything that links two visits |

It counts page views, not people, so one person who visits twice counts as two. It skips clients that say they are bots.

1. On your PC, from the repository folder:

   ```
   cd deploy/visit-counter
   npx.cmd wrangler@latest login
   npx.cmd wrangler@latest deploy
   ```

   The first deploy also creates the database, stored in the EU. If it asks whether to create it, say yes.

2. In Cloudflare, open the Worker's route and set its failure mode to **Fail open**. The free plan covers [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/) across all your Workers. After that, fail open keeps the site up and only stops the counting. Check this again each time you deploy.

### Count visits to Way In

[Way In](https://way-in.mellorsec.co.uk) uses the same Worker with its own settings and database. From `deploy/visit-counter`:

```
npx.cmd wrangler@latest deploy --config way-in.toml
```

Then set its route to **Fail open** too. Way In has many pages, so moving from one to another isn't counted again. CA Attack View and Way In never send their address to the sites they link to, so a visit from one to the other shows as "another mellorsec.co.uk site".

### See the visits

The easiest way to see the numbers is [the stats page](#see-all-the-stats-together). You can also sign in to Cloudflare, open **Storage & databases**, then **D1 SQLite Database**, select `ca-attack-view-visits`, then **Explore Data**, then `visits`. The table appears once the first visit is counted.

The totals never expire. They stay until you delete them.

If you don't use the counter, take visits out of "Visits and opened reports are counted without cookies." in `src/App.svelte`.

## Count opened reports

`report-counter` is a small Cloudflare Worker that keeps one number: how many reports people have opened from their own export. Sample reports aren't counted.

The page asks for a blank image at `/report-opened`, and the Worker adds one to the total. The address never changes, and nothing from the export or the results goes with it. To check, open the browser's developer tools, select **Network**, then load an export. Someone who doesn't want to be counted can untick the box under the upload area.

| It saves | It never saves |
|---|---|
| One total | The date or time, IP address, browser, or anything from an export |

**Deploy this before you release a version of the site that uses it.** Until then, reports still work but aren't counted.

```
cd deploy/report-counter
npx.cmd wrangler@latest login
npx.cmd wrangler@latest deploy
```

The first deploy also creates the database, stored in the EU. If it asks whether to create it, say yes.

To see the number, sign in to Cloudflare, open **Storage & databases**, then **D1 SQLite Database**, select `ca-attack-view-reports`, then **Explore Data**, then `reports`. The table appears once the first report is counted. Or run this from the same folder:

```
npx.cmd wrangler@latest d1 execute ca-attack-view-reports --remote --command "SELECT opened FROM reports"
```

It counts reports, not people, so someone who opens three counts as three. A script could add to it, so treat it as a rough guide.

## See which companies use it

`company-names` is a second small Cloudflare Worker. It runs one page, `/company`, where a visitor can choose to send their company's name. The report links to it, but doesn't send the name or anything else itself.

| It saves | It never saves |
|---|---|
| The company name, as typed | Anything from an export or a report |
| The date | IP address, browser, or the time of day |

**Deploy this before you release a version of the site that links to it.** Until then, the link leads to a missing page.

1. In Cloudflare, open **Turnstile** and add a widget. Turnstile is Cloudflare's check that a visitor is a person. Name it `Company name form`, add the hostname `attack-view.mellorsec.co.uk`, choose **Managed**, and leave pre-clearance off. Keep the page open, because you need both keys next.

2. On your PC, from the repository folder:

   ```
   cd deploy/company-names
   npx.cmd wrangler@latest login
   npx.cmd wrangler@latest secret put TURNSTILE_SITE_KEY
   npx.cmd wrangler@latest secret put TURNSTILE_SECRET_KEY
   npx.cmd wrangler@latest deploy
   ```

   Each `secret put` asks for a value, so paste the matching key there. If the Worker doesn't exist yet, it offers to create it: say yes. Never put the secret key in a file or a message. The deploy stops with an error if either key is missing.

   The first deploy also creates the database, stored in the EU. If it asks whether to create it, say yes.

3. Open `https://attack-view.mellorsec.co.uk/company`, wait for the check to pass, and send a made-up name.

To see the list, sign in to Cloudflare, open **Storage & databases**, then **D1 SQLite Database**, select `ca-attack-view-companies`, then **Explore Data**, then `companies`. You can delete a row there too, such as your test or a name someone asks you to remove. The table appears once the first name is sent.

Only someone who can sign in to your Cloudflare account, or to [the stats page](#see-all-the-stats-together) if you set it up, can read the list. This Worker has no page that shows it.

- Anyone can type anything, so a name doesn't prove that the company uses the tool.
- It accepts up to 100 names a day, so a bot that gets past Turnstile still can't fill the database. After that, visitors are asked to try again tomorrow.
- Names stay until you delete them. The page says they're kept while the tool is online, so delete the database if you take the tool down.
- The page tells visitors how their names are used. To use them any other way, change the wording in `pages.ts` first. The new wording only covers names sent after that.
- If Turnstile is down or a key is wrong, the form says the check isn't working and saves nothing. `npx.cmd wrangler@latest tail` shows why.
- If someone objects or asks for their name to be deleted, act on it. A sole trader's name is personal data.
- If you also run the visit counter, it doesn't count views of this page.

## See all the stats together

`stats` is a private page at `stats.mellorsec.co.uk`. It only reads the numbers the other counters keep, so the sites themselves don't change.

| It shows | Where that comes from |
|---|---|
| Main site and blog views | The total from `/api/views`, the same one as in the main site's footer |
| Attack View visits, by day and by the site that linked here | The visit counter, all-time |
| Way In visits, by day and by the site that linked there | Way In's visit counter, all-time |
| Reports opened | The report counter |
| Company names, with dates | The company name page |

It opens only for someone who has signed in through Cloudflare Access. Until Access is on, or if it's ever turned off, it shows "Sign-in needed." and reads nothing.

Deploy both visit counters, the report counter and the company name page first.

1. On your PC, from the repository folder:

   ```
   cd deploy/stats
   npx.cmd wrangler@latest login
   npx.cmd wrangler@latest deploy
   ```

   It should find the four databases that already exist. If it asks to create a new one, say no and check their names in `wrangler.toml`.

2. In Cloudflare, go to **Workers & Pages**, select `mellorsec-stats`, then **Access**, then **Protect this Worker behind Access**. Choose **All traffic**, and a policy that allows only you. Then select **Apply Access**. Cloudflare's [Access page](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-one-worker) shows the same steps. Anyone the policy allows can read the company names.

3. Open `https://stats.mellorsec.co.uk` in a private window. It should ask you to sign in before it shows anything.

If a number says "Not available", its source couldn't be read. That isn't the same as zero.
