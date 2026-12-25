/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "true" to ship /design-system in a production build (e.g. a staging review build). */
  readonly VITE_ENABLE_DESIGN_SYSTEM?: string;
  /** Map tiles for the office map, e.g. https://tiles.example.com/{z}/{x}/{y}.png; OpenStreetMap when unset. */
  readonly VITE_MAP_TILE_URL?: string;
  /** Set to "true" where the API may be asleep (a free host): the app wakes it, says so and waits (lib/wake-up.ts). */
  readonly VITE_API_SLEEPS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
