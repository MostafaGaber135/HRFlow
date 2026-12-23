// The sample company's settings as the prototype shows them, and a stand-in for map tiles: tests must not load
// pictures from a public map server.
import { DEFAULT_LEAVE_POLICY, LEGAL_BASELINE, type CompanySettings } from '@hrflow/shared';
import type { Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { COMPANY } from '../../../api/src/demo/data/sample-data';

export const SAMPLE_SETTINGS: CompanySettings = {
  workplace: {
    workingWeekdays: [0, 1, 2, 3, 4],
    workStart: '09:00',
    workEnd: '17:00',
    gracePeriodMinutes: 15,
    address: COMPANY.address,
    officeRestricted: true,
    office: { latitude: COMPANY.officeLatitude, longitude: COMPANY.officeLongitude },
    radiusMeters: 150,
  },
  leavePolicy: { ...DEFAULT_LEAVE_POLICY, baselineVersion: LEGAL_BASELINE.version },
};

const BLANK_TILE = PNG.sync.write(new PNG({ width: 1, height: 1 }));

export async function mockMapTiles(page: Page): Promise<void> {
  await page.route(
    (url) => url.hostname.endsWith('openstreetmap.org'),
    (route) => route.fulfill({ contentType: 'image/png', body: BLANK_TILE }),
  );
}
