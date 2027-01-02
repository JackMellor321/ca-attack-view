import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { attacks, type Attack } from '../attacks/catalogue';
import { noExtraFiles, parseExtraFile } from '../model/extra-files';
import { parseExport } from '../model/parse-export';
import { sampleComparison, samples, type Sample } from '../samples/samples';
import AttackDetail from './AttackDetail.svelte';
import Compare from './Compare.svelte';
import { shortenNames } from './compare-content';
import CompareInput from './CompareInput.svelte';
import Results from './Results.svelte';
import Start from './Start.svelte';

/** Renders each page to HTML and checks what a browser would be given. */

const ignore = () => {};
const hostile = '<img src=x onerror="alert(1)"><script>alert(2)</script>';

function resultsPage(data: unknown, sample: Sample | null = null, name = 'export.json'): string {
  const outcome = parseExport(JSON.stringify(data));
  if (!outcome.ok) throw new Error(outcome.error);
  return render(Results, {
    props: { name, policies: outcome.policies, warnings: outcome.warnings, sample, onsample: ignore, onclose: ignore, oncompare: ignore },
  }).body;
}

/** A report on an export whose policies block sign-ins outside one place and ask for MFA inside it. */
function pageWithLocations(name: string, added = true): string {
  const data = structuredClone(sme.data) as { value: Record<string, any>[] };
  const [block, mfa] = [data.value[0]!, structuredClone(data.value[0]!)];
  for (const [policy, id, control, locations] of [
    [block, 'outside', 'block', { includeLocations: ['All'], excludeLocations: ['uk'] }],
    [mfa, 'inside', 'mfa', { includeLocations: ['uk'], excludeLocations: [] }],
  ] as const) {
    Object.assign(policy, { id, displayName: id, state: 'enabled' });
    Object.assign(policy.conditions, { clientAppTypes: ['all'], locations });
    Object.assign(policy.conditions.users, { includeUsers: ['All'], excludeUsers: [], excludeGroups: [], excludeRoles: [] });
    Object.assign(policy.conditions.applications, { includeApplications: ['All'], excludeApplications: [] });
    policy.grantControls.builtInControls = [control];
  }
  const outcome = parseExport(JSON.stringify({ value: [block, mfa] }));
  if (!outcome.ok) throw new Error(outcome.error);
  const extra = parseExtraFile(JSON.stringify({ value: [{ id: 'uk', displayName: name, countriesAndRegions: ['GB'] }] }), outcome.policies);
  if (!extra.ok) throw new Error(extra.error);
  return render(Results, {
    props: {
      name: 'export.json', policies: outcome.policies, warnings: [], sample: null, onsample: ignore, onclose: ignore, oncompare: ignore,
      extras: added ? { ...noExtraFiles, ...extra.extra } : noExtraFiles, onextratext: ignore, onextrafile: ignore, onremoveextra: ignore,
    },
  }).body;
}

const sme = samples.find((sample) => sample.id === 'sme')!;

/** The printed report, without the markers Svelte leaves in the page. */
const printed = (html: string) => html.slice(html.indexOf('<article'), html.indexOf('</article>')).replaceAll(/<!--.*?-->/g, '');

describe('the optional extra files', () => {
  it('say whether they would help before any is added', () => {
    const html = pageWithLocations('UK', false);
    expect(html).toContain('Optional');
    expect(html).toContain('Add your named locations');
    expect(html).toContain('2 policies that are on depend on where people sign in');
    expect(html).toContain('Your policies use 1 named location');
    expect(html).toContain('None of your policies uses one.');
    expect(html).not.toContain('What changed');
    expect(html).not.toMatch(/See what changed|Before your extra files/);
  });

  it('show what changed, and where each policy applies, on the page and in print', () => {
    const html = pageWithLocations('UK');
    expect(html).toContain('What changed');
    expect(html).toContain('See what changed');
    expect(html).toContain('Named locations added');
    expect(html).toContain('Before your extra files: Can’t tell');
    expect(html).toContain('1 location read. Your policies use 1 of them.');
    const end = html.indexOf('</article>');
    for (const part of [html.slice(0, end), html.slice(end)]) expect(part).toContain('Only for sign-ins from outside “UK” (United Kingdom)');
    expect(html.slice(0, end)).toContain('Extra files');
  });

  it('show a hostile location name as plain text', () => {
    const html = pageWithLocations(hostile);
    expect(html).toContain('&lt;img src=x');
    expect(html).not.toMatch(/<img src=x|<script/);
  });

  it('aren’t offered on a sample', () => {
    expect(resultsPage(sme.data, sme)).not.toContain('id="extras"');
  });
});

/** A report on one policy that applies to one group and leaves out another. */
function pageWithGroups(name: string): string {
  const data = structuredClone(sme.data) as { value: Record<string, any>[] };
  const policy = data.value[0]!;
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  Object.assign(policy, { displayName: 'Pilot', state: 'enabled' });
  Object.assign(policy.conditions.users, { includeUsers: [], includeGroups: [ids[0]], excludeUsers: [], excludeGroups: [ids[1]], includeRoles: [], excludeRoles: [] });
  const outcome = parseExport(JSON.stringify({ value: [policy] }));
  if (!outcome.ok) throw new Error(outcome.error);
  const extra = parseExtraFile(JSON.stringify({ value: [{ id: ids[0], displayName: name, userCount: 0 }, { id: ids[1], displayName: name, userCount: 2 }] }), outcome.policies);
  if (!extra.ok) throw new Error(extra.error);
  return render(Results, {
    props: {
      name: 'export.json', policies: outcome.policies, warnings: [], sample: null, onsample: ignore, onclose: ignore, oncompare: ignore,
      extras: { ...noExtraFiles, ...extra.extra }, onextratext: ignore, onextrafile: ignore, onremoveextra: ignore,
    },
  }).body;
}

describe('the optional groups file', () => {
  it('names groups on the page and in print', () => {
    const html = pageWithGroups('Helpdesk');
    const end = html.indexOf('</article>');
    for (const part of [html.slice(0, end), html.slice(end)]) expect(part).toContain('The “Helpdesk” group (no users), except the “Helpdesk” group (2 users)');
    expect(printed(html)).toMatch(/Group\s+Helpdesk\s+\(2 users\)/);
    expect(html).toContain('What changed');
  });

  it('shows a hostile group name as plain text', () => {
    const html = pageWithGroups(hostile);
    expect(html).toContain('&lt;img src=x');
    expect(html).not.toMatch(/<img src=x|<script/);
  });
});

describe('an uploaded export', () => {
  it('shows hostile text from the export as plain text', () => {
    const data = structuredClone(sme.data) as { value: Record<string, any>[] };
    const policy = data.value[0]!;
    policy.displayName = hostile;
    policy.conditions[hostile] = [hostile];
    policy.conditions.applications.includeUserActions = [hostile];
    policy.grantControls.builtInControls = [hostile];
    policy.grantControls.authenticationStrength = { id: 'x', displayName: hostile, allowedCombinations: [] };

    const html = resultsPage(data, null, hostile);
    expect(html).toContain('&lt;img src=x');
    expect(html).not.toMatch(/<img src=x|<script/);
  });

  it('gets a result for every attack', () => {
    const html = resultsPage(sme.data);
    for (const attack of attacks) expect(html).toContain(attack.name);
    expect(html).toContain('8 of 13 attacks get through');
    expect(html).not.toContain('This tenant is fictional');
  });

  it('includes a printed report with every attack, policy and limit', () => {
    const html = resultsPage(sme.data);
    const report = printed(html);
    for (const { how } of attacks) expect(report).toContain(how);
    for (const { displayName } of (sme.data as { value: Record<string, any>[] }).value) expect(report).toContain(`>${displayName}</th>`);
    for (const limit of ['Who is covered', 'Policy plans', 'Security defaults', 'Per-user MFA', 'Service accounts']) expect(report).toContain(limit);
  });

  it('puts the results first in print, and lets a long policy name break at an underscore', () => {
    const report = printed(resultsPage({ value: [{ ...(sme.data as { value: object[] }).value[0], displayName: 'CA_Global_Baseline' }] }));
    expect(report.indexOf('Results at a glance')).toBeLessThan(report.indexOf('Best next change'));
    expect(report).toContain('>CA_<wbr/>Global_<wbr/>Baseline</th>');
  });

  it('offers a plain summary on the page, with what each open attack could cost', () => {
    const html = resultsPage(sme.data);
    const summary = html.slice(html.indexOf('id="summary"'), html.indexOf('id="policies"'));
    expect(summary).toContain('Summary to share');
    for (const { name } of attacks) expect(summary).toContain(name);
    expect(summary).toContain('One convincing message could give an attacker lasting access');
  });

  it('offers the company name page as a plain link that carries nothing', () => {
    const html = resultsPage(sme.data);
    expect(html).toContain('href="/company"');
    expect(html).toContain('No data about your policies or results is sent');
    expect(html).not.toContain('<form');
    expect(resultsPage(sme.data, sme)).not.toContain('/company');
  });

  it('puts the company name link straight after the attacks, so it isn’t missed or in the way of them', () => {
    const html = resultsPage(sme.data);
    const link = html.indexOf('href="/company"');
    expect(link).toBeGreaterThan(html.indexOf('id="attacks-title"'));
    expect(link).toBeLessThan(html.indexOf('id="grid-title"'));
    expect(printed(html)).not.toContain('/company');
  });

  it('shows no trial until a state is changed', () => {
    const html = resultsPage(sme.data);
    expect(html).toContain('aria-label="State of CA004 Block device code flow"');
    expect(html).not.toContain('Really:');
    expect(html).not.toContain('These aren’t the real results');
  });

  it('suggests the best next change on the page and in print, and never as a real result', () => {
    const html = resultsPage(sme.data);
    const report = printed(html);
    const page = html.slice(html.indexOf('</article>'));
    for (const part of [report, page]) {
      expect(part).toContain('If it were on, “CA004 Block device code flow” would stop 1 more attack, apart from exclusions.');
      expect(part).toContain('Before turning it on');
    }
    expect(report).toContain('Real result');
    expect(page).toContain('Try it in this report');
  });

  it('suggests new policies on the page and in print, with a licence, a source and what to do first', () => {
    const html = resultsPage(sme.data);
    const end = html.indexOf('</article>');
    for (const part of [html.slice(0, end), html.slice(end)]) {
      expect(part).toContain('New policies to consider');
      expect(part).toContain('The list assumes you also turn on “CA004 Block device code flow”');
      expect(part).toContain('Require MFA to register or join a device');
      expect(part).toContain('Microsoft Entra Workload ID Premium');
      expect(part).toContain('policy-all-users-device-registration');
      expect(part).toContain('emergency access accounts left out');
      expect(part).toContain('These aren’t real results.');
    }
  });

  it('shows each policy against each attack, on the page and in print', () => {
    const html = resultsPage(sme.data);
    const end = html.indexOf('</article>');
    for (const part of [html.slice(0, end), html.slice(end)]) {
      expect(part).toContain('Which policies do the work');
      expect(part).toContain('Of the policies that are on, “CA002 Require MFA for all users” helps with the most attacks: 3.');
      expect(part).toContain('Would stop it if on, apart from exclusions');
      expect(part).toContain('the policy isn’t on, so it’s not protecting anyone');
    }
    expect(resultsPage({ value: [] })).not.toContain('Which policies do the work');
  });

  it('names a policy that’s on but helps with nothing', () => {
    const weak = samples.find(({ id }) => id === 'weak')!;
    expect(resultsPage(weak.data)).toContain('“Sign in again every 90 days” is on but doesn’t help with any of them.');
  });

  it('says when no policy in the export would help', () => {
    const html = resultsPage({ value: [] });
    expect(html).toContain('There’s no policy here to turn on.');
    expect(html).not.toContain('Try it in this report');
  });

  it('shows a hostile name in the suggestion as plain text', () => {
    const data = structuredClone(sme.data) as { value: Record<string, any>[] };
    for (const policy of data.value) policy.displayName = hostile;
    const html = resultsPage(data);
    expect(html).toContain('If it were on, “&lt;img');
    expect(html).not.toMatch(/<img src=x|<script/);
  });

  it('always says what an export can’t show', () => {
    const html = resultsPage({ value: [] });
    for (const limit of ['Who is covered', 'Policy plans', 'Security defaults', 'Per-user MFA', 'Service accounts']) expect(html).toContain(limit);
  });

  it('gives a log search for the service accounts an export can’t name', () => {
    expect(resultsPage({ value: [] })).toContain('KQL query for service accounts');
  });
});

describe.each(samples)('the $id sample', (sample) => {
  it('says the tenant is fictional and lists every attack', () => {
    const html = resultsPage(sample.data, sample);
    expect(html).toContain('This tenant is fictional');
    for (const attack of attacks) expect(html).toContain(attack.name);
  });
});

describe('an opened attack', () => {
  const attack = attacks.find(({ id }) => id === 'device-code-phishing')!;
  const outcome = parseExport(JSON.stringify(sme.data));
  if (!outcome.ok) throw new Error(outcome.error);
  const result = attack.rule(outcome.policies);

  it('shows the policies, exclusions, fix, limits and query', () => {
    const html = render(AttackDetail, { props: { attack, result } }).body;
    expect(html).toContain(result.policies[0]!.name);
    expect(html).toContain('Report-only');
    expect(html).toContain(result.exclusions[0]!.value);
    expect(html).toContain(result.fix);
    expect(html).toContain(result.cannotVerify[0]);
    expect(html).toContain('AuthenticationProtocol');
    expect(html).toContain(`KQL query for ${attack.name}`);
  });

  it('gives a second query that checks whether the policies applied', () => {
    const html = render(AttackDetail, { props: { attack, result } }).body;
    expect(html).toContain('Did your policies apply?');
    expect(html).toContain(`KQL query for policies and ${attack.name}`);
  });

  it('draws every step, and where the policies come in', () => {
    const html = render(AttackDetail, { props: { attack, result } }).body;
    const { before, check, after } = attack.steps;
    for (const { who, what } of [...before, after]) {
      expect(html).toContain(who);
      expect(html).toContain(what);
    }
    expect(html).toContain(check);
  });

  it('splits the details into tabs, and opens on the overview', () => {
    const html = render(AttackDetail, { props: { attack, result } }).body;
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/aria-selected="true"[^>]*>Overview/);
    expect(html.match(/role="tabpanel"[^>]*hidden/g)).toHaveLength(2);
  });

  it('points to what’s missing when there’s no answer', () => {
    const replay = attacks.find(({ id }) => id === 'token-replay')!;
    const html = render(AttackDetail, { props: { attack: replay, result: replay.rule(outcome.policies) } }).body;
    expect(html).toContain('See what’s missing');
    expect(render(AttackDetail, { props: { attack, result } }).body).not.toContain('See what’s missing');
  });

  it('shows hostile text in a result as plain text', () => {
    const html = render(AttackDetail, {
      props: {
        attack,
        result: {
          ...result,
          policies: [{ name: hostile, effect: 'blocks' }],
          exclusions: [{ policyName: hostile, kind: 'group', value: hostile }],
        },
      },
    }).body;
    expect(html).toContain('&lt;img src=x');
    expect(html).not.toMatch(/<img|<script/);
  });
});

describe('the start page', () => {
  const page = (error: string | null, attack: Attack | null = null) =>
    render(Start, { props: { error, attack, countReports: true, onsample: ignore, ontext: ignore, onfiles: ignore, oncompare: ignore, onsamplecomparison: ignore } }).body;

  it('offers every sample and says the upload stays in the browser', () => {
    const html = page(null);
    for (const { name } of samples) expect(html).toContain(`Open the ${name.toLowerCase()} tenant`);
    expect(html).toContain('never sent anywhere');
  });

  it('says which attack the report will open at, only when a link named one', () => {
    expect(page(null)).not.toContain('Your report will open at');
    expect(page(null, attacks[0]!)).toContain(`Your report will open at <strong>${attacks[0]!.name}</strong>`);
  });

  it('says what counting a report sends, and lets the visitor turn it off', () => {
    expect(page(null)).toMatch(/<input type="checkbox" checked[^>]*>\s*<span>Count this report\. [^<]*nothing from your export/);
  });

  it('announces an error', () => {
    expect(page('This isn’t valid JSON.')).toMatch(/role="alert"[^>]*>This isn’t valid JSON/);
  });
});

describe('a comparison', () => {
  const side = (name: string, data: unknown) => {
    const outcome = parseExport(JSON.stringify(data));
    if (!outcome.ok) throw new Error(outcome.error);
    return { ...outcome, name };
  };
  const page = (older: unknown, newer: unknown, names = ['old.json', 'new.json']) => render(Compare, {
    props: { older: side(names[0]!, older), newer: side(names[1]!, newer), fictional: false, onswap: ignore, onback: ignore },
  }).body;
  const { older, newer } = sampleComparison;

  it('leads with what got worse, and names the policy change behind it', () => {
    const html = page(older.data, newer.data);
    expect(html).toContain('Protection got worse for 2 attacks and better for 2');
    expect(html.indexOf('Worse than before')).toBeLessThan(html.indexOf('Better than before'));
    expect(html).toContain('State: On, now Report-only');
    for (const { name } of attacks) expect(html).toContain(name);
    expect(html).not.toContain('Check these first');
    // CA002's new exclusion didn't move password spray, but it still leaves more people open to it.
    expect(html).toMatch(/Attacks affected:<\/span> Password spray, Admin account compromise, Guest access/);
    expect(html).toContain('newly left out');
  });

  it('includes a printed report with every attack, change, exclusion and limit', () => {
    const html = page(older.data, newer.data);
    const report = printed(html);
    expect(report).toContain('Protection got worse for 2 attacks and better for 2');
    for (const { name } of attacks) expect(report).toContain(`>${name}</th>`);
    for (const name of ['CA002', 'CA003', 'CA004', 'CA007']) expect(report).toMatch(new RegExp(`<th scope="row"[^>]*>${name}`));
    expect(report).toContain('Newly left out: E2');
    for (const limit of ['Changes to groups and locations', 'Security defaults', 'Per-user MFA']) expect(report).toContain(limit);
  });

  it.each(['disabled', 'enabledForReportingButNotEnforced'])('still shows who is left out when every policy is %s', (state) => {
    const off = (data: unknown) => {
      const copy = structuredClone(data) as { value: Record<string, any>[] };
      for (const policy of copy.value) policy.state = state;
      return copy;
    };
    // Without the guest policy at first, so that adding it changes the detail.
    const before = off(older.data);
    before.value = before.value.filter(({ displayName }) => !/CA00[25]/.test(displayName));
    const html = page(before, off(newer.data));
    const end = html.indexOf('</article>');
    const guests = (part: string) => part.slice(part.search(/<h[34][^>]*>Guest access/)).split(/<h[34]/)[1]!;
    expect(html).not.toContain('Left out now');
    for (const part of [html.slice(0, end), html.slice(end)]) expect(guests(part)).toContain('Left out by policies that aren’t on');
    expect(guests(html.slice(0, end))).toContain('2 groups (E1 and E2)');
    expect(guests(html.slice(end))).toContain('4c1f6f0e-6c0b-5f53-9d3e-2b7a90c5d614');
  });

  it('keeps exclusions that apply now apart from those of a policy that isn’t on', () => {
    const report = page(older.data, newer.data).split('</article>')[0]!;
    const legacy = report.slice(report.search(/<h3[^>]*>Legacy authentication/)).split('<h3')[1]!;
    expect(legacy).toContain('Left out by policies that aren’t on');
    expect(legacy).not.toContain('Left out now');
  });

  it('warns when the exports are the wrong way round, share nothing or have no policy on', () => {
    expect(page(newer.data, older.data)).toContain('These may be the wrong way round');
    expect(page(older.data, samples.find(({ id }) => id === 'strong')!.data)).toContain('may be from different tenants');
    expect(page({ value: [] }, newer.data)).toContain('No policy is on in the older export');
  });

  it('passes on a warning about either export', () => {
    expect(page({ ...older.data, '@odata.nextLink': 'x' }, newer.data)).toContain('Older export: Graph has more policies');
  });

  it('says when nothing changed, and always gives the limits', () => {
    const html = page(older.data, older.data);
    expect(html).toContain('No attack result changed');
    expect(html).toContain('Every policy is the same in both exports');
    for (const limit of ['Changes to groups and locations', 'Policy plans', 'Security defaults', 'Per-user MFA']) expect(html).toContain(limit);
  });

  it('shows hostile text from either export as plain text', () => {
    const data = structuredClone(newer.data) as { value: Record<string, any>[] };
    for (const policy of data.value) {
      policy.displayName = hostile;
      policy.conditions.users.excludeGroups = [hostile];
      policy.sessionControls = { [hostile]: {} };
      policy.conditions[hostile] = [hostile];
    }
    for (const html of [page(older.data, data, [hostile, hostile]), page(data, older.data)]) {
      expect(html).toContain('&lt;img src=x');
      expect(html).not.toMatch(/<img src=x|<script/);
    }
  });

  it('shortens a long list of policies in print, and says how many it left out', () => {
    const names = Array.from({ length: 60 }, (_, index) => `Policy ${index + 1}`);
    expect(shortenNames(names)).toBe('Policy 1, Policy 2, Policy 3 and 57 more policies');
    expect(shortenNames(names.slice(0, 5))).toBe('Policy 1, Policy 2, Policy 3, Policy 4, Policy 5');
  });

  it('needs both exports before it can start', () => {
    const input = (loaded: boolean) => render(CompareInput, {
      props: {
        older: loaded ? side('old.json', older.data) : null, newer: side('new.json', newer.data), errors: { older: 'Not valid', newer: null }, fromReport: true,
        ontext: ignore, onfile: ignore, onclear: ignore, onswap: ignore, oncompare: ignore, onback: ignore,
      },
    }).body;
    expect(input(false)).toMatch(/<button[^>]*disabled[^>]*>Compare exports/);
    expect(input(false)).toMatch(/role="alert"[^>]*>Not valid/);
    expect(input(true)).not.toMatch(/<button[^>]*disabled/);
    expect(input(true)).toContain('never sent anywhere');
  });

  it('explains how to save an export every week, before and after one is added', () => {
    for (const loaded of [null, side('old.json', older.data)]) {
      const html = render(CompareInput, {
        props: {
          older: loaded, newer: null, errors: { older: null, newer: null }, fromReport: false,
          ontext: ignore, onfile: ignore, onclear: ignore, onswap: ignore, oncompare: ignore, onback: ignore,
        },
      }).body;
      expect(html).toContain('Save an export every week');
      expect(html).toContain('Policy.Read.All');
    }
  });
});
