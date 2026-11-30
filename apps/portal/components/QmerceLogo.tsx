type MarkProps = {
  /** Icon size inside the brand square (viewBox is 24×24). */
  size?: number;
  className?: string;
};

const STROKE = 2.35;

/**
 * Q mark in company style: thick rounded white strokes on black (`brandMark`).
 * Outer ring + inner weave lines + tail — same visual language as the parent logo.
 */
export function QmerceMark({ size = 20, className }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      <path
        d="M12 6.15c-3.85 0-6.95 2.85-6.95 6.35s3.1 6.35 6.95 6.35c2.55 0 4.75-1.35 6-3.45"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.15 10.75c1.55 2.35 4.05 3.55 6.85 2.15"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
      />
      <path
        d="M14.35 8.35c-2.15 2.95-1.45 6.55 2.05 8.15"
        stroke="currentColor"
        strokeWidth={STROKE * 0.92}
        strokeLinecap="round"
        opacity={0.9}
      />
      <path
        d="M16.25 16.35 20.85 21"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
      />
    </svg>
  );
}
