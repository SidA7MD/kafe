export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--c-accent)" />
        <ellipse cx="16" cy="16" rx="7" ry="10" transform="rotate(28 16 16)" fill="var(--c-accent-ink)" />
        <path d="M12.5 8.5c4 4 -1 11 5 15" stroke="var(--c-accent)" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
      <span className="font-display text-xl font-semibold tracking-tight text-cream">
        Kafé<span className="text-caramel">.</span>
      </span>
    </span>
  );
}
