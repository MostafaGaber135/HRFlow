// Web entry point: global styles, theme and locale providers (lang/dir/data-theme on <html>), then the router.
// The query client and auth session join these providers in Phase 2.
import './styles/globals.css';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LocaleProvider } from './app/providers/locale-provider';
import { ThemeProvider } from './app/providers/theme-provider';
import { router } from './app/router';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <ThemeProvider>
      <LocaleProvider>
        <RouterProvider router={router} />
      </LocaleProvider>
    </ThemeProvider>
  </StrictMode>,
);
