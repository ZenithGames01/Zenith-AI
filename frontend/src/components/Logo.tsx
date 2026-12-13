import { useId } from "react";

export function Logo({
  size = 32,
  className,
  label,
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  const accent = `zenith-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <defs>
        <linearGradient
          id={accent}
          x1="8"
          y1="33"
          x2="39"
          y2="14"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--logo-blue, #3b82f6)" />
          <stop offset="1" stopColor="var(--logo-violet, #8b5cf6)" />
        </linearGradient>
      </defs>
      <path
        d="M4 36.8 22.6 9.4a1.7 1.7 0 0 1 2.8 0L44 36.8a1 1 0 0 1-.8 1.6h-9.1L24 23.2 13.9 38.4H4.8a1 1 0 0 1-.8-1.6Z"
        fill={`url(#${accent})`}
      />
      <path d="m24 31 5 7.4H19L24 31Z" fill="currentColor" />
    </svg>
  );
}
