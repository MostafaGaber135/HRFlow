// The small, fast set of playwright.responsive.config.ts, for CI: six sizes, in Chromium with a finger.
process.env.RESPONSIVE_SET = 'quick';
const { default: config } = await import('./playwright.responsive.config.js');
export default config;
