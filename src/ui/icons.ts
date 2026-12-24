import Braces from '@lucide/svelte/icons/braces';
import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste';
import Cookie from '@lucide/svelte/icons/cookie';
import Crown from '@lucide/svelte/icons/crown';
import KeyRound from '@lucide/svelte/icons/key-round';
import Laptop from '@lucide/svelte/icons/laptop';
import Mail from '@lucide/svelte/icons/mail';
import MonitorSmartphone from '@lucide/svelte/icons/monitor-smartphone';
import MonitorUp from '@lucide/svelte/icons/monitor-up';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import ShieldHalf from '@lucide/svelte/icons/shield-half';
import ShieldQuestion from '@lucide/svelte/icons/shield-question-mark';
import ShieldX from '@lucide/svelte/icons/shield-x';
import UserRoundKey from '@lucide/svelte/icons/user-round-key';
import Users from '@lucide/svelte/icons/users';
import Waypoints from '@lucide/svelte/icons/waypoints';
import type { ResultKind } from '../attacks/assess';

const attackIcons = new Map([
  ['password-spray', KeyRound],
  ['legacy-authentication', Mail],
  ['adversary-in-the-middle', Waypoints],
  ['token-replay', Cookie],
  ['device-code-phishing', MonitorSmartphone],
  ['sign-in-code-theft', ClipboardPaste],
  ['admin-compromise', Crown],
  ['unmanaged-device', Laptop],
  ['guest-access', Users],
  ['own-mfa-method', UserRoundKey],
  ['own-device', MonitorUp],
  ['stolen-app-secret', Braces],
]);

export const resultIcons: Record<ResultKind, typeof ShieldX> = {
  'gets-through': ShieldX,
  'cant-tell': ShieldQuestion,
  partial: ShieldHalf,
  blocked: ShieldCheck,
};

export function attackIcon(attackId: string): typeof ShieldX {
  return attackIcons.get(attackId) ?? ShieldX;
}
