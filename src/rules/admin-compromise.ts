import { attackRule } from './attack-rule';
import { stopsPhishingProxy, stopsStolenPassword } from './controls';
import { conditionalAccess, emergencyAccess, learn, modernClients, strengths } from './shared';

/** The roles Microsoft says to protect first, in its phishing-resistant MFA guidance. */
export const adminRoles: Record<string, string> = {
  '62e90394-69f5-4237-9190-012177145e10': 'Global Administrator',
  '9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3': 'Application Administrator',
  'c4e39bd9-1100-46d3-8c65-fb160da0071f': 'Authentication Administrator',
  'b0f54661-2d74-4c50-afa3-1ec803f12efe': 'Billing Administrator',
  '158c047a-c907-4556-b7ef-446551a6b5f7': 'Cloud Application Administrator',
  'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9': 'Conditional Access Administrator',
  '29232cdf-9323-42fd-ade2-1d097af3e4de': 'Exchange Administrator',
  '729827e3-9c14-49f7-bb1b-9608f156bbb8': 'Helpdesk Administrator',
  '966707d0-3269-4727-9be2-8c3a10f19b9d': 'Password Administrator',
  '7be44c8a-adaf-4e2a-84d6-ab2649e08a13': 'Privileged Authentication Administrator',
  'e8611ab8-c189-46e8-94e1-60213ab1f814': 'Privileged Role Administrator',
  '194ae4cb-b126-40b2-bd5b-6091b380977d': 'Security Administrator',
  'f28a1f50-f6e7-4571-818b-6a12f2af6b6c': 'SharePoint Administrator',
  'fe930be7-5e62-47db-91af-98c3a49a38b1': 'User Administrator',
};
export const recommendedAdminRoles = Object.keys(adminRoles);
const total = recommendedAdminRoles.length;

export const adminCompromise = attackRule({
  attackId: 'admin-compromise',
  targets: recommendedAdminRoles.map((id) => ({ kind: 'role', id })),
  routes: modernClients,
  stops: stopsPhishingProxy,
  hinders: stopsStolenPassword,
  reasons: {
    blocked: `All ${total} admin roles Microsoft recommends need phishing-resistant sign-in or a managed device.`,
    exclusions: 'Admins need phishing-resistant sign-in or a managed device',
    gap: 'Some admin sign-ins need phishing-resistant sign-in or a managed device, but not all.',
    hindered: 'Where admins are asked for more than a password, it isn’t phishing-resistant.',
    getsThrough: 'No policy asks admins for more than a password.',
  },
  describeMissing: (missing) => `Only ${total - missing.length} of the ${total} admin roles Microsoft recommends ${total - missing.length === 1 ? 'is' : 'are'} covered.`,
  fixes: {
    exclusions: 'Protect the emergency accounts with passkeys, and raise an alert whenever one signs in. Remove any other exclusion.',
    gap: `Require the phishing-resistant MFA strength for all ${total} admin roles Microsoft recommends, and for all apps.`,
    getsThrough: `The aim is phishing-resistant MFA for all ${total} admin roles Microsoft recommends.`,
    cantTell: 'Aim the policy at admin roles instead of a group. New admins are then covered automatically, and the export can prove it.',
  },
  cannotVerify: [
    'Who holds each admin role.',
    'Whether anyone has a custom role, or a role limited to an administrative unit. Conditional Access can’t target those as roles.',
  ],
  sources: [
    learn('Phishing-resistant MFA for admins', `${conditionalAccess}/policy-admin-phish-resistant-mfa`),
    strengths,
    emergencyAccess,
  ],
  lastChecked: '2026-12-23',
});
