/** A round avatar: the picture when there is one, otherwise the first letter. */
export function Avatar({ src, name, size = 36 }: { src?: string | null; name: string; size?: number }) {
  const letter = [...name][0]?.toUpperCase() ?? '?';
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className="user-avatar" referrerPolicy="no-referrer" />;
  }
  return (
    <span className="user-avatar letter" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {letter}
    </span>
  );
}
