/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "true" to ship /design-system in a production build (e.g. a staging review build). */
  readonly VITE_ENABLE_DESIGN_SYSTEM?: string;
  /** Set to "true" to show the design's quick demo sign-in row (fills a sample email only). */
  readonly VITE_DEMO_SIGN_IN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
