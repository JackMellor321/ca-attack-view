import { headline, type Assessment, type ResultKind } from '../attacks/assess';
import type { NewPolicyPlan } from '../attacks/new-policies';
import type { Suggestion } from '../attacks/next-change';
import type { Policy } from '../model/policy';

/** A short version to paste into an email or a ticket, for someone who doesn't work in security. */
export interface SummaryDetails {
  name: string;
  date: string;
  fictional: boolean;
  rows: Assessment[];
  policies: Policy[];
  suggestion: Suggestion | null;
  plan: NewPolicyPlan | null;
}

/** Enough to act on. The report has the rest. */
const MOST_POLICIES = 3;

const advice = 'Test each one in report-only mode first, with the emergency access accounts left out. That can’t test policies for registering a device or an MFA method, so try those with a small pilot group.';

export function plainSummary({ name, date, fictional, rows, policies, suggestion, plan }: SummaryDetails): string {
  const on = policies.filter(({ state }) => state === 'enabled').length;
  const having = (kind: ResultKind) => rows.filter(({ result }) => result?.result === kind).map(({ attack }) => attack);
  const list = (kind: ResultKind) => having(kind).map((attack) => `- ${attack.name}: ${attack.impact}`);
  const failed = rows.filter(({ status }) => status === 'failed').map(({ attack }) => attack.name);
  const steps = nextSteps(suggestion, plan, policies);

  return [
    [`Conditional Access check: ${oneLine(name)}`, `${date}${fictional ? '. This tenant is fictional.' : ''}`],
    [
      `${headline(rows)}. ${on} of ${policies.length} ${policies.length === 1 ? 'policy is' : 'policies are'} turned on, and only those count.`,
      ...(on ? [] : ['Security defaults may be protecting this tenant instead. The export doesn’t show them.']),
    ],
    section('NOT STOPPED', list('gets-through')),
    section('PARTLY STOPPED, WITH A GAP OR AN EXCLUSION', list('partial')),
    section('THE EXPORT CAN’T SAY', list('cant-tell')),
    section('STOPPED', having('blocked').map((attack) => `- ${attack.name}`)),
    section('NOT CHECKED, BECAUSE OF AN ERROR', failed.map((attack) => `- ${attack}`)),
    section('WHAT TO DO NEXT', steps.length ? [...steps.map((step, index) => `${index + 1}. ${step}`)] : []),
    steps.length ? [advice] : [],
    ['This is based on policy settings alone. It doesn’t show whether anyone has been attacked, or who is in the groups the policies name.'],
  ].filter((part) => part.length).map((part) => part.join('\n')).join('\n\n');
}

function nextSteps(suggestion: Suggestion | null, plan: NewPolicyPlan | null, policies: Policy[]): string[] {
  const turnOn = [...new Set([
    ...(suggestion?.kind === 'turn-on' ? [policies[suggestion.index]!.displayName] : []),
    ...(plan?.turnOn ?? []),
  ])];
  const add = plan?.add.map(({ suggestion: { name } }) => name) ?? [];
  return [
    ...turnOn.slice(0, MOST_POLICIES).map((name) => `Turn on “${oneLine(name)}”, which is already set up.`),
    ...add.slice(0, MOST_POLICIES).map((name) => `Add a policy: ${name}.`),
  ];
}

function section(title: string, lines: string[]): string[] {
  return lines.length ? [title, ...lines] : [];
}

/** A name from the export mustn't be able to add lines of its own. */
function oneLine(text: string): string {
  return text.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim();
}
