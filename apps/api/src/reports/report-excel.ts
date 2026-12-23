// Writes the report as an .xlsx workbook: a summary sheet and one sheet per table, right-to-left in Arabic.
import writeExcelFile, { type FileContent, type Row, type Sheet } from 'write-excel-file/node';
import { date, header, heading, number, percent, text } from './excel-cells.js';
import type { ReportDocument, ReportTable, ReportValue } from './report-document.js';

const COLUMN_WIDTH = 34;
/** Excel refuses sheet names longer than this. */
const SHEET_NAME_LIMIT = 31;
const NO_VALUE = '—';

function valueCell({ value, suffix }: ReportValue) {
  if (value === null) return text(NO_VALUE);
  return suffix ? percent(value) : number(value);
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
  ...rows.map(({ label, day, values }) => [
    day ? date(day) : text(label),
    ...values.map(valueCell),
  ]),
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
