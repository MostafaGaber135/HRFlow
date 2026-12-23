// The PDF viewer inside a request's file dialog: pages are really drawn (white paper in both themes), zoom works, the
// viewer loads only when a PDF is opened, and a damaged file says what to do. Runs in Chromium and, as the closest
// thing to iPhone's Safari, in WebKit with an iPhone's screen (the `iphone` project).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { sampleRequestId } from '../visual/leave-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { PDF_OPENS } from './pick';

const FILE = 'medical-report.pdf';

// WebKit loads the app's many separate source files from the dev server slowly when four tests run at once.
test.slow();

function pdfPage(id: number, content: number): string {
  return `${String(id)} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]/Resources<</Font<</F 7 0 R>>>>/Contents ${String(content)} 0 R>>endobj\n`;
}

function pdfText(id: number, text: string): string {
  const stream = `BT /F 40 Tf 20 200 Td (${text}) Tj ET`;
  return `${String(id)} 0 obj<</Length ${String(stream.length)}>>stream\n${stream}\nendstream endobj\n`;
}

/** Two pages with text in a font the file does not carry, so the viewer's own font files are used. */
const TWO_PAGES = [
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n',
  '2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj\n',
  pdfPage(3, 5),
  pdfPage(4, 6),
  pdfText(5, 'Rest two days'),
  pdfText(6, 'Second page'),
  '7 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
].join('');

async function openFile(page: Page, body: string, theme: 'light' | 'dark'): Promise<Locator> {
  await prepareApp(page, { locale: 'en', theme, reference: 'prototype' });
  await mockApi(page, 'manager');
  await page.route('**/attachment', (route) =>
    route.fulfill({ contentType: 'application/pdf', body }),
  );
  await page.goto(`/requests/${sampleRequestId('R-1052')}`);
  await page.getByRole('button', { name: `Open ${FILE}` }).click();
  return page.getByRole('dialog', { name: FILE });
}

/** The page's corner colour and whether anything dark is drawn on it. */
function drawn(canvas: Locator) {
  return canvas.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) return null;
    const data = element.getContext('2d')?.getImageData(0, 0, element.width, element.height).data;
    if (!data) return null;
    let dark = 0;
    for (let index = 0; index < data.length; index += 4)
      if ((data[index] ?? 255) < 100 && data[index + 3] === 255) dark += 1;
    return { paper: [...data.slice(0, 3)], hasText: dark > 100 };
  });
}

for (const theme of ['light', 'dark'] as const)
  test(`9d-C5 every page of a PDF is drawn on white paper (${theme})`, async ({ page }) => {
    const dialog = await openFile(page, TWO_PAGES, theme);
    for (const name of ['Page 1 of 2', 'Page 2 of 2']) {
      const canvas = dialog.getByRole('img', { name });
      await canvas.scrollIntoViewIfNeeded();
      await expect
        .poll(() => drawn(canvas), PDF_OPENS)
        .toEqual({ paper: [255, 255, 255], hasText: true });
    }
    await expect(dialog.getByText('Rest two days')).toBeAttached();
  });

test('9d-C5 zoom makes the page wider and stops at its ends', async ({ page }) => {
  const dialog = await openFile(page, TWO_PAGES, 'light');
  const first = dialog.getByRole('img', { name: 'Page 1 of 2' });
  // Drawn first: the pages' real height can bring a scrollbar, which makes them a little narrower.
  await expect.poll(() => drawn(first), PDF_OPENS).toMatchObject({ hasText: true });
  const before = (await first.boundingBox())?.width ?? 0;
  await expect(dialog.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  await expect
    .poll(async () => ((await first.boundingBox())?.width ?? 0) / before)
    .toBeCloseTo(1.5, 1);
  await dialog.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(async () => (await first.boundingBox())?.width).toBeCloseTo(before, 0);
});

test('9d-C5 the PDF code is fetched only when a PDF is opened', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (/pdf-pages|pdfjs/.test(request.url())) asked.push(request.url());
  });
  await prepareApp(page, { locale: 'en', theme: 'light', reference: 'prototype' });
  await mockApi(page, 'manager');
  await page.goto(`/requests/${sampleRequestId('R-1052')}`);
  await expect(page.getByRole('button', { name: `Open ${FILE}` })).toBeVisible(PDF_OPENS);
  expect(asked).toEqual([]);
  await page.getByRole('button', { name: `Open ${FILE}` }).click();
  await expect(page.getByRole('img', { name: /^Page 1/ })).toBeVisible(PDF_OPENS);
  expect(asked.length).toBeGreaterThan(0);
});

test('9d-C5 a damaged PDF says so, and can still be downloaded', async ({ page }) => {
  const dialog = await openFile(page, 'not a pdf at all', 'light');
  await expect(dialog.getByRole('alert')).toContainText("can't be shown here", PDF_OPENS);
  await expect(dialog.getByRole('button', { name: 'Download' })).toBeEnabled();
});
