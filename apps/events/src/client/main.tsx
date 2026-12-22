import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(<StrictMode>{await page(location.pathname)}</StrictMode>);

async function page(path: string): Promise<ReactNode> {
  // The Paybox spike page exists only under `npm run dev`; production builds leave it out.
  if (import.meta.env.DEV && path === '/events/dev/paybox') {
    const { PayboxSpike } = await import('./PayboxSpike');
    return <PayboxSpike />;
  }
  return <App />;
}
