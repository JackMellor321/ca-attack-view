/** Entries as Graph lists them, for tests. Every tenant here is made up. */

export const ipLocation = (id: string, cidrs: string[], isTrusted = false) => ({
  '@odata.type': '#microsoft.graph.ipNamedLocation', id, displayName: id, isTrusted,
  ipRanges: cidrs.map((cidrAddress) => ({ '@odata.type': cidrAddress.includes(':') ? '#microsoft.graph.iPv6CidrRange' : '#microsoft.graph.iPv4CidrRange', cidrAddress })),
});

export const countryLocation = (id: string, countriesAndRegions: string[], extra: Record<string, unknown> = {}) => ({
  '@odata.type': '#microsoft.graph.countryNamedLocation', id, displayName: id, countriesAndRegions,
  includeUnknownCountriesAndRegions: false, countryLookupMethod: 'clientIpAddress', ...extra,
});
