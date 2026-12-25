// The map's credit is written by Leaflet, outside React: it has to follow the language like everything else.
import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it } from 'vitest';
import { createI18n } from '@/i18n';
import { GeofenceMap } from './geofence-map';

const CREDIT = { ar: '© مساهمو OpenStreetMap', en: '© OpenStreetMap contributors' };

afterEach(cleanup);

it.each([
  ['en', 'ar'],
  ['ar', 'en'],
] as const)(
  'shows one credit, in the language on screen, from %s to %s and back',
  async (from, to) => {
    const i18n = createI18n(from);
    // StrictMode disconnects and connects every effect once more, as React may do at any time.
    render(
      <StrictMode>
        <I18nextProvider i18n={i18n}>
          <GeofenceMap office={null} radiusMeters={100} label="map" onPick={() => undefined} />
        </I18nextProvider>
      </StrictMode>,
    );
    const credits = () =>
      [...screen.getByRole('region').querySelectorAll('.leaflet-control-attribution')].map(
        (control) => control.textContent,
      );
    expect(credits()).toEqual([CREDIT[from]]);
    for (const language of [to, from, to]) {
      await act(() => i18n.changeLanguage(language));
      expect(credits()).toEqual([CREDIT[language]]);
    }
  },
);
