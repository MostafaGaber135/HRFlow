// Small real PDFs behind the sample requests' attachments, so opening one from the app works. They are stored like
// any upload, and the page says that it is a sample.
import PDFDocument from 'pdfkit';

export const SAMPLE_FILE_MIME_TYPE = 'application/pdf';
const PAGE_MARGIN = 56;
const TITLE_SIZE = 20;
const BODY_SIZE = 12;

export interface SampleFile {
  employeeName: string;
  requestCode: string;
  from: string;
  to: string;
}

export async function sampleMedicalReport(file: SampleFile): Promise<Buffer> {
  const pdf = new PDFDocument({ size: 'A4', margin: PAGE_MARGIN });
  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((done) => pdf.on('end', done));
  pdf.fontSize(TITLE_SIZE).text('Medical report (sample)').moveDown();
  pdf.fontSize(BODY_SIZE);
  for (const line of [
    `Employee: ${file.employeeName}`,
    `Request: ${file.requestCode}`,
    `Rest period: ${file.from} to ${file.to}`,
  ])
    pdf.text(line);
  pdf.moveDown().text('Demo file created by the HRFlow seed. It is not a real medical document.');
  pdf.end();
  await finished;
  return Buffer.concat(chunks);
}
