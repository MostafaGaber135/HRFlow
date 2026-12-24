// Small real PDFs behind the sample requests' attachments, so opening one from the app works. The page says that it is a
// sample, and it exists in both languages: the public demo answers with the one on screen.
import { buffer } from 'node:stream/consumers';
import type { Bilingual, Locale } from '@hrflow/shared';
import { formatReportDate } from '../../reports/report-document.js';
import { writePagedPdf } from '../../reports/report-pdf.js';

export const SAMPLE_FILE_MIME_TYPE = 'application/pdf';
const TITLE_SIZE = 20;

const LABELS = {
  ar: {
    title: 'تقرير طبي (عينة)',
    name: 'الموظف',
    code: 'الطلب',
    rest: 'فترة الراحة',
    note: 'ملف تجريبي وليس مستندًا طبيًا حقيقيًا',
  },
  en: {
    title: 'Medical report (sample)',
    name: 'Employee',
    code: 'Request',
    rest: 'Rest period',
    note: 'A demo file, not a real medical document',
  },
} as const;

export interface SampleFile {
  language: Locale;
  name: Bilingual;
  requestCode: string;
  from: string;
  to: string;
}

export function sampleMedicalReport(file: SampleFile): Promise<Buffer> {
  const { language: locale } = file;
  const labels = LABELS[locale];
  const rest = [file.from, file.to].map((date) => formatReportDate(date, locale)).join(' – ');
  return buffer(
    writePagedPdf({ locale, title: labels.title }, (page) => {
      page.line(labels.title, { size: TITLE_SIZE, weight: 'bold' });
      page.line(`${labels.name}: ${file.name[locale]}`);
      page.line(`${labels.code}: ${file.requestCode}`);
      page.line(`${labels.rest}: ${rest}`);
      page.line(labels.note);
    }),
  );
}
