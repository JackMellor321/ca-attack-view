import AppWindow from '@lucide/svelte/icons/app-window';
import Blocks from '@lucide/svelte/icons/blocks';
import Braces from '@lucide/svelte/icons/braces';
import Bug from '@lucide/svelte/icons/bug';
import Building from '@lucide/svelte/icons/building';
import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste';
import CodeXml from '@lucide/svelte/icons/code-xml';
import Cookie from '@lucide/svelte/icons/cookie';
import Crown from '@lucide/svelte/icons/crown';
import Database from '@lucide/svelte/icons/database';
import FileWarning from '@lucide/svelte/icons/file-exclamation-point';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import HatGlasses from '@lucide/svelte/icons/hat-glasses';
import IdCard from '@lucide/svelte/icons/id-card';
import KeyRound from '@lucide/svelte/icons/key-round';
import Laptop from '@lucide/svelte/icons/laptop';
import LogIn from '@lucide/svelte/icons/log-in';
import Mail from '@lucide/svelte/icons/mail';
import MonitorSmartphone from '@lucide/svelte/icons/monitor-smartphone';
import MonitorUp from '@lucide/svelte/icons/monitor-up';
import MonitorX from '@lucide/svelte/icons/monitor-x';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import ShieldHalf from '@lucide/svelte/icons/shield-half';
import ShieldQuestion from '@lucide/svelte/icons/shield-question-mark';
import ShieldX from '@lucide/svelte/icons/shield-x';
import Smartphone from '@lucide/svelte/icons/smartphone';
import Ticket from '@lucide/svelte/icons/ticket';
import User from '@lucide/svelte/icons/user';
import UserRoundKey from '@lucide/svelte/icons/user-round-key';
import Users from '@lucide/svelte/icons/users';
import Waypoints from '@lucide/svelte/icons/waypoints';
import type { ResultKind } from '../attacks/assess';
import type { StepIcon } from '../attacks/steps';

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
  ['phished-device', MonitorX],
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

export const stepIcons: Record<StepIcon, typeof ShieldX> = {
  account: IdCard,
  admin: Crown,
  app: Blocks,
  attacker: HatGlasses,
  browser: AppWindow,
  code: CodeXml,
  data: Database,
  device: Laptop,
  'error-page': FileWarning,
  files: FolderOpen,
  mail: Mail,
  malware: Bug,
  microsoft: LogIn,
  organisation: Building,
  phone: Smartphone,
  token: Ticket,
  victim: User,
};
