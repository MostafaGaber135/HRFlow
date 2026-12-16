// Writes the report as an A4 PDF: title, details, the four figures and the two tables, mirrored in Arabic.
// writeReportPdf(document) returns the stream at once; pages are produced while it is read.
import PDFDocument from 'pdfkit';
import { drawText, registerFonts, type FontWeight } from './pdf-text.js';
import type { ReportDocument, ReportFigure, ReportTable } from './report-document.js';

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

interface LineStyle {
  size?: number;
  weight?: FontWeight;
  color?: string;
}

/** Keeps the cursor and the direction, and starts a new page when a line would not fit. */
class ReportPage {
  private y = PAGE_MARGIN;
  private readonly rtl: boolean;
  private readonly width: number;

  constructor(
    private readonly pdf: PDFKit.PDFDocument,
    report: ReportDocument,
  ) {
    this.rtl = report.locale === 'ar';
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

  /** Two cells side by side; the first one sits where reading starts. */
  row(label: string, value: string, { weight = 'regular', filled = false } = {}): void {
    this.ensureRoom(LINE_HEIGHT);
    if (filled) this.pdf.rect(PAGE_MARGIN, this.y, this.width, LINE_HEIGHT).fill(COLORS.header);
    const half = this.width / 2;
    const [labelX, valueX] = this.rtl
      ? [PAGE_MARGIN + half, PAGE_MARGIN]
      : [PAGE_MARGIN, PAGE_MARGIN + half];
    const style = { size: BODY_SIZE, weight: weight as FontWeight, color: COLORS.ink };
    const textY = this.y + (LINE_HEIGHT - BODY_SIZE) / 2 - 1;
    this.draw(label, labelX + CELL_PADDING, half - CELL_PADDING * 2, style, textY);
    this.draw(value, valueX + CELL_PADDING, half - CELL_PADDING * 2, style, textY);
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

const figureText = ({ value, suffix }: ReportFigure) =>
  value === null ? NO_VALUE : `${String(value)}${suffix}`;

function drawTable(page: ReportPage, { title, columns, rows }: ReportTable): void {
  page.space(SECTION_GAP);
  // A heading never stays alone at the bottom of a page.
  page.ensureRoom(SECTION_SIZE * 2 + LINE_HEIGHT * 2);
  page.line(title, { size: SECTION_SIZE, weight: 'bold' });
  page.row(...columns, { weight: 'bold', filled: true });
  for (const row of rows) page.row(row.label, figureText(row));
}

export function writeReportPdf(report: ReportDocument): NodeJS.ReadableStream {
  const pdf = new PDFDocument({
    size: 'A4',
    margin: PAGE_MARGIN,
    lang: report.locale,
    info: { Title: report.title },
  });
  registerFonts(pdf);
  const page = new ReportPage(pdf, report);
  page.line(report.title, { size: TITLE_SIZE, weight: 'bold' });
  for (const { label, value } of report.details)
    page.line(`${label}: ${value}`, { color: COLORS.muted });
  page.space(SECTION_GAP);
  for (const figure of report.figures) page.row(figure.label, figureText(figure));
  for (const table of report.tables) drawTable(page, table);
  pdf.end();
  return pdf;
}
