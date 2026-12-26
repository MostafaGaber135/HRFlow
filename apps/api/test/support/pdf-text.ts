// What a PDF really says, for tests that read a downloaded file. Our PDFs draw every run of letters on its own:
// pdfText joins the runs page after page without spaces, pdfPieces tells where on the page each one stands.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfPiece {
  page: number;
  text: string;
  /** In points; x from the left edge, y from the bottom edge to the line the letters stand on. */
  x: number;
  y: number;
  width: number;
}

async function readPdf(file: Buffer) {
  const task = getDocument({ data: new Uint8Array(file), verbosity: 0 });
  const pdf = await task.promise;
  const pages: PdfPiece[][] = [];
  for (let page = 1; page <= pdf.numPages; page += 1) {
    const { items } = await (await pdf.getPage(page)).getTextContent();
    pages.push(
      items.flatMap((item) => {
        if (!('str' in item)) return [];
        const [, , , , x, y] = item.transform as number[];
        return [{ page, text: item.str, x: x ?? 0, y: y ?? 0, width: item.width }];
      }),
    );
  }
  const { info } = await pdf.getMetadata();
  await task.destroy();
  return { info, pages };
}

export async function pdfText(file: Buffer): Promise<string> {
  const { info, pages } = await readPdf(file);
  return [
    JSON.stringify(info),
    ...pages.map((page) => page.map(({ text }) => text).join('\n')),
  ].join('\n');
}

/** Everything drawn on the pages, in the order it was drawn. */
export async function pdfPieces(file: Buffer): Promise<PdfPiece[]> {
  const { pages } = await readPdf(file);
  return pages.flat().filter(({ text }) => text.trim() !== '');
}
