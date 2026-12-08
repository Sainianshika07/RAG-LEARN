export function BrandIcon({ size = 38 }: { size?: number }) {
  const iconSize = Math.round(size * 0.58);
  const radius = Math.max(8, Math.round(size * 0.26));

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        background: "linear-gradient(135deg, #7c3aed 0%, #06b6d4 100%)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        boxShadow: "0 0 18px rgba(124, 58, 237, 0.45)",
      }}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M14 23.5C14 21.8431 15.3431 20.5 17 20.5H27C29.7614 20.5 32 22.7386 32 25.5V46.5C32 44.8431 30.6569 43.5 29 43.5H17C15.3431 43.5 14 42.1569 14 40.5V23.5Z"
          stroke="#ffffff"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M50 23.5C50 21.8431 48.6569 20.5 47 20.5H37C34.2386 20.5 32 22.7386 32 25.5V46.5C32 44.8431 33.3431 43.5 35 43.5H47C48.6569 43.5 50 42.1569 50 40.5V23.5Z"
          stroke="#ffffff"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M32 9L34.1 13.9L39 16L34.1 18.1L32 23L29.9 18.1L25 16L29.9 13.9L32 9Z"
          fill="#ffffff"
        />
      </svg>
    </div>
  );
}
