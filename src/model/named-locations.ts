/**
 * What's inside a tenant's named locations. The policy export gives only their IDs, so this
 * comes from an optional second file.
 * https://learn.microsoft.com/en-us/graph/api/resources/namedlocation?view=graph-rest-1.0
 */

/** Both ends are included. IPv6 addresses are counted on from the last IPv4 one, so one list can hold both. */
export interface IpRange {
  from: bigint;
  to: bigint;
}

interface LocationName {
  id: string;
  /** Untrusted text from the upload. Never render it as HTML. */
  name: string;
}

export type NamedLocation = LocationName & (
  | {
    kind: 'ip';
    trusted: boolean;
    /** Sorted, with any that touch or overlap joined up. */
    ranges: IpRange[];
    /** How many ranges the file lists. */
    listed: number;
  }
  /** Worked out from the IP address. `includesUnknown` covers addresses that match no country. */
  | { kind: 'country'; codes: ReadonlySet<string>; includesUnknown: boolean }
  /** Anything whose reach can't be compared, such as a location that uses GPS. */
  | { kind: 'other'; about: string }
);

/** Found by lower-case ID. */
export type NamedLocations = ReadonlyMap<string, NamedLocation>;

export function findLocation(locations: NamedLocations, id: string): NamedLocation | undefined {
  return locations.get(id.toLowerCase());
}

/**
 * ISO 3166-1 codes, apart from places where nobody lives (AQ, BV, GS, HM, TF and UM). Blocking only
 * those would stop nobody, so a location doesn't need them to count as every country.
 */
export const everyCountry = (
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ '
  + 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR '
  + 'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP '
  + 'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ '
  + 'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW '
  + 'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ '
  + 'UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');

export function hasEveryCountry(codes: ReadonlySet<string>): boolean {
  return everyCountry.every((code) => codes.has(code));
}

const MFA_TRUSTED_IPS = '00000000-0000-0000-0000-000000000000';

/** IP ranges an admin has marked as trusted, rather than a location known only by its ID. */
export function isTrustedRange(id: string): boolean {
  return id === 'AllTrusted' || id === MFA_TRUSTED_IPS;
}

const IPV4_ADDRESSES = 1n << 32n;

/** Null if it isn't a valid range in CIDR notation, such as `203.0.113.0/24`. */
export function readCidr(cidr: string): IpRange | null {
  const [, address = '', prefixText = ''] = /^([0-9a-f.:]+)\/(\d{1,3})$/i.exec(cidr) ?? [];
  const isV6 = address.includes(':');
  const value = isV6 ? readIpv6(address) : readIpv4(address);
  const bits = isV6 ? 128 : 32;
  const prefix = Number(prefixText);
  if (value === null || prefixText === '' || prefix > bits) return null;
  const size = 1n << BigInt(bits - prefix);
  // Microsoft’s own examples have addresses part-way through a range, so start from its beginning.
  const from = value - (value % size) + (isV6 ? IPV4_ADDRESSES : 0n);
  return { from, to: from + size - 1n };
}

function readIpv4(address: string): bigint | null {
  const parts = address.split('.');
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return null;
  return parts.reduce((total, part) => total * 256n + BigInt(part), 0n);
}

function readIpv6(address: string): bigint | null {
  const halves = address.split('::');
  if (halves.length > 2) return null;
  const [start = [], end = []] = halves.map((half) => (half ? half.split(':') : []));
  const missing = 8 - start.length - end.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const parts = [...start, ...Array<string>(missing).fill('0'), ...end];
  if (!parts.every((part) => /^[0-9a-f]{1,4}$/i.test(part))) return null;
  return parts.reduce((total, part) => total * 65536n + BigInt(`0x${part}`), 0n);
}

export function joinRanges(ranges: IpRange[]): IpRange[] {
  const joined: IpRange[] = [];
  for (const range of [...ranges].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))) {
    const last = joined.at(-1);
    if (last && range.from <= last.to + 1n) last.to = range.to > last.to ? range.to : last.to;
    else joined.push({ ...range });
  }
  return joined;
}

/** How the first list of ranges sits against the second. Both must come from `joinRanges`. */
export function compareRanges(inner: IpRange[], outer: IpRange[]): 'inside' | 'outside' | 'overlaps' {
  let inside = 0;
  let touching = 0;
  let place = 0;
  for (const { from, to } of inner) {
    while (place < outer.length && outer[place]!.to < from) place += 1;
    const other = outer[place];
    if (!other || other.from > to) continue;
    touching += 1;
    if (other.from <= from && other.to >= to) inside += 1;
  }
  if (touching === 0) return 'outside';
  return inside === inner.length ? 'inside' : 'overlaps';
}
