type AppHeaderProps = {
  title: string;
};

// Shared top bar. Layout uses logical properties (start/end), so it works in English now and
// right-to-left once the UI is in Hebrew.
export function AppHeader({ title }: AppHeaderProps) {
  return (
    <header className="bg-ink px-4 py-3 text-panel">
      <h1 className="text-start text-lg font-semibold">{title}</h1>
    </header>
  );
}
