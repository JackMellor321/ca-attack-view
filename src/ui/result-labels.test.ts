import { expect, it } from 'vitest';
import { guestTypes } from '../rules/coverage';
import { groupExclusions } from './result-labels';

it('lists an exclusion once, with every policy that has it', () => {
  expect(groupExclusions([
    { policyName: 'A', kind: 'group', value: 'g' },
    { policyName: 'B', kind: 'group', value: 'g' },
    { policyName: 'B', kind: 'user', value: 'g' },
  ])).toEqual([
    { kind: 'group', value: 'g', policies: ['A', 'B'] },
    { kind: 'user', value: 'g', policies: ['B'] },
  ]);
});

it('gives guest types readable names, and keeps unknown ones', () => {
  const [some, all] = groupExclusions([
    { policyName: 'A', kind: 'guest', value: 'serviceProvider,newType' },
    { policyName: 'A', kind: 'guest', value: guestTypes.join(',') },
  ]);
  expect(some?.value).toBe('service provider users, newType');
  expect(all?.value).toBe('every type of guest or external user');
});

it('names built-in roles and Microsoft’s own apps, and keeps the ID', () => {
  const role = 'd29b2b05-8046-44ba-8758-1e26182fcf32';
  const app = '01CB2876-7EBD-4AA4-9CC9-D28BD4D359A9';
  expect(groupExclusions([
    { policyName: 'A', kind: 'role', value: role },
    { policyName: 'A', kind: 'application', value: app },
    { policyName: 'A', kind: 'group', value: role },
    { policyName: 'A', kind: 'application', value: 'constructor' },
  ])).toEqual([
    { kind: 'role', value: role, name: 'Directory Synchronization Accounts', policies: ['A'] },
    { kind: 'application', value: app, name: 'Device Registration Service', policies: ['A'] },
    { kind: 'group', value: role, policies: ['A'] },
    { kind: 'application', value: 'constructor', policies: ['A'] },
  ]);
});

it('names a group and says how many users it has, if the groups file does', () => {
  const group = { id: 'g', name: 'Break glass', users: 2 };
  expect(groupExclusions([{ policyName: 'A', kind: 'group', value: 'g', group }])).toEqual([
    { kind: 'group', value: 'g', name: 'Break glass', size: '2 users', policies: ['A'] },
  ]);
  const [unknown] = groupExclusions([{ policyName: 'A', kind: 'group', value: 'g', group: { ...group, users: null } }]);
  expect(unknown).not.toHaveProperty('size');
});
