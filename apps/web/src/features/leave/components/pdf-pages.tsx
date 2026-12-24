// The pages of a PDF, one under the other, as wide as the viewer: white paper on the viewer's frame in both themes.
// A page is drawn when it comes near the screen. Zoom goes from the full width to three times it; the text of each
// page is there for screen readers. A file PDF.js cannot open (damaged, or with a password) says what to do instead.
import { ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { closing, usePdfDocument, type PDFDocumentProxy, type PDFPageProxy } from './pdf-document';

const ZOOMS = [1, 1.5, 2, 3] as const;
const PAGE_GAP = 12;
/** Safari on iPhone refuses canvases above about 16.7 million pixels. */
const MAX_CANVAS_PIXELS = 16_000_000;
/** Pages this close to the screen are drawn before they are reached. */
const DRAW_AHEAD = '600px';
const A4_RATIO = 297 / 210;

/** The width inside the scrolling area; pages are drawn again when it changes (a phone turned on its side). */
function useWidth(area: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = area.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => {
      setWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [area]);
  return width;
}

/** True from the first time the element comes near the screen. */
function useNear(element: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!element.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: DRAW_AHEAD },
    );
    observer.observe(element.current);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return near;
}

function usePage(document: PDFDocumentProxy, number: number, wanted: boolean) {
  const [page, setPage] = useState<PDFPageProxy>();
  const [text, setText] = useState('');
  useEffect(() => {
    if (!wanted) return undefined;
    const { isClosed, close } = closing();
    const load = async () => {
      const loaded = await document.getPage(number);
      if (isClosed()) return;
      setPage(loaded);
      const { items } = await loaded.getTextContent();
      if (!isClosed()) setText(items.map((item) => ('str' in item ? item.str : '')).join(' '));
    };
    // The document was closed while the page was loading: there is nothing left to show it in.
    load().catch(() => undefined);
    return () => {
      close();
    };
  }, [document, number, wanted]);
  return { page, text };
}

/** Draws the page at this width in CSS pixels, as sharp as the screen (within Safari's limit). */
function useDrawing(page: PDFPageProxy | undefined, width: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!page || !canvas.current || width === 0) return undefined;
    const natural = page.getViewport({ scale: 1 });
    const height = (natural.height / natural.width) * width;
    const sharpness = Math.min(
      window.devicePixelRatio,
      Math.sqrt(MAX_CANVAS_PIXELS / (width * height)),
    );
    const viewport = page.getViewport({ scale: (width / natural.width) * sharpness });
    canvas.current.width = Math.floor(viewport.width);
    canvas.current.height = Math.floor(viewport.height);
    const task = page.render({ canvas: canvas.current, viewport });
    // Cancelled when the width changes or the viewer closes.
    task.promise.catch(() => undefined);
    return () => {
      task.cancel();
    };
  }, [page, width]);
  return canvas;
}

interface PdfPageProps {
  document: PDFDocumentProxy;
  number: number;
  width: number;
}

function PdfPage({ document, number, width }: PdfPageProps) {
  const { t } = useTranslation('leave');
  const holder = useRef<HTMLDivElement>(null);
  const { page, text } = usePage(document, number, useNear(holder));
  const canvas = useDrawing(page, width);
  const natural = page?.getViewport({ scale: 1 });
  const ratio = natural ? natural.height / natural.width : A4_RATIO;
  return (
    <div
      ref={holder}
      style={{ width, height: width * ratio }}
      className="mx-auto bg-white shadow-md"
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={t('pdf.page', { number, total: document.numPages })}
        className="block size-full"
      />
      {text ? (
        <p dir="auto" className="sr-only">
          {text}
        </p>
      ) : null}
    </div>
  );
}

function ZoomBar({ zoom, onZoom }: { zoom: number; onZoom: (index: number) => void }) {
  const { t } = useTranslation('leave');
  return (
    <div className="absolute end-3 bottom-3 flex items-center gap-1 rounded-md border border-border bg-surface p-1 shadow-md">
      <IconButton
        label={t('pdf.zoomOut')}
        disabled={zoom === 0}
        onClick={() => {
          onZoom(zoom - 1);
        }}
      >
        <Icon icon={ZoomOut} />
      </IconButton>
      <IconButton
        label={t('pdf.zoomIn')}
        disabled={zoom === ZOOMS.length - 1}
        onClick={() => {
          onZoom(zoom + 1);
        }}
      >
        <Icon icon={ZoomIn} />
      </IconButton>
    </div>
  );
}

function Pages({ document, name }: { document: PDFDocumentProxy; name: string }) {
  const area = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0);
  const width = useWidth(area) * (ZOOMS[zoom] ?? 1);
  return (
    <div className="relative size-full">
      <div
        ref={area}
        role="region"
        aria-label={name}
        tabIndex={0}
        className="size-full overflow-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {/* Room below the last page, so the end of the file scrolls clear of the zoom buttons. */}
        <div className="grid pb-20" style={{ gap: PAGE_GAP }}>
          {width > 0
            ? Array.from({ length: document.numPages }, (_, index) => (
                <PdfPage key={index} document={document} number={index + 1} width={width} />
              ))
            : null}
        </div>
      </div>
      <ZoomBar zoom={zoom} onZoom={setZoom} />
    </div>
  );
}

export default function PdfPages({ blob, name }: { blob: Blob; name: string }) {
  const { t } = useTranslation('leave');
  const opened = usePdfDocument(blob);
  if (opened.status === 'failed')
    return (
      <p
        role="alert"
        className="m-0 grid h-full place-content-center px-6 text-center text-ink-muted"
      >
        {t('pdf.failed')}
      </p>
    );
  if (opened.status === 'loading') return <Skeleton className="size-full" />;
  return <Pages document={opened.document} name={name} />;
}
