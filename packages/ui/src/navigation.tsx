import { useEffect, useState, type ReactNode } from 'react';

// Each app picks its page by URL path. No router library: pushState and popstate are enough.
// Links to another app are plain <a> links, since that is another React app.

export function navigate(path: string, { replace = false } = {}): void {
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
}

export function usePath(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener('popstate', update);
    return () => removeEventListener('popstate', update);
  }, []);
  return path;
}

/** A link to another page of the same app that changes the page without reloading it. */
export function PageLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab etc.
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

/** The link at the top of a page to the page above it. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <PageLink to={to} className="text-sm text-soft underline">
      ← {children}
    </PageLink>
  );
}
