import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

if ('serviceWorker' in navigator && !/claudeusercontent|localhost:5173/.test(location.host)) {
  registerSW({ immediate: true });
}
