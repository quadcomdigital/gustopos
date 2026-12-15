import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppRouter } from './app/router';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// A deploy replaces hashed chunks. An already-open tab can still request a
// chunk from the previous build and get a hard 404. Reload once into the new
// index instead of leaving the user on a broken screen (or interpreting it as
// a logout). The timestamp guard prevents an infinite reload if a chunk is
// genuinely missing from the server.
const PRELOAD_RELOAD_KEY = 'gustopos:preload-reload';
window.addEventListener('vite:preloadError', () => {
  try {
    const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) ?? '0');
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage unavailable: still reload once.
  }
  window.location.reload();
});

// Register the PWA service worker in production builds only. In dev, the
// Vite dev server has no stable /sw.js, so registration would just fail.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal: app works without offline support; don't surface errors.
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AppRouter />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
