// Short messages on a page. `className` is for the space around them, e.g. mt-4.

type MessageProps = { text: string | null; className?: string };

/** What went wrong, if anything did. */
export function ErrorText({ text, className = '' }: MessageProps) {
  return text ? (
    <p role="alert" className={`text-sm text-red-700 ${className}`}>
      {text}
    </p>
  ) : null;
}

/** What just worked, if there is something to say. */
export function SuccessText({ text, className = '' }: MessageProps) {
  return text ? <p className={`text-sm text-green-700 ${className}`}>{text}</p> : null;
}

export function Loading({ text = 'Loading…', className = '' }: { text?: string; className?: string }) {
  return <p className={`text-sm text-soft ${className}`}>{text}</p>;
}
