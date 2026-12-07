import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './hooks/usePWAInstall';
import App from './App.tsx';
import { SkiSchoolProvider } from './context/SkiSchoolContext.tsx';
import './index.css';

// Register VitePWA Service Worker for full offline caching & background updates
registerSW({
  immediate: true,
});

createRoot(document.getElementById('root')!).render(
  <SkiSchoolProvider>
    <App />
  </SkiSchoolProvider>
);
