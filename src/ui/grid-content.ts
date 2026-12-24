import { sortByWork, type GridRow, type Mark, type PolicyGrid } from '../attacks/policy-grid';
import { quote } from './report-content';

/** Words for the marks. Each is worded for a policy that's on and for one that isn't. */
export const markLabels: Record<Mark, { on: string; off: string }> = {
  stops: { on: 'Stops it', off: 'Would stop it if on' },
  'stops-except': { on: 'Stops it, apart from exclusions', off: 'Would stop it if on, apart from exclusions' },
  'in-part': { on: 'Helps in part', off: 'Would help in part if on' },
  unclear: { on: 'Can’t tell', off: 'Can’t tell if it would help' },
  none: { on: 'Doesn’t help', off: 'Wouldn’t help' },
};

/** The marks worth explaining. An empty square needs no key. */
export const keyMarks: Mark[] = ['stops', 'stops-except', 'in-part', 'unclear'];

export const gridIntro = 'Each row shows what one policy does by itself. The top row is your result with every policy that’s on.';

/** Which policies do the most, and which do nothing here. */
export function describeWork(grid: PolicyGrid): string {
  const { busiest, most, idle } = sortByWork(grid);
  const names = (policies: typeof idle) => quote(policies.map(({ displayName }) => displayName));
  if (!grid.rows.some(({ policy }) => policy.state === 'enabled')) return 'No policy is on, so none of these is protecting anyone.';
  return [
    busiest.length ? `Of the policies that are on, ${names(busiest)} ${busiest.length === 1 ? 'helps' : 'each help'} with the most attacks: ${most}.` : '',
    idle.length ? `${names(idle)} ${idle.length === 1 ? 'is on but doesn’t help with any of them. It' : 'are on but don’t help with any of them. They'} may still be there for another reason.` : '',
  ].filter(Boolean).join(' ');
}

/** One policy's marks as words, for screens too narrow for the grid. */
export function listMarks({ policy, marks }: GridRow, { attacks }: PolicyGrid): { mark: Mark; label: string; attacks: string[] }[] {
  const wording = policy.state === 'enabled' ? 'on' : 'off';
  return keyMarks.flatMap((mark) => {
    const names = attacks.flatMap(({ attack }, index) => (marks[index] === mark ? [attack.name] : []));
    return names.length ? [{ mark, label: markLabels[mark][wording], attacks: names }] : [];
  });
}
