import { describe, it } from 'vitest';

/*
 * Jack: turn each `it.todo` into a real test, one at a time, before writing the
 * rule code that passes it. `makePolicy` in ../testing/make-policy builds the
 * policies. "Full block" means enabled, all users, all apps, both legacy client
 * types, and block.
 */
describe('legacy authentication', () => {
  // Part 1: is it on?
  it.todo('case 1: full block with no exclusions is Blocked');
  it.todo('case 2: full block that is disabled Gets through');
  it.todo('case 3: full block in report-only Gets through and names the policy');

  // Part 2: exclusions
  it.todo('case 4: full block with one group excluded is Partial, exclusions only');
  it.todo('case 5: case 4 plus MFA for all users and apps, no exclusions, is Blocked');

  // Part 3: other controls and combined policies
  it.todo('case 6: MFA for all users, apps and client types, with no legacy block, is Blocked');
  it.todo('case 7: block that covers other but not exchangeActiveSync is Partial, coverage gap');
  it.todo('case 8: two policies that each block one legacy client type is Blocked');

  // Part 4: can't tell
  it.todo("case 9: full block for one group only is Can't tell");
  it.todo("case 10: full block with an unrecognised condition is Can't tell");
});
