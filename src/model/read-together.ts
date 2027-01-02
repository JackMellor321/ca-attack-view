import { noExtraFiles, parseExtraFile, type ExtraFiles } from './extra-files';
import { parseExport, type ParseOutcome } from './parse-export';

export interface NamedText { name: string; text: string }

export type TogetherOutcome =
  | (Extract<ParseOutcome, { ok: true }> & { name: string; extras: ExtraFiles })
  | { ok: false; error: string };

/** One policy export and each kind of optional file, with room for a mistake. */
export const MOST_FILES = 10;

/**
 * Sorts out a policy export and any optional files chosen with it. One bad file stops them all,
 * so nobody reads a report thinking that a file is part of it when it isn't.
 */
export function readTogether(files: NamedText[]): TogetherOutcome {
  if (files.length > MOST_FILES) return refuse(`That’s ${files.length} files. Choose your policy export and any optional files for the same tenant.`);
  const read = files.map((file) => ({ ...file, outcome: parseExport(file.text) }));
  // An empty list could be any of the files, so it's the export only when it's alone.
  const exports = read.filter(({ outcome }) => outcome.ok && (outcome.policies.length || files.length === 1));
  if (exports.length > 1) {
    return refuse('More than one of these files is a policy export. Choose one, or use “Compare two exports” further down.');
  }
  const main = exports[0];
  if (!main?.outcome.ok) return refuse(whyNoExport(read));

  let extras = noExtraFiles;
  for (const file of files) {
    if (file.name === main.name && file.text === main.text) continue;
    const outcome = parseExtraFile(file.text, main.outcome.policies);
    if (!outcome.ok) return refuse(`${file.name}: ${outcome.error}`);
    for (const kind of Object.keys(outcome.extra) as (keyof ExtraFiles)[]) {
      if (extras[kind]) return refuse(`${file.name}: another of these files holds the same kind of list. Choose one of each.`);
    }
    extras = { ...extras, ...outcome.extra };
  }
  return { ...main.outcome, name: main.name, extras };
}

function whyNoExport(read: (NamedText & { outcome: ParseOutcome })[]): string {
  const unknown = read.find(({ text, outcome }) => !outcome.ok && !parseExtraFile(text, []).ok);
  if (unknown && !unknown.outcome.ok) return read.length > 1 ? `${unknown.name}: ${unknown.outcome.error}` : unknown.outcome.error;
  return read.length > 1
    ? 'None of these files is a policy export. Choose your policy export along with them.'
    : 'This is one of the optional files. The report needs your policy export too, so choose both files together.';
}

const refuse = (error: string): TogetherOutcome => ({ ok: false, error });
