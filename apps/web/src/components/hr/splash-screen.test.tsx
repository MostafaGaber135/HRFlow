// The splash in index.html and the React one must be the same elements, or the hand-over would be visible.
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SPLASH_MARKUP } from '../../../splash-plugin';
import { SplashScreen } from './splash-screen';

it('has the markup that index.html starts with', () => {
  const { container } = render(<SplashScreen />);
  const fromPage = document.createElement('div');
  fromPage.innerHTML = SPLASH_MARKUP;
  expect(container.innerHTML).toBe(fromPage.innerHTML);
});
