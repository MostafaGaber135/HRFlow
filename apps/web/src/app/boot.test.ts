// public/boot.js runs before any module can load, so it repeats the language rules of the shared resolver. This test
// runs the real file and compares, so the two cannot drift apart. It also waits for the message after a silent minute.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveLocale } from '@hrflow/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BOOT = readFileSync(resolve(__dirname, '../../public/boot.js'), 'utf8');
const root = document.documentElement;

function boot(stored: Record<string, string>, languages: string[], dark: boolean): void {
  localStorage.clear();
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  vi.stubGlobal('navigator', { languages });
  vi.stubGlobal('matchMedia', () => ({ matches: dark }));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
  new Function(BOOT)();
}

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '<meta name="theme-color" content="">';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('boot.js', () => {
  const devices = [undefined, 'ar', 'en', 'de'];
  const browsers = [[], ['ar'], ['ar-EG', 'en'], ['en-US', 'ar'], ['fr'], ['arn']];
  it.each(devices.flatMap((device) => browsers.map((browser) => ({ device, browser }))))(
    'picks the shared resolver’s language for $device and $browser',
    ({ device, browser }) => {
      boot(device ? { 'hrflow.locale': device } : {}, browser, false);
      const expected = resolveLocale({ device, browser });
      expect(root.lang).toBe(expected);
      expect(root.dir).toBe(expected === 'ar' ? 'rtl' : 'ltr');
    },
  );

  it.each([
    [{}, true, 'dark', '#0b1020'],
    [{}, false, 'light', '#f6f7fb'],
    [{ 'hrflow.theme': 'light' }, true, 'light', '#f6f7fb'],
    [{ 'hrflow.theme': 'neon' }, true, 'dark', '#0b1020'],
  ])('theme for %j with a dark system %s', (stored, dark, theme, colour) => {
    boot(stored, ['en'], dark);
    expect(root.dataset.theme).toBe(theme);
    expect(document.querySelector('meta[name=theme-color]')).toHaveAttribute('content', colour);
  });

  describe('when no page comes', () => {
    const MESSAGE_AFTER_MS = 65_000;
    const message = (language: string) =>
      `<template id="no-answer-${language}"><p>${language}</p><button>again</button></template>`;
    const splash = () => document.getElementById('boot-splash');

    beforeEach(() => {
      document.body.innerHTML = `<div id="boot-splash"><i>…</i></div>${message('ar')}${message('en')}`;
    });

    it.each(['ar', 'en'])(
      'says so in %s after a minute, with a button that starts over',
      (lang) => {
        const reload = vi.fn();
        vi.stubGlobal('location', { reload });
        boot({ 'hrflow.locale': lang }, [], false);
        vi.advanceTimersByTime(MESSAGE_AFTER_MS - 1);
        expect(splash()).toHaveTextContent('…');
        vi.advanceTimersByTime(1);
        expect(splash()).toHaveTextContent(`${lang}again`);
        expect(reload).not.toHaveBeenCalled();
        splash()?.querySelector('button')?.click();
        expect(reload).toHaveBeenCalledOnce();
      },
    );

    it('leaves a page alone that has replaced the splash', () => {
      boot({}, [], false);
      document.body.innerHTML = `<main>the page</main>${message('en')}`;
      vi.advanceTimersByTime(MESSAGE_AFTER_MS);
      expect(document.body).toHaveTextContent(/^the page$/);
    });
  });
});
