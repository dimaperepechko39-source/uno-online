/** The UNO Online mark: a fan of four cards, the front one showing "1". */
export function BrandMark({ size = 32, tile = false }: { size?: number; tile?: boolean }) {
  const edge = tile ? '#1b2142' : 'var(--bg, #12162b)';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="brand-mark">
      {tile && <rect width="64" height="64" rx="14" fill="#1b2142" />}
      <g transform={tile ? 'translate(0 4.5)' : 'translate(-2 -1) scale(1.06)'} stroke={edge} strokeWidth="2.2" strokeLinejoin="round">
        <rect x="22" y="11" width="20" height="30" rx="4" fill="#1f62b5" transform="rotate(-30 32 54)" />
        <rect x="22" y="11" width="20" height="30" rx="4" fill="#3a9a3f" transform="rotate(-10 32 54)" />
        <rect x="22" y="11" width="20" height="30" rx="4" fill="#f2c418" transform="rotate(10 32 54)" />
        <g transform="rotate(30 32 54)">
          <rect x="22" y="11" width="20" height="30" rx="4" fill="#d7262e" />
          <text x="32" y="33.5" textAnchor="middle" fontFamily="'Arial Black', Arial, sans-serif" fontWeight="900" fontSize="19" fill="#fff" stroke="none">
            1
          </text>
        </g>
      </g>
    </svg>
  );
}

/** Mark + wordmark, used in the header and on the home page. */
export function BrandLogo({ big = false }: { big?: boolean }) {
  return (
    <span className={big ? 'brand-logo big' : 'brand-logo'}>
      <BrandMark size={big ? 84 : 36} />
      <span className="brand-word">
        <span className="brand-uno">UNO</span>
        <span className="brand-online">Online</span>
      </span>
    </span>
  );
}
