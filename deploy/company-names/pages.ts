/**
 * The HTML for the company name page. The colours and sizes match src/app.css.
 * The email_off comments stop Cloudflare hiding the address behind a script, which this page doesn't allow.
 */

export const style = `
  :root {
    color-scheme: light dark;
    --bg: light-dark(#f3f7fb, #0b1118); --surface: light-dark(#ffffff, #111b26); --sunken: light-dark(#eaf1f7, #0d161f);
    --line: light-dark(#cfdae5, #213142); --line-strong: light-dark(#708396, #5f7890);
    --text: light-dark(#0f1c28, #e8eef4); --muted: light-dark(#4a5b6b, #94a6b8);
    --action: light-dark(#1a6fa3, #4a9fd4); --action-hover: light-dark(#145a86, #6bb3e0); --action-text: light-dark(#ffffff, #08121b);
    --error: light-dark(#b3261e, #ff7b72); --error-tint: light-dark(#fcebea, #351d22);
  }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 1rem/1.55 system-ui, sans-serif; }
  h1, h2, p, ul { margin: 0; }
  h1 { font-size: clamp(1.75rem, 1.4rem + 1.6vw, 2.25rem); line-height: 1.15; letter-spacing: -0.02em; text-wrap: balance; }
  h2 { font-size: 1.125rem; }
  a { color: var(--action); text-underline-offset: 0.2em; }
  :focus-visible { outline: 3px solid var(--action); outline-offset: 2px; }
  .wrap { max-width: 44rem; margin-inline: auto; padding-inline: 1rem; }
  header { border-bottom: 1px solid var(--line); }
  .brand { color: inherit; display: inline-flex; align-items: center; gap: 0.65rem; min-height: 4rem; font-size: 1.0625rem; font-weight: 700; text-decoration: none; }
  main { display: grid; gap: 1.25rem; padding-block: 2.5rem 4rem; }
  .panel { display: grid; gap: 1rem; padding: 1.5rem; background: var(--surface); border: 1px solid var(--line); border-top: 3px solid var(--action); border-radius: 6px; }
  .promise { padding: 0.85rem 1rem; background: var(--sunken); border-radius: 6px; font-weight: 600; }
  label { font-weight: 600; }
  input { width: 100%; min-height: 2.75rem; padding: 0.5rem 0.85rem; border: 1px solid var(--line-strong); border-radius: 6px; background: var(--surface); color: inherit; font: inherit; }
  .field { display: grid; gap: 0.4rem; }
  .muted { color: var(--muted); }
  button { justify-self: start; min-height: 2.75rem; padding: 0.5rem 1.1rem; border: 0; border-radius: 6px; background: var(--action); color: var(--action-text); font: inherit; font-weight: 600; cursor: pointer; }
  button:hover { background: var(--action-hover); }
  .error { padding: 0.75rem 1rem; border-radius: 6px; background: var(--error-tint); color: var(--error); font-weight: 600; }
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
<p>You can add your company’s name here. It’s optional, and the tool works the same either way.</p>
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
<li>It’s used to see which companies use this tool, and it may be used for marketing. Those are the legitimate interests it’s kept under. It won’t be published.</li>
<li>Cloudflare runs this page and stores the list in the EU. It handles your IP address to deliver the page, but the address isn’t saved with the name.</li>
<li>Names are kept for as long as this tool is online.</li>
<li><strong>You can object at any time</strong>, including to marketing, or ask to see, correct, restrict or delete what’s held. Jack Mellor is responsible for the list. Email <!--email_off--><a href="mailto:info@mellorsec.co.uk">info@mellorsec.co.uk</a><!--/email_off-->. You can also complain to the <a href="https://ico.org.uk/make-a-complaint/">Information Commissioner’s Office</a>.</li>
</ul>
</section>`);
}

export function messagePage(title: string, message: string): string {
  return page(title, `<h1>${title}</h1>\n<p>${message}</p>\n<p><a href="/">Go to CA Attack View</a></p>`);
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
