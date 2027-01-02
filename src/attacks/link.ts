import { attacks, type Attack } from './catalogue';

/**
 * The attack named in the page's address, so another site can link to one. The next report opens at it.
 * Null for any address that doesn't name an attack.
 */
export function attackFromAddress(search: string): Attack | null {
  const wanted = new URLSearchParams(search).get('attack');
  return attacks.find(({ id }) => id === wanted) ?? null;
}
