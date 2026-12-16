// Puts the splash screen, its styles and the design tokens it needs into index.html, so the first thing on screen is
// the brand in the right theme, not a white page. React removes it once the first page is ready (app/boot-splash.ts).
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import type { Plugin } from 'vite';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

/** The same elements as components/hr/splash-screen.tsx. */
export const SPLASH_MARKUP =
  '<div role="status" class="splash splash-screen"><div class="splash-body">' +
  '<span class="splash-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"></path></svg></span>' +
  '<b class="splash-name">HRFlow</b><span class="splash-track" aria-hidden="true"><i></i></span>' +
  '<span class="splash-words"><span lang="ar">جارٍ التحميل</span><span lang="en">Loading</span></span></div></div>';

/** Colours, spacing and radii; the text classes after them belong to the app. */
function tokenVariables(): string {
  return read('./src/styles/tokens.css').split('.display-lg')[0] ?? '';
}

function compact(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splashPlugin(): Plugin {
  return {
    name: 'hrflow-splash',
    transformIndexHtml: (html) => {
      const styles = compact(
        `body{margin:0;background:var(--bg)}${tokenVariables()}${read('./src/components/hr/splash.css')}`,
      );
      return html
        .replace('<!-- splash:style -->', `<style>${styles}</style>`)
        .replace('<!-- splash:markup -->', `<div id="boot-splash">${SPLASH_MARKUP}</div>`);
    },
  };
}
