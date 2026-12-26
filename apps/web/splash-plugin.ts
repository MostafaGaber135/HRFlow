// Puts the splash screen, its styles and the design tokens it needs into index.html, so the first thing on screen is
// the brand in the right theme, not a white page. React removes it once the first page is ready (app/boot-splash.ts).
// Next to it waits, unseen, what public/boot.js puts in its place when that page never comes.
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import type { Plugin } from 'vite';
import { ar } from './src/i18n/locales/ar.ts';
import { en, type Messages } from './src/i18n/locales/en.ts';

/** Where index.html wants them. */
const STYLE_PLACE = '<!-- splash:style -->';
const MARKUP_PLACE = '<!-- splash:markup -->';
const STYLE_SHEETS = /\s*<link rel="stylesheet"[^>]*>/g;

/** The sign on the app's other problem pages (Lucide's TriangleAlert). */
const WARNING_PATHS = [
  'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
  'M12 9v4',
  'M12 17h.01',
];

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

const mark = (strokeWidth: string, ...paths: string[]) =>
  '<span class="splash-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">` +
  `${paths.map((path) => `<path d="${path}"></path>`).join('')}</svg></span>`;

/** The same elements as SplashScreen in components/hr/splash-screen.tsx. */
export const SPLASH_MARKUP =
  `<div role="status" class="splash splash-screen"><div class="splash-body">${mark('2.4', 'M20 6 9 17l-5-5')}` +
  '<b class="splash-name">HRFlow</b><span class="splash-track" aria-hidden="true"><i></i></span>' +
  '<span class="splash-words"><span lang="ar">جارٍ التحميل</span><span lang="en">Loading</span></span></div></div>';

/** The same elements as NoAnswerScreen in components/hr/splash-screen.tsx. */
export const noAnswerMarkup = ({ common }: Messages) =>
  `<main class="splash splash-screen splash-problem"><div role="alert">${mark('1.8', ...WARNING_PATHS)}` +
  `<h1>${common.noAnswerTitle}</h1><p>${common.noAnswerBody}</p>` +
  `<button type="button">${common.retry}</button></div></main>`;

const template = (language: string, messages: Messages) =>
  `<template id="no-answer-${language}">${noAnswerMarkup(messages)}</template>`;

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

export function withSplash(html: string): string {
  // The design's pages come this way too (design-reference-plugin.ts); they keep their style sheets.
  if (!html.includes(MARKUP_PLACE)) return html;
  const styles = compact(
    `body{margin:0;background:var(--bg)}${tokenVariables()}${read('./src/components/hr/splash.css')}`,
  );
  const markup = `<div id="boot-splash">${SPLASH_MARKUP}</div>${template('ar', ar)}${template('en', en)}`;
  // The app's style sheet moves behind the splash: in <head> it keeps the window white until it has arrived.
  const sheets = html.match(STYLE_SHEETS)?.join('') ?? '';
  return html
    .replace(STYLE_SHEETS, '')
    .replace(STYLE_PLACE, `<style>${styles}</style>`)
    .replace(MARKUP_PLACE, `${markup}${sheets}`);
}

export function splashPlugin(): Plugin {
  return { name: 'hrflow-splash', transformIndexHtml: (html) => withSplash(html) };
}
