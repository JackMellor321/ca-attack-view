/** Text that's equal for equal settings. Graph doesn't promise an order for keys or lists. */
export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).sort().join()}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null';
  return `{${Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).sort().join()}}`;
}
