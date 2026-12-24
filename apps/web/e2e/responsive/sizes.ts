// The screens the app is checked on, from a folded phone's cover to a 4K monitor.
export interface Size {
  width: number;
  height: number;
}

const size = (width: number, height: number): Size => ({ width, height });
export const nameOf = ({ width, height }: Size) => `${String(width)}x${String(height)}`;

export const SIZES: readonly Size[] = [
  ...[size(280, 653), size(320, 568), size(344, 882), size(360, 640), size(375, 667)],
  ...[size(390, 844), size(412, 915), size(430, 932), size(667, 375), size(844, 390)],
  ...[size(932, 430), size(717, 512), size(768, 1024), size(820, 1180), size(1024, 768)],
  ...[size(1024, 1366), size(1280, 720), size(1366, 768), size(1440, 900), size(1536, 864)],
  ...[size(1920, 1080), size(2560, 1440), size(3440, 1440), size(3840, 2160)],
];
/** One of each kind, for the quick set in CI. */
export const QUICK_SIZES: readonly Size[] = [
  ...[size(280, 653), size(390, 844), size(667, 375), size(768, 1024), size(1366, 768)],
  size(3440, 1440),
];
