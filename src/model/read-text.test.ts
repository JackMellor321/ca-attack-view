import { describe, expect, it } from 'vitest';
import { readText } from './read-text';

const text = '{ "displayName": "Bloc d’accès" }';
/** Two bytes for each character, after a byte order mark. */
function utf16(littleEndian: boolean): ArrayBuffer {
  const view = new DataView(new ArrayBuffer((text.length + 1) * 2));
  [...`\uFEFF${text}`].forEach((character, index) => view.setUint16(index * 2, character.charCodeAt(0), littleEndian));
  return view.buffer;
}

describe('readText', () => {
  it('reads UTF-8, with or without a byte order mark', () => {
    for (const mark of ['', '\uFEFF']) expect(readText(new TextEncoder().encode(mark + text).buffer)).toBe(text);
  });

  it('reads the UTF-16 that Windows PowerShell saves', () => {
    expect(readText(utf16(true))).toBe(text);
    expect(readText(utf16(false))).toBe(text);
  });

  it('copes with an empty file', () => {
    expect(readText(new ArrayBuffer(0))).toBe('');
  });
});
