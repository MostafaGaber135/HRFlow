import { describe, expect, it } from 'vitest';
import { deviceName, isPhone } from './device-name';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile Safari/604.1';

describe('deviceName', () => {
  it.each([
    [CHROME, 'Chrome · Windows'],
    [`${CHROME} Edg/143.0`, 'Edge · Windows'],
    [IPHONE, 'Safari · iPhone'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0', 'Firefox · Linux'],
  ])('reads %s', (userAgent, name) => {
    expect(deviceName(userAgent)).toBe(name);
  });
  it('gives up on anything else', () => {
    expect(deviceName('curl')).toBeUndefined();
    expect(deviceName(null)).toBeUndefined();
  });
  it('tells phones from computers', () => {
    expect([isPhone(IPHONE), isPhone(CHROME), isPhone(null)]).toEqual([true, false, false]);
  });
});
