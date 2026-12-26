import { useEffect, useRef, type ReactNode } from 'react';
import { PageLink } from './navigation';
import { TITLE } from './styles';
import { commonTexts } from './texts';

type PageProps = {
  /** Null while it isn't known, such as the name of a space that is still loading. */
  title: string | null;
  /** The page above this one. */
  back?: { to: string; label: string };
  /** The page's main action, beside its title. */
  action?: ReactNode;
  /** For lists and tables that admins use on a PC. Other pages are narrow. */
  wide?: boolean;
  children: ReactNode;
};

/** The frame of every page: the way back, the title, and the content, with the same gap between its parts. */
export function Page({ title, back, action, wide = false, children }: PageProps) {
  return (
    <section className={`mx-auto flex flex-col gap-4 ${wide ? 'max-w-5xl' : 'max-w-xl'}`}>
      {(back || title !== null) && (
        <div>
          {back && (
            <PageLink to={back.to} className="inline-flex min-h-11 items-center gap-1 text-sm text-soft hover:underline">
              {/* Back is to the right in a right-to-left page. */}
              <span aria-hidden className="rtl:-scale-x-100">
                ←
              </span>
              {back.label}
            </PageLink>
          )}
          {title !== null && (
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
              <Title text={title} />
              {action}
            </div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

// The title of the first page shown. The browser has just loaded, so it needs no help.
let firstTitle: HTMLElement | null = null;

function Title({ text }: { text: string }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `${text} · ${commonTexts.community}`;
  }, [text]);

  // The later pages come without a reload, so a screen reader has to be told, and the keyboard starts from the top.
  useEffect(() => {
    firstTitle ??= heading.current;
    if (heading.current !== firstTitle) heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <h1 ref={heading} tabIndex={-1} className={`${TITLE} outline-none`}>
      {text}
    </h1>
  );
}
