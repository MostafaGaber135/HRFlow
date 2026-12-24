// Writes the report as an A4 PDF: title, details, the figures and the tables, mirrored in Arabic.
// writeReportPdf(document) returns the stream at once; pages are produced while it is read.
import type { Locale } from '@hrflow/shared';
import PDFDocument from 'pdfkit';
import { drawText, registerFonts, type FontWeight } from './pdf-text.js';
import type { ReportDocument, ReportTable, ReportValue } from './report-document.js';

const PAGE_MARGIN = 48;
const LINE_HEIGHT = 22;
const SECTION_GAP = 16;
const CELL_PADDING = 8;
const TITLE_SIZE = 22;
const SECTION_SIZE = 14;
const BODY_SIZE = 11;
/** Design tokens (light theme): --ink, --ink-muted, --border and --primary-soft. */
const COLORS = { ink: '#0F172A', muted: '#52607A', border: '#E2E5EE', header: '#E8E8FD' };
const NO_VALUE = '—';
const NAME_SHARE = 0.28;

interface LineStyle {
  size?: number;
  weight?: FontWeight;
  color?: string;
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

/** Keeps the cursor and the direction, and starts a new page when a line would not fit. */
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
    this.ensureRoom(size * 2);
    this.draw(text, PAGE_MARGIN, this.width, { size, weight, color });
    this.y += size * 2;
  }

  /** Cells side by side; the first one sits where reading starts. */
  row(
    cells: readonly string[],
    { weight = 'regular', filled = false, shares }: RowStyle = {},
  ): void {
    this.ensureRoom(LINE_HEIGHT);
    if (filled) this.pdf.rect(PAGE_MARGIN, this.y, this.width, LINE_HEIGHT).fill(COLORS.header);
    const style = { size: BODY_SIZE, weight, color: COLORS.ink };
    const textY = this.y + (LINE_HEIGHT - BODY_SIZE) / 2 - 1;
    let start = 0;
    for (const [index, cell] of cells.entries()) {
      const width = this.width * (shares?.[index] ?? columnShare(index, cells.length));
      const x = this.rtl ? PAGE_MARGIN + this.width - start - width : PAGE_MARGIN + start;
      this.draw(cell, x + CELL_PADDING, width - CELL_PADDING * 2, style, textY);
      start += width;
    }
    this.y += LINE_HEIGHT;
    this.pdf
      .moveTo(PAGE_MARGIN, this.y)
      .lineTo(PAGE_MARGIN + this.width, this.y)
      .lineWidth(1)
      .stroke(COLORS.border);
  }

  private draw(
    text: string,
    x: number,
    width: number,
    { size, weight, color }: Required<LineStyle>,
    y = this.y,
  ): void {
    this.pdf.fillColor(color);
    const direction = this.rtl ? 'rtl' : 'ltr';
    drawText(this.pdf, text, { x, y, width, size, weight, direction });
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
