/**
 * The HTML for the company name page. The colours and sizes match src/app.css.
 * The email_off comments stop Cloudflare hiding the address behind a script, which this page doesn't allow.
 */

const style = `
  :root {
    color-scheme: light dark;
    --bg: light-dark(#f6f7fb, #0f1528); --surface: light-dark(#ffffff, #182038); --sunken: light-dark(#f2f4fa, #131a2f);
    --line: light-dark(#dde1ec, #2b3557); --line-strong: light-dark(#8189a3, #7683ad);
    --text: light-dark(#151b33, #eef1fb); --muted: light-dark(#565f7b, #a9b3d1);
    --action: light-dark(#2f55d4, #9cb2ff); --action-hover: light-dark(#2443ad, #bccaff); --action-text: light-dark(#ffffff, #10183a);
    --error: light-dark(#b3173c, #ff94a8); --error-tint: light-dark(#fdecef, #46203a);
  }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 1rem/1.55 system-ui, sans-serif; }
  h1, h2, p, ul { margin: 0; }
  h1 { font-size: clamp(1.75rem, 1.4rem + 1.6vw, 2.25rem); line-height: 1.15; letter-spacing: -0.02em; text-wrap: balance; }
  h2 { font-size: 1.125rem; }
  a { color: inherit; text-underline-offset: 0.2em; text-decoration-color: var(--line-strong); }
  :focus-visible { outline: 3px solid var(--action); outline-offset: 2px; }
  .wrap { max-width: 44rem; margin-inline: auto; padding-inline: 1rem; }
  header { background: var(--surface); border-bottom: 1px solid var(--line); }
  .brand { display: inline-flex; align-items: center; gap: 0.65rem; min-height: 4rem; font-size: 1.0625rem; font-weight: 700; text-decoration: none; }
  main { display: grid; gap: 1.25rem; padding-block: 2.5rem 4rem; }
  .panel { display: grid; gap: 1rem; padding: 1.5rem; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
  .promise { padding: 0.85rem 1rem; background: var(--sunken); border-radius: 8px; font-weight: 600; }
  label { font-weight: 600; }
  input { width: 100%; min-height: 2.75rem; padding: 0.5rem 0.85rem; border: 1px solid var(--line-strong); border-radius: 8px; background: var(--surface); color: inherit; font: inherit; }
  .field { display: grid; gap: 0.4rem; }
  .muted { color: var(--muted); }
  button { justify-self: start; min-height: 2.75rem; padding: 0.5rem 1.1rem; border: 0; border-radius: 8px; background: var(--action); color: var(--action-text); font: inherit; font-weight: 600; cursor: pointer; }
  button:hover { background: var(--action-hover); }
  .error { padding: 0.75rem 1rem; border-radius: 8px; background: var(--error-tint); color: var(--error); font-weight: 600; }
  .trap { display: none; }
  .privacy { display: grid; gap: 0.6rem; }
  .privacy ul { display: grid; gap: 0.4rem; padding-left: 1.2rem; }`;

function page(title: string, main: string): string {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} | CA Attack View</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>${style}
</style>
</head>
<body>
<header><div class="wrap"><a class="brand" href="/"><img src="/favicon.svg" alt="" width="30" height="30">CA Attack View</a></div></header>
<main class="wrap">
${main}
</main>
</body>
</html>`;
}

/** `name` is whatever the visitor typed, so it must be escaped. */
export function formPage(error = '', name = ''): string {
  return page('Record your company', `<h1>Does your company use CA Attack View?</h1>
<p>If you’d like Jack Mellor, who made it, to know, enter your company’s name. This is optional, and the tool works the same either way.</p>
<form class="panel" method="post" action="/company">
<p class="promise">No data about your Conditional Access policies is sent. This page can’t see your export or your results.</p>
${error ? `<p class="error" id="error" role="alert">${escapeHtml(error)}</p>` : ''}
<div class="field">
<label for="company">Company name</label>
<input id="company" name="company" required maxlength="100" autocomplete="organization" value="${escapeHtml(name)}"${error ? ' aria-invalid="true" aria-describedby="error"' : ''}>
</div>
<div class="trap"><label>Leave this empty <input name="leave_empty" tabindex="-1" autocomplete="off"></label></div>
<button type="submit">Send company name</button>
</form>
<section class="privacy muted">
<h2>What happens to the name</h2>
<ul>
<li>Only the name and today’s date are saved. If you trade under your own name, that counts as personal data.</li>
<li>Jack Mellor, trading as mellorsec, uses it to see which companies use this tool. That’s the legitimate interest it’s kept under. It won’t be published or used for marketing.</li>
<li>Cloudflare runs this page and stores the list in the EU. It handles your IP address to deliver the page, but the address isn’t saved with the name.</li>
<li>Names are deleted after 12 months. Cloudflare’s backups can last up to 30 days longer.</li>
<li><strong>You can object at any time</strong>, or ask to see, correct, restrict or delete what’s held. Email <!--email_off--><a href="mailto:info@mellorsec.co.uk">info@mellorsec.co.uk</a><!--/email_off-->. You can also complain to the <a href="https://ico.org.uk/make-a-complaint/">Information Commissioner’s Office</a>.</li>
</ul>
<p>The <a href="https://www.mellorsec.co.uk/privacy/">mellorsec privacy notice</a> has more.</p>
</section>`);
}

export function messagePage(title: string, message: string): string {
  return page(title, `<h1>${title}</h1>\n<p>${message}</p>\n<p><a href="/">Go to CA Attack View</a></p>`);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
