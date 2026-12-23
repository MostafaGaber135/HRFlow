// Arabic and English text for PDFKit. PDFKit joins Arabic letters but does not order mixed lines, so a line is
// split here into runs (Unicode bidi), put in visual order, and each run drawn with the font that has its letters.
import { createRequire } from 'node:module';
import bidiFactory from 'bidi-js';

export type FontWeight = 'regular' | 'bold';
export type TextDirection = 'ltr' | 'rtl';

export interface TextRun {
  text: string;
  script: 'arabic' | 'latin';
}

interface LevelRun extends TextRun {
  level: number;
}

export interface TextPlace {
  x: number;
  y: number;
  width: number;
  size: number;
  weight: FontWeight;
  direction: TextDirection;
}

const moduleRequire = createRequire(import.meta.url);
const bidi = bidiFactory();
/** What the Arabic font file can draw: the Arabic block and spaces. Everything else comes from Inter. */
const ARABIC_FONT = /[\u0600-\u06FF\s]/;
/** Arabic-Indic digits run left to right, yet only the Arabic font has them. */
const ARABIC_DIGIT = /[\u0660-\u066C\u06F0-\u06F9]/;
/** Direction and joining marks pasted with a name: they have no shape, and a font without them draws a box. */
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const ELLIPSIS = '…';
const RIGHT_TO_LEFT_PARITY = 1;
const FONT_FILES = {
  'arabic-regular':
    '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff',
  'arabic-bold':
    '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff',
  'latin-regular': '@fontsource/inter/files/inter-latin-400-normal.woff',
  'latin-bold': '@fontsource/inter/files/inter-latin-700-normal.woff',
};
/** Any explicit feature makes PDFKit shape a run as a whole; otherwise it lays words out left to right. */
const WHOLE_RUN: PDFKit.Mixins.OpenTypeFeatures[] = ['calt'];

export function registerFonts(pdf: PDFKit.PDFDocument): void {
  for (const [name, file] of Object.entries(FONT_FILES))
    pdf.registerFont(name, moduleRequire.resolve(file));
}

/** Unicode rule L2: from the highest level down, reverse every stretch of runs at that level or above. */
function reorder(runs: LevelRun[]): LevelRun[] {
  const ordered = [...runs];
  const highest = Math.max(0, ...runs.map((run) => run.level));
  for (let level = highest; level > 0; level -= 1) {
    let start = 0;
    while (start < ordered.length) {
      let end = start;
      while ((ordered[end]?.level ?? -1) >= level) end += 1;
      ordered.splice(start, end - start, ...ordered.slice(start, end).reverse());
      start = end + 1;
    }
  }
  return ordered;
}

/** The Arabic font turns its own letters around; punctuation drawn with the Latin one is mirrored here. */
function toTextRun({ text, level, script }: LevelRun): TextRun {
  if (script === 'arabic' || level % 2 !== RIGHT_TO_LEFT_PARITY) return { text, script };
  const mirrored = Array.from(text)
    .reverse()
    .map((char) => bidi.getMirroredCharacter(char) ?? char);
  return { text: mirrored.join(''), script };
}

/** The line's runs from left to right on the page; characters stay in reading order inside a run. */
export function visualRuns(source: string, direction: TextDirection): TextRun[] {
  // NFC: a name typed as letter + mark (ا + ٔ) becomes the one letter the font has (أ).
  const line = source.replace(INVISIBLE, '').normalize('NFC');
  const { levels } = bidi.getEmbeddingLevels(line, direction);
  const runs: LevelRun[] = [];
  for (let index = 0; index < line.length; index += 1) {
    const level = levels[index] ?? 0;
    const character = line.charAt(index);
    const rightToLeft = level % 2 === RIGHT_TO_LEFT_PARITY;
    const arabic = ARABIC_DIGIT.test(character) || (rightToLeft && ARABIC_FONT.test(character));
    const script = arabic ? 'arabic' : 'latin';
    const last = runs.at(-1);
    if (last?.level === level && last.script === script) last.text += character;
    else runs.push({ text: character, level, script });
  }
  return reorder(runs).map(toTextRun);
}

const OPTIONS = { features: WHOLE_RUN, lineBreak: false };

function measuredRuns(pdf: PDFKit.PDFDocument, line: string, place: TextPlace) {
  const runs = visualRuns(line, place.direction).map(({ text, script }) => {
    const font = `${script}-${place.weight}`;
    return { text, font, width: pdf.font(font).fontSize(place.size).widthOfString(text, OPTIONS) };
  });
  return { runs, total: runs.reduce((sum, run) => sum + run.width, 0) };
}

/** Cut with "…" when it is wider than its place, so a long name never runs into the next column. */
function fittingRuns(pdf: PDFKit.PDFDocument, line: string, place: TextPlace) {
  const whole = measuredRuns(pdf, line, place);
  if (whole.total <= place.width) return whole;
  const letters = Array.from(line);
  let kept = Math.floor((letters.length * place.width) / whole.total) + 1;
  let cut = whole;
  while (cut.total > place.width && kept > 0) {
    kept -= 1;
    cut = measuredRuns(pdf, letters.slice(0, kept).join('').trimEnd() + ELLIPSIS, place);
  }
  return cut;
}

/** Draws one line inside `width`, starting at the side the direction starts from. */
export function drawText(pdf: PDFKit.PDFDocument, line: string, place: TextPlace): void {
  const { runs, total } = fittingRuns(pdf, line, place);
  let x = place.direction === 'rtl' ? place.x + place.width - total : place.x;
  for (const run of runs) {
    // "baseline" keeps the two fonts on one line although their ascents differ.
    pdf.font(run.font).fontSize(place.size);
    pdf.text(run.text, x, place.y + place.size, { ...OPTIONS, baseline: 'alphabetic' });
    x += run.width;
  }
}
