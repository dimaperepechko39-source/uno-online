import { useId } from 'react';
import type { Card, Color } from '@uno/engine';

export const COLOR_HEX: Record<Color, string> = {
  red: '#d7262e',
  yellow: '#f2c418',
  green: '#3a9a3f',
  blue: '#1f62b5',
};

const FONT = "'Arial Black', 'Segoe UI Black', 'Helvetica Neue', Arial, sans-serif";

/** Colour-blind marks: a shape for every colour. */
export function ColorMark({ color, x, y, size }: { color: Color; x: number; y: number; size: number }) {
  const r = size / 2;
  const common = { fill: '#fff', stroke: '#222', strokeWidth: 1.4 };
  switch (color) {
    case 'red':
      return <circle cx={x} cy={y} r={r} {...common} />;
    case 'blue':
      return <rect x={x - r} y={y - r} width={size} height={size} {...common} />;
    case 'green':
      return <polygon points={`${x - r},${y - r * 0.8} ${x + r},${y - r * 0.8} ${x},${y + r}`} {...common} />;
    case 'yellow':
      return (
        <path
          d={`M${x},${y - r} Q${x},${y} ${x + r},${y} Q${x},${y} ${x},${y + r} Q${x},${y} ${x - r},${y} Q${x},${y} ${x},${y - r}Z`}
          {...common}
        />
      );
  }
}

function SkipIcon({ cx, cy, r, stroke }: { cx: number; cy: number; r: number; stroke: number }) {
  const d = r * 0.7;
  return (
    <g fill="none" strokeLinecap="round">
      <circle cx={cx} cy={cy} r={r} stroke="#222" strokeWidth={stroke + 3} />
      <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} stroke="#222" strokeWidth={stroke + 3} />
      <circle cx={cx} cy={cy} r={r} stroke="#fff" strokeWidth={stroke} />
      <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} stroke="#fff" strokeWidth={stroke} />
    </g>
  );
}

function ReverseIcon({ cx, cy, s }: { cx: number; cy: number; s: number }) {
  // Two arrows pointing opposite ways, tilted like the card oval.
  const arrow = 'M-10,-4 L4,-4 L4,-10 L14,0 L4,10 L4,4 L-10,4 Z';
  return (
    <g transform={`translate(${cx},${cy}) rotate(-35) scale(${s})`} stroke="#222" strokeWidth={1.6} strokeLinejoin="round" fill="#fff">
      <path d={arrow} transform="translate(2,-9)" />
      <path d={arrow} transform="translate(-2,9) rotate(180)" />
    </g>
  );
}

function WildOval({ cx, cy, rx, ry }: { cx: number; cy: number; rx: number; ry: number }) {
  const id = `clip-${cx}-${cy}-${rx}`;
  return (
    <g transform={`rotate(30 ${cx} ${cy})`}>
      <clipPath id={id}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={cx - rx} y={cy - ry} width={rx} height={ry} fill={COLOR_HEX.red} />
        <rect x={cx} y={cy - ry} width={rx} height={ry} fill={COLOR_HEX.blue} />
        <rect x={cx - rx} y={cy} width={rx} height={ry} fill={COLOR_HEX.yellow} />
        <rect x={cx} y={cy} width={rx} height={ry} fill={COLOR_HEX.green} />
      </g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#fff" strokeWidth={4} />
    </g>
  );
}

function label(card: Card): string | null {
  switch (card.kind) {
    case 'number':
      return String(card.value);
    case 'draw2':
      return '+2';
    case 'wild4':
      return '+4';
    default:
      return null;
  }
}

function CornerSymbol({ card, x, y }: { card: Card; x: number; y: number }) {
  const text = label(card);
  if (text) {
    return (
      <text x={x} y={y + 7} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={text.length > 1 ? 17 : 21} fill="#fff" stroke="#222" strokeWidth={1.2} paintOrder="stroke">
        {text}
      </text>
    );
  }
  if (card.kind === 'skip') return <SkipIcon cx={x} cy={y} r={7} stroke={2.5} />;
  if (card.kind === 'reverse') return <ReverseIcon cx={x} cy={y} s={0.45} />;
  return <WildOval cx={x} cy={y} rx={6} ry={9} />;
}

function CenterSymbol({ card }: { card: Card }) {
  const text = label(card);
  if (card.kind === 'wild' || card.kind === 'wild4') {
    return (
      <>
        <WildOval cx={60} cy={90} rx={36} ry={58} />
        {text && (
          <text x={60} y={106} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={46} fill="#fff" stroke="#222" strokeWidth={4} paintOrder="stroke">
            {text}
          </text>
        )}
      </>
    );
  }
  if (text) {
    const big = text.length === 1;
    return (
      <text
        x={60}
        y={big ? 113 : 106}
        textAnchor="middle"
        fontFamily={FONT} fontWeight={900}
        fontSize={big ? 66 : 48}
        fill="#fff"
        stroke="#222"
        strokeWidth={4}
        paintOrder="stroke"
      >
        {text}
      </text>
    );
  }
  if (card.kind === 'skip') return <SkipIcon cx={60} cy={90} r={24} stroke={8} />;
  return <ReverseIcon cx={60} cy={90} s={1.7} />;
}

export interface UnoCardProps {
  card: Card;
  /** Width in px; height is 1.5x. */
  width?: number;
  className?: string;
  title?: string;
}

/** A card face drawn in SVG. */
export function UnoCard({ card, width = 90, className, title }: UnoCardProps) {
  const fill = card.color ? COLOR_HEX[card.color] : '#1b1b1b';
  return (
    <svg viewBox="0 0 120 180" width={width} height={width * 1.5} className={className} role="img" aria-label={title ?? card.id}>
      {title && <title>{title}</title>}
      <rect x={0} y={0} width={120} height={180} rx={12} fill="#fff" stroke="#d6d6d6" strokeWidth={1} />
      <rect x={7} y={10} width={106} height={160} rx={8} fill={fill} />
      {card.color === null || card.kind === 'wild' || card.kind === 'wild4' ? null : (
        <ellipse cx={60} cy={90} rx={40} ry={66} transform="rotate(30 60 90)" fill="none" stroke="#fff" strokeWidth={5} />
      )}
      <CenterSymbol card={card} />
      <CornerSymbol card={card} x={22} y={28} />
      <g transform="rotate(180 60 90)">
        <CornerSymbol card={card} x={22} y={28} />
      </g>
      {card.color && (
        <>
          <ColorMark color={card.color} x={60} y={5} size={9} />
          <ColorMark color={card.color} x={60} y={175} size={9} />
        </>
      )}
    </svg>
  );
}

/** The back of a card. */
export const CARD_BACKS = ['classic', 'fan', 'colors'] as const;
export type CardBackStyle = (typeof CARD_BACKS)[number];

export function isCardBack(v: unknown): v is CardBackStyle {
  return typeof v === 'string' && (CARD_BACKS as readonly string[]).includes(v);
}

export function CardBack({
  width = 90,
  className,
  variant = 'classic',
}: {
  width?: number;
  className?: string;
  variant?: CardBackStyle;
}) {
  return (
    <svg viewBox="0 0 120 180" width={width} height={width * 1.5} className={className} aria-hidden="true">
      <rect x={0} y={0} width={120} height={180} rx={12} fill="#fff" stroke="#d6d6d6" strokeWidth={1} />
      {variant === 'fan' ? <FanBack /> : variant === 'colors' ? <ColorsBack /> : <ClassicBack />}
    </svg>
  );
}

function ClassicBack() {
  return (
    <>
      <rect x={7} y={10} width={106} height={160} rx={8} fill="#1b1b1b" />
      <ellipse cx={60} cy={90} rx={40} ry={66} transform="rotate(30 60 90)" fill={COLOR_HEX.red} />
      <text
        x={60}
        y={102}
        textAnchor="middle"
        fontFamily={FONT}
        fontWeight={900}
        fontSize={34}
        fill={COLOR_HEX.yellow}
        stroke="#222"
        strokeWidth={3}
        paintOrder="stroke"
        transform="rotate(-20 60 90)"
      >
        UNO
      </text>
    </>
  );
}

/** Our own mark: a fan of four cards on navy. */
function FanBack() {
  const card = (color: string, angle: number, one = false) => (
    <g transform={`rotate(${angle} 60 128)`}>
      <rect x={45} y={52} width={30} height={46} rx={6} fill={color} stroke="#fff" strokeWidth={3} />
      {one && (
        <text x={60} y={84} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={26} fill="#fff">
          1
        </text>
      )}
    </g>
  );
  return (
    <>
      <rect x={7} y={10} width={106} height={160} rx={8} fill="#1b2142" />
      <rect x={13} y={16} width={94} height={148} rx={6} fill="none" stroke="#f2c418" strokeOpacity={0.5} strokeWidth={1.5} />
      {card(COLOR_HEX.blue, -30)}
      {card(COLOR_HEX.green, -10)}
      {card(COLOR_HEX.yellow, 10)}
      {card(COLOR_HEX.red, 30, true)}
    </>
  );
}

/** Four colour bands with a white ring. */
function ColorsBack() {
  const clip = `uno-back-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <>
      <clipPath id={clip}>
        <rect x={7} y={10} width={106} height={160} rx={8} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <g transform="rotate(-30 60 90)">
          <rect x={-70} y={-60} width={60} height={300} fill={COLOR_HEX.red} />
          <rect x={-10} y={-60} width={45} height={300} fill={COLOR_HEX.yellow} />
          <rect x={35} y={-60} width={50} height={300} fill={COLOR_HEX.green} />
          <rect x={85} y={-60} width={110} height={300} fill={COLOR_HEX.blue} />
        </g>
      </g>
      <circle cx={60} cy={90} r={30} fill="#1b2142" stroke="#fff" strokeWidth={5} />
      <text x={60} y={101} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={32} fill="#fff">
        1
      </text>
    </>
  );
}
