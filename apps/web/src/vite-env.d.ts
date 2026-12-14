/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "true" to ship /design-system in a production build (e.g. a staging review build). */
  readonly VITE_ENABLE_DESIGN_SYSTEM?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
