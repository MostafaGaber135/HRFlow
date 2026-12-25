// Web entry point: global styles, theme and locale providers (lang/dir/data-theme on <html>), then the router.
// TanStack Query holds server data; the auth session lives in a Zustand store (features/auth).
import './lib/zod-without-eval';
import './styles/globals.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { handOverSplash } from './app/boot-splash';
import { LocaleProvider } from './app/providers/locale-provider';
import { queryClient } from './app/query-client';
import { ThemeProvider } from './app/providers/theme-provider';
import { router } from './app/router';
import { WakeScreen } from './app/wake-screen';
import { followOtherTabs } from './features/auth/session-tabs';
import { apiMaySleep } from './lib/wake-up';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

followOtherTabs();
handOverSplash(router);

createRoot(rootElement).render(
  <StrictMode>
    <ThemeProvider>
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
        {apiMaySleep() ? <WakeScreen /> : null}
      </LocaleProvider>
    </ThemeProvider>
  </StrictMode>,
);
