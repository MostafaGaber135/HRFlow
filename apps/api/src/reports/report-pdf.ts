// Writes the report as an A4 PDF: title, details, the figures and the tables, mirrored in Arabic.
// writeReportPdf(document) returns the stream at once; pages are produced while it is read.
import type { Locale } from '@hrflow/shared';
import PDFDocument from 'pdfkit';
import { drawLine, registerFonts, wrapText, type FontWeight, type TextLine } from './pdf-text.js';
import type { ReportDocument, ReportTable, ReportValue } from './report-document.js';

const PAGE_MARGIN = 48;
const LINE_HEIGHT = 22;
const SECTION_GAP = 16;
const CELL_PADDING = 8;
const TITLE_SIZE = 22;
const SECTION_SIZE = 14;
const BODY_SIZE = 11;
/** From one line of a text to its next one, in font sizes: room for the marks above and below Arabic letters. */
const LINE_PITCH = 1.4;
/** Design tokens (light theme): --ink, --ink-muted, --border and --primary-soft. */
const COLORS = { ink: '#0F172A', muted: '#52607A', border: '#E2E5EE', header: '#E8E8FD' };
const NO_VALUE = '—';
const NAME_SHARE = 0.28;

interface LineStyle {
  size?: number;
  weight?: FontWeight;
  color?: string;
}

interface LinePlace {
  x: number;
  y: number;
  width: number;
  size: number;
  color: string;
}

interface RowStyle {
  weight?: FontWeight;
  filled?: boolean;
  /** Each column's part of the width; without it the first column is the wide one. */
  shares?: readonly number[];
}

/** How much of the width a column takes: halves for two columns, otherwise a wider one for the names. */
function columnShare(index: number, count: number): number {
  if (count <= 2) return 1 / count;
  return index === 0 ? NAME_SHARE : (1 - NAME_SHARE) / (count - 1);
}

/** What a text adds to the height of its row for the lines after its first one. */
const moreLines = (lines: readonly TextLine[], size: number) =>
  (lines.length - 1) * size * LINE_PITCH;

/** Keeps the cursor and the direction, and starts a new page when a line would not fit. A long text gets more lines. */
export class PdfPage {
  private y = PAGE_MARGIN;
  private readonly rtl: boolean;
  private readonly width: number;

  constructor(
    private readonly pdf: PDFKit.PDFDocument,
    locale: Locale,
  ) {
    this.rtl = locale === 'ar';
    this.width = pdf.page.width - PAGE_MARGIN * 2;
  }

  space(height: number): void {
    this.y += height;
  }

  ensureRoom(height: number): void {
    if (this.y + height <= this.pdf.page.height - PAGE_MARGIN) return;
    this.pdf.addPage();
    this.y = PAGE_MARGIN;
  }

  line(text: string, { size = BODY_SIZE, weight = 'regular', color = COLORS.ink }: LineStyle = {}) {
    const lines = this.wrap(text, this.width, { size, weight });
    const height = size * 2 + moreLines(lines, size);
    this.ensureRoom(height);
    this.draw(lines, { x: PAGE_MARGIN, y: this.y, width: this.width, size, color });
    this.y += height;
  }

  /** Cells side by side; the first one sits where reading starts. */
  row(
    cells: readonly string[],
    { weight = 'regular', filled = false, shares }: RowStyle = {},
  ): void {
    const columns = cells.map((cell, index) => {
      const width = this.width * (shares?.[index] ?? columnShare(index, cells.length));
      const room = width - CELL_PADDING * 2;
      return { width, room, lines: this.wrap(cell, room, { size: BODY_SIZE, weight }) };
    });
    const height =
      LINE_HEIGHT + Math.max(...columns.map(({ lines }) => moreLines(lines, BODY_SIZE)));
    this.ensureRoom(height);
    if (filled) this.pdf.rect(PAGE_MARGIN, this.y, this.width, height).fill(COLORS.header);
    const y = this.y + (LINE_HEIGHT - BODY_SIZE) / 2 - 1;
    let start = 0;
    for (const { width, room, lines } of columns) {
      const left = this.rtl ? PAGE_MARGIN + this.width - start - width : PAGE_MARGIN + start;
      const x = left + CELL_PADDING;
      this.draw(lines, { x, y, width: room, size: BODY_SIZE, color: COLORS.ink });
      start += width;
    }
    this.y += height;
    this.pdf
      .moveTo(PAGE_MARGIN, this.y)
      .lineTo(PAGE_MARGIN + this.width, this.y)
      .lineWidth(1)
      .stroke(COLORS.border);
  }

  private get direction() {
    return this.rtl ? 'rtl' : 'ltr';
  }

  private wrap(
    text: string,
    width: number,
    { size, weight }: Pick<Required<LineStyle>, 'size' | 'weight'>,
  ): TextLine[] {
    return wrapText(this.pdf, text, { width, size, weight, direction: this.direction });
  }

  private draw(lines: readonly TextLine[], { x, y, width, size, color }: LinePlace): void {
    this.pdf.fillColor(color);
    for (const [index, line] of lines.entries())
      drawLine(this.pdf, line, {
        ...{ x, width, size, direction: this.direction },
        y: y + index * size * LINE_PITCH,
      });
  }
}

const figureText = ({ value, suffix }: ReportValue) =>
  value === null ? NO_VALUE : `${String(value)}${suffix}`;

function drawTable(page: PdfPage, { title, columns, rows }: ReportTable): void {
  page.space(SECTION_GAP);
  // A heading never stays alone at the bottom of a page.
  page.ensureRoom(SECTION_SIZE * 2 + LINE_HEIGHT * 2);
  page.line(title, { size: SECTION_SIZE, weight: 'bold' });
  page.row(columns, { weight: 'bold', filled: true });
  for (const { label, values } of rows) page.row([label, ...values.map(figureText)]);
}

interface PagedPdfOptions {
  locale: Locale;
  title: string;
  /** The date written inside the file; now when left out. */
  createdAt?: Date | undefined;
}

/** Starts an A4 document, lets `draw` fill it and returns the stream at once. */
export function writePagedPdf(
  { locale, title, createdAt = new Date() }: PagedPdfOptions,
  draw: (page: PdfPage) => void,
): NodeJS.ReadableStream {
  const pdf = new PDFDocument({
    size: 'A4',
    margin: PAGE_MARGIN,
    lang: locale,
    info: { Title: title, CreationDate: createdAt },
  });
  registerFonts(pdf);
  draw(new PdfPage(pdf, locale));
  pdf.end();
  return pdf;
}

export function writeReportPdf(report: ReportDocument): NodeJS.ReadableStream {
  return writePagedPdf(report, (page) => {
    page.line(report.title, { size: TITLE_SIZE, weight: 'bold' });
    for (const { label, value } of report.details)
      page.line(`${label}: ${value}`, { color: COLORS.muted });
    page.space(SECTION_GAP);
    for (const figure of report.figures) page.row([figure.label, figureText(figure)]);
    for (const table of report.tables) drawTable(page, table);
  });
}
