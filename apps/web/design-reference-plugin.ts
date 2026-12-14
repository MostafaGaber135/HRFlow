// Dev-only Vite plugin that serves docs/design under /__design/ as visual-regression references.
// It injects tokens.css + bundle.css into component previews (as the design host does), swaps Google Fonts
// for the app's self-hosted files so both sides render with identical fonts, and applies ?theme=light|dark.
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import type { Connect, Plugin, ViteDevServer } from 'vite';

export const DESIGN_REFERENCE_PREFIX = '/__design/';
const FONTS_STYLESHEET = '/e2e/visual/reference-fonts.css';
const GOOGLE_FONT_LINK = /<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>/g;
const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

function stylesheetLink(href: string): string {
  return `<link rel="stylesheet" href="${href}">`;
}

function withTheme(html: string, theme: string | null): string {
  if (theme !== 'light' && theme !== 'dark') return html;
  const htmlTag = /<html([^>]*)>/.exec(html);
  if (!htmlTag) return `<html data-theme="${theme}">${html}`;
  const attributes = (htmlTag[1] ?? '').replace(/\sdata-theme="[^"]*"/, '');
  return html.replace(htmlTag[0], `<html${attributes} data-theme="${theme}">`);
}

function injectReferenceStyles(html: string, isComponentPreview: boolean): string {
  const links = [stylesheetLink(FONTS_STYLESHEET)];
  if (isComponentPreview) {
    links.unshift(
      stylesheetLink(`${DESIGN_REFERENCE_PREFIX}tokens.css`),
      stylesheetLink(`${DESIGN_REFERENCE_PREFIX}components/bundle.css`),
    );
  }
  const withoutGoogleFonts = html.replace(GOOGLE_FONT_LINK, '');
  return withoutGoogleFonts.includes('<head>')
    ? withoutGoogleFonts.replace('<head>', `<head>${links.join('')}`)
    : `${links.join('')}${withoutGoogleFonts}`;
}

function resolveInsideDocs(designRoot: string, urlPath: string): string | null {
  const relativePath = decodeURIComponent(urlPath.slice(DESIGN_REFERENCE_PREFIX.length));
  const absolutePath = resolve(designRoot, relativePath);
  return absolutePath.startsWith(designRoot + sep) ? absolutePath : null;
}

function createMiddleware(server: ViteDevServer, designRoot: string): Connect.NextHandleFunction {
  return (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith(DESIGN_REFERENCE_PREFIX)) {
      next();
      return;
    }
    const filePath = resolveInsideDocs(designRoot, url.pathname);
    if (!filePath) {
      response.statusCode = 403;
      response.end();
      return;
    }
    void serveFile(server, filePath, url, response).catch(() => {
      response.statusCode = 404;
      response.end();
    });
  };
}

async function serveFile(
  server: ViteDevServer,
  filePath: string,
  url: URL,
  response: Parameters<Connect.NextHandleFunction>[1],
): Promise<void> {
  const extension = extname(filePath);
  if (extension !== '.html') {
    response.setHeader('Content-Type', CONTENT_TYPES[extension] ?? 'application/octet-stream');
    response.end(await readFile(filePath));
    return;
  }
  const isComponentPreview = /components[\\/][^\\/]+[\\/]preview\.html$/.test(filePath);
  const source = await readFile(filePath, 'utf8');
  const html = withTheme(
    injectReferenceStyles(source, isComponentPreview),
    url.searchParams.get('theme'),
  );
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(await server.transformIndexHtml(url.pathname, html));
}

export function designReferencePlugin(designRoot: string): Plugin {
  return {
    name: 'hrflow-design-reference',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(createMiddleware(server, resolve(designRoot)));
    },
  };
}
