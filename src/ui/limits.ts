import { serviceAccounts, type Detection } from '../attacks/detections';

/** What a single export leaves out, for the page and the printed report. */
export interface Limit {
  id: 'members' | 'plans' | 'defaults' | 'per-user-mfa' | 'service-accounts';
  title: string;
  text: string;
  /** Only set where it's not already linked from an attack. */
  source?: { title: string; url: string };
  /** Finds the answer in the logs instead. */
  search?: Detection;
}

export const policyPlans = {
  title: 'Policy plans',
  source: {
    title: 'What are Conditional Access policy plans?',
    url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-policy-plans',
  },
};

export function exportLimits(anyPolicyOn: boolean): Limit[] {
  return [
    { id: 'members', title: 'Who is covered', text: 'It lists group and role IDs, not the people in them.' },
    {
      id: 'plans',
      ...policyPlans,
      text: 'Plans are a preview feature that groups rules together. Those rules are enforced too, but Microsoft Graph lists them separately. If you use plans, more may be stopped than this shows.',
    },
    {
      id: 'defaults',
      title: 'Security defaults',
      text: anyPolicyOn
        ? 'They aren’t in the export, but they can’t run alongside a policy that’s on.'
        : 'They aren’t in the export. With no policy turned on, they may be protecting this tenant.',
    },
    { id: 'per-user-mfa', title: 'Per-user MFA', text: 'This older setting isn’t in the export and may add protection.' },
    {
      id: 'service-accounts',
      title: 'Service accounts',
      text: 'It can’t tell you which user accounts are really run by scripts or services. They can’t complete MFA, so they’re often left out of policies. Some only sign in once a month, so check at least 30 days of sign-in logs.',
      search: serviceAccounts,
    },
  ];
}
