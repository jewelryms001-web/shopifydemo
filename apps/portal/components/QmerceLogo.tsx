type MarkProps = {
  /** Icon size inside the brand square (viewBox is 24×24). */
  size?: number;
  className?: string;
};

/** Bold “Q” mark — sits on `.brandMark` gradient in the header. */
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
      <circle cx="12" cy="11" r="6.25" stroke="currentColor" strokeWidth="2.35" />
      <path
        d="M16.35 15.65 L20.25 19.85"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
    </svg>
  );
}
