// The words inside a PDF, page after page, for tests that read what a downloaded file really says. Our PDFs draw every
// run of letters on its own, so the pieces are joined without spaces: search for one run, not for a sentence.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export async function pdfText(file: Buffer): Promise<string> {
  const task = getDocument({ data: new Uint8Array(file), verbosity: 0 });
  const pdf = await task.promise;
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    pages.push(items.map((item) => ('str' in item ? item.str : '')).join('\n'));
  }
  const { info } = await pdf.getMetadata();
  await task.destroy();
  return [JSON.stringify(info), ...pages].join('\n');
}
