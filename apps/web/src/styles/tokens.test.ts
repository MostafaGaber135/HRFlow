// @vitest-environment node
// Guards against drift between the app styles and the design source of truth in docs/design.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (relativePath: string) =>
  readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

interface TypeStyle {
  name: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: number;
}
interface TokenFile {
  type: { groups: { styles: TypeStyle[] }[] };
}

const designTokens = JSON.parse(read('../../../../docs/design/tokens.json')) as TokenFile;
const globals = read('./globals.css');

/** The design writes 14px; the app writes 0.875rem, which is the same until someone sets a larger text size. */
const REM_PIXELS = 16;
const inRem = (pixels: string) => `${String(Number.parseFloat(pixels) / REM_PIXELS)}rem`;

function themeValue(variable: string): string | undefined {
  const match = new RegExp(`${variable}:\\s*([^;]+);`).exec(globals);
  return match?.[1]?.trim();
}

describe('design tokens', () => {
  it('ships tokens.css byte-for-byte as in docs/design', () => {
    expect(read('./tokens.css')).toBe(read('../../../../docs/design/tokens.css'));
  });

  const styles = designTokens.type.groups.flatMap((group) => group.styles);

  it.each(styles)('maps type style $name to the Tailwind theme', (style) => {
    expect(themeValue(`--text-${style.name}`)).toBe(inRem(style.fontSize));
    expect(themeValue(`--text-${style.name}--line-height`)).toBe(inRem(style.lineHeight));
    const regularWeight = 400;
    const expectedWeight =
      style.fontWeight === regularWeight ? undefined : String(style.fontWeight);
    expect(themeValue(`--text-${style.name}--font-weight`)).toBe(expectedWeight);
  });

  it('removes the default Tailwind palette so only tokens are available', () => {
    expect(globals).toContain('--color-*: initial;');
    expect(globals).not.toMatch(/--color-[a-z-]+:\s*#/);
  });
});
