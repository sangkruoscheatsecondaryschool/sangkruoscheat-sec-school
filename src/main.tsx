import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { preloadCloudConfig } from './lib/kvService';
import './index.css';

// Register Service Worker for PWA mobile installability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => console.log('PWA Service Worker active:', reg.scope))
      .catch((err) => console.warn('PWA registration:', err));
  });
}

// Load cloud configuration (calendar, drive, logo...) from Supabase before first render
preloadCloudConfig().finally(() => {
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
