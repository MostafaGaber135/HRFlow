// The passwords written in this repository (the sample .env, CI and the tests). Anybody can read them, so none of them
// signs in on a deployed server, also when a development database was copied to it. People there use "Forgot password?".
export const PUBLISHED_PASSWORDS: ReadonlySet<string> = new Set([
  'HRFlow-Demo-2026!',
  'ci-only-seed-password-0003',
  'Integration-test-passw0rd',
  'The-other-passw0rd',
  'A-brand-new-passw0rd',
  'A-long-passw0rd',
  'Another-passw0rd',
  'password123',
]);
