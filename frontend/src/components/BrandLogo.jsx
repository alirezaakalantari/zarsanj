export function BrandLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect width="36" height="36" rx="10" fill="#9a6f1b" />
      <path
        d="M18 6.5L27.5 18L18 29.5L8.5 18L18 6.5Z"
        stroke="#fffdf7"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M18 11.5L22.5 18L18 24.5L13.5 18L18 11.5Z" fill="#f6efe0" />
    </svg>
  );
}
