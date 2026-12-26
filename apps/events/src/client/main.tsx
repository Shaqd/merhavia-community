import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(<StrictMode>{await page(location.pathname)}</StrictMode>);

async function page(path: string): Promise<ReactNode> {
  // These pages exist only under `npm run dev`; production builds leave them out.
  if (import.meta.env.DEV && path === '/events/dev/paybox') {
    const { PayboxSpike } = await import('./dev/PayboxSpike');
    return <PayboxSpike />;
  }
  if (import.meta.env.DEV && path === '/events/dev/look') {
    const { LookPage } = await import('./dev/LookPage');
    return <LookPage />;
  }
  return <App />;
}
