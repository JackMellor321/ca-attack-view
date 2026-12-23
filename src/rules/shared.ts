import type { Source } from '../model/result';
import type { Route } from './coverage';

export const conditionalAccess = 'https://learn.microsoft.com/en-us/entra/identity/conditional-access';

export function learn(title: string, url: string): Source {
  return { title, url };
}

export const modernClients: Route[] = [{ client: 'browser' }, { client: 'mobileAppsAndDesktopClients' }];
export const legacyClients: Route[] = [{ client: 'exchangeActiveSync' }, { client: 'other' }];

export const emergencyAccess = learn(
  'Manage emergency access accounts',
  'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access',
);
export const strengths = learn(
  'Authentication strengths',
  'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths',
);
export const protectingTokens = learn(
  'Protecting tokens',
  'https://learn.microsoft.com/en-us/entra/identity/devices/protecting-tokens-microsoft-entra-id',
);
export const grantControls = learn('Grant controls', `${conditionalAccess}/concept-conditional-access-grant`);
