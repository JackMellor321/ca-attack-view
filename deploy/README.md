# Put CA Attack View online

The site is a folder of static files. nginx on the Pi serves it, and Cloudflare sits in front.

The app expects to be at the top of its own address, such as `attack-view.mellorsec.co.uk`, not in a folder of another site. Replace `attack-view.example.com` with your address throughout.

## First time

1. Download `ca-attack-view.tar.gz` from the [latest release](https://github.com/JackMellor321/ca-attack-view/releases/latest) and copy it to the Pi:

   ```
   scp ca-attack-view.tar.gz pi@your-pi:/tmp/
   ```

2. On the Pi, unpack it into a folder named after the version, then point `current` at it:

   ```
   VERSION=0.1.0
   sudo mkdir -p /var/www/ca-attack-view/$VERSION
   sudo tar -xzf /tmp/ca-attack-view.tar.gz --no-same-owner -C /var/www/ca-attack-view/$VERSION
   sudo ln -sfn /var/www/ca-attack-view/$VERSION /var/www/ca-attack-view/current
   ```

3. Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/ca-attack-view`. Set `server_name`, and copy the `listen` and certificate lines from your existing site.

4. Turn it on:

   ```
   sudo ln -s /etc/nginx/sites-available/ca-attack-view /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

5. In Cloudflare, add the address the same way your existing site has it: a public hostname if you use a tunnel, or a proxied DNS record if you don't.

## Update or go back

| To | Do this |
|---|---|
| Update | Repeat steps 1 and 2 with the new version number |
| Go back | Run the `ln -sfn` line with the older version number |

nginx doesn't need a reload for either.

## Check it

```
curl -sI https://attack-view.example.com/ | grep -i content-security-policy
```

The answer should include `connect-src 'none'`. That line makes the browser refuse to send anything from the page.

Cloudflare's Web Analytics, Rocket Loader and Email Obfuscation can add scripts to a page. This site's security policy refuses to run them. If any is on for your domain, add a [configuration rule](https://developers.cloudflare.com/rules/configuration-rules/settings/) that turns all three off when the hostname is this address, so your main site keeps them.

## Count visits

The counter on the main mellorsec.co.uk site works by the page sending a request to `/api/views`. This page isn't allowed to send requests, so it has a counter of its own.

`visit-counter` is a small Cloudflare Worker. It counts each page view as the page passes through Cloudflare, so the page itself still sends nothing.

| It records | It never records |
|---|---|
| The date and time | IP address |
| The page address, without anything after `?` | Browser or device |
| The name of the site that linked here | Cookies, or anything that links two visits |

It counts page views, not people, so one person who visits twice counts as two. It skips clients that say they are bots.

1. In `visit-counter/wrangler.toml`, change `pattern` and `zone_name` to your address and domain.
2. On your PC, in that folder, sign in and deploy:

   ```
   npx.cmd wrangler login
   npx.cmd wrangler deploy
   ```

3. In Cloudflare, open the Worker's route and set its failure mode to **Fail open**. The free plan covers [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/) across all your Workers. After that, fail open keeps the site up and only stops the counting.

To see the numbers, create an API token with **Account Analytics: Read**, then run this in PowerShell with your account ID:

```powershell
$account = 'your-account-id'
$token = Read-Host 'API token'
$query = "SELECT toStartOfDay(timestamp) AS day, blob2 AS came_from, SUM(_sample_interval) AS views FROM ca_attack_view_visits GROUP BY day, came_from ORDER BY day DESC"
(Invoke-RestMethod -Method Post -Uri "https://api.cloudflare.com/client/v4/accounts/$account/analytics_engine/sql" -Headers @{ Authorization = "Bearer $token" } -Body $query).data | Format-Table
```

Cloudflare keeps the numbers for [three months](https://developers.cloudflare.com/analytics/analytics-engine/limits/).

If you don't use the counter, remove "Visits to this page are counted without cookies." from `src/App.svelte`.
