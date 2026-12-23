// Opens a PDF with PDF.js, which draws the pages itself: iPhone's Safari shows only the first page of a PDF inside a
// page, and our Content Security Policy allows no frames. Its older-browser build is used, for iPhones that are a few
// versions behind. Loaded only with the PDF viewer.
import {
  getDocument,
  PDFWorker,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorkerScript from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
import { useEffect, useState } from 'react';

export type { PDFDocumentProxy, PDFPageProxy };

const DATA = '/pdfjs/';

type Opened =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; document: PDFDocumentProxy };

/** Tells the steps of an effect that are still waiting that the viewer has moved on. */
export function closing() {
  let closed = false;
  return {
    isClosed: () => closed,
    close: () => {
      closed = true;
    },
  };
}

/** The opened document; closing the viewer stops its worker and frees the pages. */
export function usePdfDocument(blob: Blob): Opened {
  const [opened, setOpened] = useState<Opened>({ status: 'loading' });
  useEffect(() => {
    const { isClosed, close } = closing();
    const port = new PdfWorkerScript();
    const worker = PDFWorker.create({ port });
    const open = async () => {
      const data = await blob.arrayBuffer();
      if (isClosed()) return;
      const { promise } = getDocument({
        data,
        worker,
        cMapUrl: `${DATA}cmaps/`,
        standardFontDataUrl: `${DATA}standard_fonts/`,
        wasmUrl: `${DATA}wasm/`,
        useWasm: false,
      });
      const document = await promise;
      if (!isClosed()) setOpened({ status: 'ready', document });
    };
    open().catch(() => {
      if (!isClosed()) setOpened({ status: 'failed' });
    });
    return () => {
      close();
      worker.destroy();
      port.terminate();
    };
  }, [blob]);
  return opened;
}
