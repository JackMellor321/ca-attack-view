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
