// Writes visual-regression artifacts: expected/actual/diff PNGs and a results table (JSON + Markdown).
// Output goes to e2e/visual/__output__/ (git-ignored); the Markdown table feeds the phase reports.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const OUTPUT_DIRECTORY = fileURLToPath(new URL('./__output__/', import.meta.url));
const RESULTS_FILE = `${OUTPUT_DIRECTORY}results.json`;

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
  return existsSync(RESULTS_FILE)
    ? (JSON.parse(readFileSync(RESULTS_FILE, 'utf8')) as VisualResult[])
    : [];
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

/** Records one result, replacing an earlier run of the same key. */
export function recordResult(result: VisualResult): void {
  mkdirSync(OUTPUT_DIRECTORY, { recursive: true });
  const results = [...readResults().filter((entry) => entry.key !== result.key), result];
  writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
  writeFileSync(`${OUTPUT_DIRECTORY}report.md`, toMarkdown(results));
}
