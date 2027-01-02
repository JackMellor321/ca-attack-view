import { describe, expect, it } from 'vitest';
import { attacks } from './catalogue';
import { attackFromAddress } from './link';

describe('links to an attack', () => {
  it('find the attack they name, with or without a sample', () => {
    for (const attack of attacks) {
      expect(attackFromAddress(`?attack=${attack.id}`)).toBe(attack);
      expect(attackFromAddress(`?sample=typical&attack=${attack.id}`)).toBe(attack);
    }
  });

  it.each(['', '?attack=', '?attack=toString', '?sample=weak', '?attack=<b>'])('ignore %j', (search) => {
    expect(attackFromAddress(search)).toBeNull();
  });
});
