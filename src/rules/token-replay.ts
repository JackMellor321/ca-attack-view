import type { Policy } from '../model/policy';
import type { AttackResult, AttackRule, PolicyEvidence } from '../model/result';
import { emptyGroupsNote, excludedGroupsNote, inactiveEffect, list, unique } from './attack-rule';
import { onlyBlocks, sessionControlIsOn } from './controls';
import { exclusionsOf, measure, reachesNobody } from './coverage';
import { unclearPlaces } from './location-reach';
import { locationNotes, networkConditions } from './location-notes';
import { describeLocations } from '../model/describe-locations';
import { conditionalAccess, learn, modernClients, protectingTokens } from './shared';

/**
 * Token protection covers only some apps and platforms, so it can't earn more than Partial.
 * Microsoft's v1.0 documentation leaves the setting out, so its absence proves nothing.
 */
export const tokenReplay: AttackRule = (policies) => {
  const enabled = policies.filter(({ state }) => state === 'enabled');
  const protection = policies.filter((policy) => sessionControlIsOn(policy, 'secureSignInSession'));
  const findings = modernClients.map((route) => measure(enabled, { target: { kind: 'everyone' }, route }, onlyBlocks));
  const blocks = unique(findings.flatMap((finding) => finding.policies));
  const byLocation = blocks.filter((policy) => policy.conditions.locations !== null);
  const clear = byLocation.filter((policy) => unclearPlaces(policy) === null);
  const unclear = byLocation.flatMap((policy) => unclearPlaces(policy) ?? []);

  const locationsKnown = byLocation.some(({ conditions }) => conditions.locations?.named);
  const places = unique(clear.flatMap(({ conditions: { locations } }) => (locations?.named ? [describeLocations(locations, locations.named)] : [])));

  const build = (
    outcome: Pick<AttackResult, 'result'> & { partialReason?: 'coverage-gap' }, reason: string, fix: string, cited: Policy[], unsure: string[],
  ): AttackResult => {
    const exclusions = cited.flatMap(exclusionsOf);
    return {
      attackId: 'token-replay',
      ...outcome,
      reason,
      policies: cited.map((policy) => ({ name: policy.displayName, effect: effectOf(policy) })),
      exclusions,
      cannotVerify: [...unsure, ...excludedGroupsNote(exclusions)],
      fix,
      sources: [learn('Token protection', `${conditionalAccess}/concept-token-protection`), protectingTokens, ...(locationsKnown ? [networkConditions] : [])],
      lastChecked: '2026-12-23',
    } as AttackResult;
  };

  if (findings.every(({ status }) => status === 'covered')) {
    return build({ result: 'blocked' }, 'Every sign-in is blocked, so a stolen token can’t be used to get a new one.', 'Nothing to change.', blocks, []);
  }

  const active = protection.filter((policy) => policy.state === 'enabled' && !reachesNobody(policy));
  const forNobody = protection.filter((policy) => policy.state === 'enabled' && reachesNobody(policy));
  if (active.length) {
    return build(
      { result: 'partial', partialReason: 'coverage-gap' },
      'Token protection ties sign-ins to one device, but only in some apps and on some platforms.',
      'Keep token protection on for the apps that support it. For the rest, limit sign-ins to trusted networks or shorten sessions for risky sign-ins.',
      unique([...active, ...byLocation]),
      ['Which devices and app versions support token protection.', 'What happens in browsers, where support is limited to a preview.'],
    );
  }

  if (clear.length) {
    return build(
      { result: 'partial', partialReason: 'coverage-gap' },
      `A stolen sign-in token can’t be renewed from a blocked location, but it still works anywhere the policy allows.${places.length ? ` The policies block only ${list(places)}.` : ''}`,
      'Add token protection for the apps that support it, and keep the allowed locations as small as you can.',
      byLocation,
      [...unclear, ...locationNotes(clear), 'Whether token protection is on. Microsoft’s v1.0 documentation doesn’t list the setting.'],
    );
  }

  if (unclear.length) {
    return build(
      { result: 'cant-tell' },
      'A policy blocks some sign-ins by location, but it isn’t clear which places.',
      'Find out what the location covers. Add token protection for the apps that support it, and keep the allowed locations as small as you can.',
      byLocation,
      [...unclear, 'Whether token protection is on. Microsoft’s v1.0 documentation doesn’t list the setting.'],
    );
  }

  if (forNobody.length) {
    return build(
      { result: 'gets-through' },
      'Token protection is turned on, but only for an empty group, so it protects nobody.',
      'Check whether that group should be empty. Add a pilot group first, then check the sign-in logs for apps that are affected.',
      protection,
      emptyGroupsNote(forNobody),
    );
  }

  if (protection.length) {
    return build(
      { result: 'gets-through' },
      'Token protection is set up, but no policy that uses it is turned on.',
      'Check the sign-in logs for apps that would be affected, then turn it on for a pilot group first.',
      protection,
      [],
    );
  }

  return build(
    { result: 'cant-tell' },
    'No policy shows token protection, but the export may leave that setting out.',
    'Look for token protection under Session in the Entra admin centre. It covers only some apps and platforms.',
    [],
    unique([
      'Whether token protection is on. Microsoft’s v1.0 documentation doesn’t list the setting.',
      ...findings.flatMap(({ unknowns }) => unknowns),
    ]),
  );
};

function effectOf(policy: Policy): PolicyEvidence['effect'] {
  if (policy.state !== 'enabled') return inactiveEffect(policy);
  if (reachesNobody(policy)) return 'nobody';
  return onlyBlocks(policy) === 'yes' ? 'blocks' : 'requires-control';
}
