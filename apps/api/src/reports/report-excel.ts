// Writes the report as an .xlsx workbook: a summary sheet and one sheet per table, right-to-left in Arabic.
// Figures are real numbers; names are always text cells, so a department called "=1+1" is never a formula.
import writeExcelFile, { type FileContent, type Row, type Sheet } from 'write-excel-file/node';
import type { ReportDocument, ReportTable, ReportValue } from './report-document.js';

const COLUMN_WIDTH = 34;
const PERCENT_FORMAT = '0.0"%"';
const PLAIN_FORMAT = '0.##';
/** Excel refuses sheet names longer than this. */
const SHEET_NAME_LIMIT = 31;
const HEADER_FILL = '#E8E8FD';
const NO_VALUE = '—';

const text = (value: string) => ({ type: String, value });
const heading = (value: string) => ({ ...text(value), fontWeight: 'bold' as const });
const header = (value: string) => ({ ...heading(value), backgroundColor: HEADER_FILL });

function valueCell({ value, suffix }: ReportValue) {
  if (value === null) return text(NO_VALUE);
  return { type: Number, value, format: suffix ? PERCENT_FORMAT : PLAIN_FORMAT };
}

function summaryRows(report: ReportDocument): Row[] {
  return [
    [heading(report.title)],
    ...report.details.map(({ label, value }) => [text(label), text(value)]),
    [],
    ...report.figures.map((figure) => [text(figure.label), valueCell(figure)]),
  ];
}

const tableRows = ({ columns, rows }: ReportTable): Row[] => [
  columns.map(header),
  ...rows.map(({ label, values }) => [text(label), ...values.map(valueCell)]),
];

export function writeReportExcel(report: ReportDocument): Promise<NodeJS.ReadableStream> {
  const sheetOf = (name: string, data: Row[], columns = 2): Sheet<FileContent> => ({
    sheet: name.slice(0, SHEET_NAME_LIMIT),
    data,
    rightToLeft: report.locale === 'ar',
    columns: Array.from({ length: columns }, () => ({ width: COLUMN_WIDTH })),
  });
  return writeExcelFile([
    sheetOf(report.title, summaryRows(report)),
    ...report.tables.map((table) => sheetOf(table.title, tableRows(table), table.columns.length)),
  ]).toStream();
}
