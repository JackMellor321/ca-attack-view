/**
 * Turns a file's bytes into text. Windows PowerShell saves UTF-16 by default, which not
 * every browser spots for itself.
 */
export function readText(bytes: ArrayBuffer): string {
  const [first, second] = new Uint8Array(bytes);
  const encoding = first === 0xff && second === 0xfe ? 'utf-16le' : first === 0xfe && second === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}
