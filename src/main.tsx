import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initGlitchTip } from './services/glitchtip.ts';
import { initUmami } from './services/umami.ts';
import './index.css';

initGlitchTip();
initUmami();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
