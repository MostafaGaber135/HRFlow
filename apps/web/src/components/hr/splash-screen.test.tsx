// The splash in index.html and the React one must be the same elements, or the hand-over would be visible. The same goes
// for the message they turn into when the server does not answer.
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { expect, it } from 'vitest';
import { createI18n, resources } from '@/i18n';
import { noAnswerMarkup, SPLASH_MARKUP, withSplash } from '../../../splash-plugin';
import { NoAnswerScreen, SplashScreen } from './splash-screen';

function expectMarkup(screen: ReactNode, markup: string): void {
  const { container } = render(screen);
  const fromPage = document.createElement('div');
  fromPage.innerHTML = markup;
  expect(container.innerHTML).toBe(fromPage.innerHTML);
}

it('has the markup that index.html starts with', () => {
  expectMarkup(<SplashScreen />, SPLASH_MARKUP);
});

it.each(['ar', 'en'] as const)('says in %s what index.html says without an answer', (locale) => {
  const screen = (
    <I18nextProvider i18n={createI18n(locale)}>
      <NoAnswerScreen />
    </I18nextProvider>
  );
  expectMarkup(screen, noAnswerMarkup(resources[locale]));
});

it('leaves the style sheets of the design’s own pages where they are', () => {
  const page = '<html><head><link rel="stylesheet" href="/tokens.css"></head><body></body></html>';
  expect(withSplash(page)).toBe(page);
});
