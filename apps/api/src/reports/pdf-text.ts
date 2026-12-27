// Arabic and English text for PDFKit. PDFKit joins Arabic letters but does not order mixed lines, so a text is
// split here into runs (Unicode bidi), put in visual order, and each run drawn with the font that has its letters.
// A text wider than its place continues on the next line; nothing is cut.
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

/** A text before it is broken into lines, with the direction level of each character. */
interface LevelText {
  text: string;
  levels: Uint8Array;
}

export interface TextStyle {
  width: number;
  size: number;
  weight: FontWeight;
  direction: TextDirection;
}

/** One line ready to be drawn: its runs from left to right. */
export interface TextLine {
  runs: { text: string; font: string; width: number }[];
  width: number;
}

export interface TextPlace extends Pick<TextStyle, 'width' | 'size' | 'direction'> {
  x: number;
  y: number;
}

/** Part of a text, by the numbers of its characters. */
interface Part {
  start: number;
  end: number;
}

const moduleRequire = createRequire(import.meta.url);
const bidi = bidiFactory();
/** What the Arabic font file can draw: the Arabic block and spaces. Everything else comes from Inter. */
const ARABIC_FONT = /[\u0600-\u06FF\s]/;
/** Arabic-Indic digits run left to right, yet only the Arabic font has them. */
const ARABIC_DIGIT = /[\u0660-\u066C\u06F0-\u06F9]/;
/** Marks pasted with a name: they have no shape, and a font without them draws a box. */
const INVISIBLE = /[\u200B-\u200D\u202A-\u202E\u2060-\u2069\uFEFF]/g;
/** These two have no shape either, but say where a sign belongs: the minus of an Arabic amount, left of its number. */
const DIRECTION_MARK = /[\u200E\u200F]/;
const WORD = /\S+/g;
/** A letter with the marks above and below it. */
const LETTER = /.\p{M}*/gsu;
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

function toLevelText(source: string, direction: TextDirection): LevelText {
  // NFC: a name typed as letter + mark (ا + ٔ) becomes the one letter the font has (أ).
  const text = source.replace(INVISIBLE, '').replace(/\s+/g, ' ').normalize('NFC');
  return { text, levels: bidi.getEmbeddingLevels(text, direction).levels };
}

/** A line's runs from left to right on the page; characters stay in reading order inside a run. */
function lineRuns({ text, levels }: LevelText, { start, end }: Part): TextRun[] {
  const runs: LevelRun[] = [];
  for (let index = start; index < end; index += 1) {
    const level = levels[index] ?? 0;
    const character = text.charAt(index);
    if (DIRECTION_MARK.test(character)) continue;
    const rightToLeft = level % 2 === RIGHT_TO_LEFT_PARITY;
    const arabic = ARABIC_DIGIT.test(character) || (rightToLeft && ARABIC_FONT.test(character));
    const script = arabic ? 'arabic' : 'latin';
    const last = runs.at(-1);
    if (last?.level === level && last.script === script) last.text += character;
    else runs.push({ text: character, level, script });
  }
  return reorder(runs).map(toTextRun);
}

/** The runs of a text that stays on one line. */
export function visualRuns(source: string, direction: TextDirection): TextRun[] {
  const text = toLevelText(source, direction);
  return lineRuns(text, { start: 0, end: text.text.length });
}

const OPTIONS = { features: WHOLE_RUN, lineBreak: false };

function measured(pdf: PDFKit.PDFDocument, runs: TextRun[], { size, weight }: TextStyle): TextLine {
  const wide = runs.map(({ text, script }) => {
    const font = `${script}-${weight}`;
    return { text, font, width: pdf.font(font).fontSize(size).widthOfString(text, OPTIONS) };
  });
  return { runs: wide, width: wide.reduce((sum, run) => sum + run.width, 0) };
}

const partsOf = (text: string, pattern: RegExp, { start, end }: Part): Part[] =>
  Array.from(text.slice(start, end).matchAll(pattern), ({ 0: { length }, index }) => ({
    start: start + index,
    end: start + index + length,
  }));

/** The text on as many lines as it needs, broken between words; only a word wider than a whole line is broken itself. */
export function wrapText(pdf: PDFKit.PDFDocument, source: string, style: TextStyle): TextLine[] {
  const text = toLevelText(source, style.direction);
  const everything = { start: 0, end: text.text.length };
  const lineOf = (part: Part) => measured(pdf, lineRuns(text, part), style);
  const fits = ({ width }: TextLine) => width <= style.width;
  const whole = lineOf(everything);
  if (fits(whole)) return [whole];
  const parts = partsOf(text.text, WORD, everything).flatMap((word) =>
    fits(lineOf(word)) ? [word] : partsOf(text.text, LETTER, word),
  );
  const lines: TextLine[] = [];
  let line: Part | undefined;
  for (const part of parts) {
    const longer: Part = { start: line?.start ?? part.start, end: part.end };
    if (line && !fits(lineOf(longer))) {
      lines.push(lineOf(line));
      line = part;
    } else line = longer;
  }
  return line ? [...lines, lineOf(line)] : [whole];
}

/** Draws one line inside `width`, starting at the side the direction starts from. */
export function drawLine(pdf: PDFKit.PDFDocument, line: TextLine, place: TextPlace): void {
  let x = place.direction === 'rtl' ? place.x + place.width - line.width : place.x;
  for (const run of line.runs) {
    // "baseline" keeps the two fonts on one line although their ascents differ.
    pdf.font(run.font).fontSize(place.size);
    pdf.text(run.text, x, place.y + place.size, { ...OPTIONS, baseline: 'alphabetic' });
    x += run.width;
  }
}
