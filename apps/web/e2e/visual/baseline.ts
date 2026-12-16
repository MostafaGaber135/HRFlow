// Comparison with our own approved pictures, for parts the design has no reference for (or that the product owner
// changed on purpose). UPDATE_BASELINES=1 writes the pictures; look at them before committing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { DEFAULT_DIFF_BUDGET_PERCENT } from './budgets';
import { comparePngs } from './compare';
import { recordResult, saveImages } from './report';

const DIRECTORY = new URL('./baselines/', import.meta.url);

export function expectBaseline(key: string, actual: Buffer, reason: string): void {
  const file = new URL(`${key}.png`, DIRECTORY);
  if (process.env.UPDATE_BASELINES) {
    mkdirSync(DIRECTORY, { recursive: true });
    writeFileSync(file, actual);
    return;
  }
  if (!existsSync(file))
    throw new Error(`No approved picture for ${key}: run with UPDATE_BASELINES=1.`);
  const expected = readFileSync(file);
  const comparison = comparePngs(expected, actual);
  saveImages(key, { expected, actual, diff: comparison.diffPng });
  recordResult({
    key,
    reference: `baselines/${key}.png`,
    diffPercent: comparison.diffPercent,
    budgetPercent: DEFAULT_DIFF_BUDGET_PERCENT,
    sizeMatches: comparison.sizeMatches,
    size: `${String(comparison.width)}x${String(comparison.height)}`,
    note: `Our own approved picture. ${reason}`,
  });
  expect(comparison.sizeMatches, `${key}: size differs`).toBe(true);
  expect(comparison.diffPercent, key).toBeLessThanOrEqual(DEFAULT_DIFF_BUDGET_PERCENT);
}
