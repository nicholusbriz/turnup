export default function TrackColumnHeader({ className = "" }: { className?: string }) {
  return (
    <div
      role="group"
      aria-label="Track column labels"
      className={`grid grid-cols-[3rem_2rem_minmax(0,1fr)] items-center gap-x-0.5 border-b border-border/40 px-3 py-2 font-mono text-[10px] font-medium tracking-wide text-muted-foreground/70 ${className}`}
    >
      <span>BPM</span>
      <span>KEY</span>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span>TITLE</span>
        <span>ARTIST</span>
      </span>
    </div>
  );
}
