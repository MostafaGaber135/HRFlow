// Temporary root component for Phase 0; replaced by the router and app shell in Phase 2.
// It only proves that the shared package resolves inside the web build.
import { PERMISSION_KEYS } from '@hrflow/shared';

export function App() {
  return (
    <main>
      <h1>HRFlow</h1>
      <p data-testid="permission-count">{PERMISSION_KEYS.length}</p>
    </main>
  );
}
