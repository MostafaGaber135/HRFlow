// Writes visual-regression artifacts: expected/actual/diff PNGs, one JSON file per result (tests run side by side and
// must not share a file) and a Markdown table built from them.
// Output goes to e2e/visual/__output__/ (git-ignored); the Markdown table feeds the phase reports.
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RENAME_ATTEMPTS = 20;
const RENAME_PAUSE_MILLISECONDS = 25;
export const OUTPUT_DIRECTORY = fileURLToPath(new URL('./__output__/', import.meta.url));
const RESULTS_DIRECTORY = `${OUTPUT_DIRECTORY}results/`;

export interface VisualResult {
  key: string;
  reference: string;
  diffPercent: number;
  budgetPercent: number;
  sizeMatches: boolean;
  size: string;
  note: string;
}

export function saveImages(
  key: string,
  images: Record<'expected' | 'actual' | 'diff', Buffer>,
): void {
  mkdirSync(OUTPUT_DIRECTORY, { recursive: true });
  for (const [kind, buffer] of Object.entries(images)) {
    writeFileSync(`${OUTPUT_DIRECTORY}${key}.${kind}.png`, buffer);
  }
}

function readResults(): VisualResult[] {
  return readdirSync(RESULTS_DIRECTORY)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(RESULTS_DIRECTORY + name, 'utf8')) as VisualResult);
}

function toMarkdown(results: VisualResult[]): string {
  const rows = results
    .sort((first, second) => first.key.localeCompare(second.key))
    .map((result) => {
      const status = result.diffPercent <= result.budgetPercent ? 'pass' : 'over budget';
      return `| ${result.key} | ${result.reference} | ${result.diffPercent.toFixed(2)}% | ${String(result.budgetPercent)}% | ${status} | ${result.size}${result.sizeMatches ? '' : ' (size differs)'} | ${result.note} |`;
    });
  return [
    '| Comparison | Reference | Diff | Budget | Status | Size | Note |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}

/** Writes beside the target and renames, so a reader never meets half a file. */
function replaceFile(path: string, content: string): void {
  const draft = `${path}.${String(process.pid)}.draft`;
  writeFileSync(draft, content);
  for (let attempt = 1; ; attempt += 1)
    try {
      renameSync(draft, path);
      return;
    } catch (error) {
      // Windows refuses while another worker has the file open; that takes a few milliseconds.
      if (attempt === RENAME_ATTEMPTS) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RENAME_PAUSE_MILLISECONDS);
    }
}

/** Records one result, replacing an earlier run of the same key. */
export function recordResult(result: VisualResult): void {
  mkdirSync(RESULTS_DIRECTORY, { recursive: true });
  replaceFile(`${RESULTS_DIRECTORY}${result.key}.json`, JSON.stringify(result, null, 2));
  replaceFile(`${OUTPUT_DIRECTORY}report.md`, toMarkdown(readResults()));
}
