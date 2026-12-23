"use client";

// 2026 Recap as a meeting-room passport, shown on a black overlay over whatever
// screen the user was on (sidebar row, or the /recap link); people without a single
// meeting this year are not offered it at all. They open the cover and
// turns spreads (← → / ↑ ↓ / Space / wheel / the side arrows): holder's page,
// rubber stamps for each room visited, favourite destinations, a note about
// rooms that were held but not used (only if there were any), and the holder's
// booking style.
//
// The look follows the Figma file "VNG Meet" (frames 704:13681, 705:8503,
// 708:8526, 705:8958, 708:8603, 708:8746). The Figma book is 2000x1420; here it
// is laid out at 0.6x (1200x852) and scaled to fit any desktop window.
//
// Turning has to stay smooth with 60+ stamps on a page, so: every page stays
// mounted, and nothing inside a page uses a live filter or blend mode (paper
// and leather textures are baked into plain images).

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "framer-motion";
import { ChevronLeft, ChevronRight, Xmark } from "@gravity-ui/icons";
import { DEFAULT_ROOM_THUMBNAIL } from "@/components/RoomThumb";
import type { RatingState, Recap } from "@/lib/api";
import type { TranslationKey } from "@/lib/i18n";
import { useLanguage, useT } from "@/app/providers";

// --------------------------------------------------------------------------- //
// Look
// --------------------------------------------------------------------------- //
const BOOK_W = 1200;
const BOOK_H = 852;
const PAGE_W = BOOK_W / 2;

const INK = "#6f6350";
const RED = "#b3261e";
const GOLD_TEXT = "linear-gradient(150deg, #feeaab 27%, #ffe285 73%)";
// Darkest at the spine, lightest at the outer edge.
const paperBg = (side: "left" | "right") =>
  `linear-gradient(to ${side === "left" ? "left" : "right"}, #f2e0b7 0%, #f4ecd9 20.2%, #fdfaf1 100%)`;
const pageRadius = (side: "left" | "right") => (side === "left" ? "24px 12px 12px 24px" : "12px 24px 24px 12px");
// Stamp pads: [main ink, second ink for the date].
const INKS: [string, string][] = [
  ["#1a9cc2", "#d81b78"],
  ["#d81b78", "#d81b78"],
  ["#3a2b8c", "#3a2b8c"],
  ["#4f8a24", "#4f8a24"],
  ["#d94a1f", "#33302b"],
  ["#5b6fb5", "#5b6fb5"],
  ["#6f8488", "#d81b78"],
  ["#2f8f5b", "#2f8f5b"],
  ["#b3261e", "#b3261e"],
  ["#2b7d9c", "#d94a1f"],
  ["#7a3a9c", "#b3261e"],
  ["#75971a", "#3a2b8c"],
];
const PAPER = "#f8f2e3"; // knocked-out lettering on solid ink
const STAMP_FONT = "Oswald, 'Arial Narrow', sans-serif";
const STAMP_MONO = "'Share Tech Mono', ui-monospace, monospace";

const SERIF = '"Times New Roman", Tinos, Times, serif';
const SLAB = 'Aleo, Georgia, serif';
const DISPLAY = '"DM Serif Display", "Times New Roman", serif';

const HAND = '"Patrick Hand", "Comic Sans MS", cursive';
const PAPER_SHADOW = "2.4px 2.4px 7.2px rgba(131, 104, 17, 0.4)";

const SEEN_KEY = "vng-recap-2026-seen";

export function markRecapSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* private mode */
  }
}

export function recapSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

// --------------------------------------------------------------------------- //
// Small helpers
// --------------------------------------------------------------------------- //
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic pseudo-random in [0, 1) for a string + salt. */
function rand(text: string, salt: number): number {
  return (hash(`${text}#${salt}`) % 10000) / 10000;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * Where a page is being rendered. A spread component describes both of its
 * pages, but each half lives on a different sheet of paper, so `Page` only
 * renders the half asked for. `phase` drives the page's own entrance (stamps,
 * count-ups): it waits as "idle", runs on "play" the first time the spread is
 * opened, and is simply "done" whenever the reader comes back.
 */
type Phase = "idle" | "play" | "done";
type Leaf = { side: "left" | "right"; phase: Phase };
const LeafContext = createContext<Leaf>({ side: "right", phase: "done" });
/** Entrances start once the leaf has mostly landed. */
const ENTER_DELAY = 0.54;

function CountUp({ value, decimals = 0, delay = 0 }: { value: number; decimals?: number; delay?: number }) {
  const { phase } = useContext(LeafContext);
  const [counted, setCounted] = useState(0);
  const { language } = useLanguage();
  useEffect(() => {
    if (phase !== "play") return;
    let raf = 0;
    const start = performance.now() + (ENTER_DELAY + delay) * 1000;
    const duration = 1100;
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / duration));
      setCounted(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, delay, phase]);
  const shown = phase === "done" ? value : counted;
  return (
    <span className="tabular-nums">
      {new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: decimals }).format(shown)}
    </span>
  );
}

function useFormatters() {
  const { language } = useLanguage();
  const locale = language === "vi" ? "vi-VN" : "en-US";
  return useMemo(() => {
    const parse = (iso: string) => {
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const pad = (n: number) => String(n).padStart(2, "0");
    const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    return {
      dayMonth: (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(parse(iso)),
      /** 06/01/2026, in both languages, like the design's data page. */
      passportDate: (iso: string) => {
        const d = parse(iso);
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
      },
      stampDate: (iso: string) => {
        const d = parse(iso);
        return `${pad(d.getDate())} ${MON[d.getMonth()]} 26`;
      },
      number: (n: number, decimals = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: decimals }).format(n),
    };
  }, [locale]);
}
type Fmt = ReturnType<typeof useFormatters>;
type T = ReturnType<typeof useT>;

/** Stable 8-digit hex number derived from the account name (decorative). */
/** The "<<<" line at the foot of the data page; long enough to be clipped. */
function mrz(name: string) {
  return `P<VNG<${name.toUpperCase().replace(/[^A-Z0-9]+/g, "<")}<RECAP2026`.padEnd(160, "<");
}

/** Font size that keeps a one-line slab-bold label within `width`. */
function fitText(text: string, max: number, width: number) {
  return Math.min(max, width / (Math.max(1, text.length) * 0.7));
}

// --------------------------------------------------------------------------- //
// Things landing on a page. No fill-forwards: once down, nothing needs a layer of
// its own.
// --------------------------------------------------------------------------- //
const ENTER_CSS = `@keyframes rc-stamp {
  0% { opacity: 0; transform: scale(1.8); }
  65% { opacity: 1; transform: scale(0.95); }
  100% { opacity: 0.92; transform: none; }
}
@keyframes rc-toss {
  0% { opacity: 0; transform: translate(50px, -120px) rotate(16deg) scale(1.25); }
  35% { opacity: 1; }
  70% { transform: translate(-3px, 4px) rotate(-2.5deg) scale(0.985); }
  100% { opacity: 1; transform: none; }
}
@keyframes rc-stick {
  0% { opacity: 0; transform: translate(30px, -80px) rotate(10deg) scale(1.15); }
  40% { opacity: 1; }
  70% { transform: rotate(-2deg) scale(0.98); }
  100% { opacity: 1; transform: none; }
}
@keyframes rc-tape {
  0% { clip-path: inset(0 100% 0 0); }
  100% { clip-path: inset(0); }
}
@keyframes rc-rise {
  0% { opacity: 0; transform: translateY(12px); }
  100% { opacity: 1; transform: none; }
}
@keyframes rc-develop {
  0% { opacity: 0; filter: blur(30px) saturate(0.15) brightness(1.25); transform: scale(1.2); }
  22% { opacity: 1; filter: blur(26px) saturate(0.25) brightness(1.2); }
  100% { opacity: 1; filter: blur(0) saturate(1) brightness(1); transform: none; }
}
@keyframes rc-land {
  0% { opacity: 0; transform: scale(1.6); }
  65% { opacity: 1; transform: scale(0.96); }
  100% { opacity: 1; transform: none; }
}
@keyframes rc-write {
  0% { opacity: 0; }
  100% { opacity: 1; }
}`;

// --------------------------------------------------------------------------- //
// Paper page: header, a flexible (relative) body and the page number.
// --------------------------------------------------------------------------- //
function Page({
  side,
  number,
  footer,
  children,
}: {
  side: "left" | "right";
  number: number;
  /** Replaces the page number (the data page prints its "<<<" line there). */
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const leaf = useContext(LeafContext);
  if (leaf.side !== side) return null;
  const [a, b] = side === "left" ? ["PASSPORT", "VNG MEET"] : ["RECAP", "2026"];
  return (
    <div
      className="absolute inset-0 flex flex-col gap-9 overflow-hidden p-12 leading-[normal]"
      style={{
        background: paperBg(side),
        borderRadius: pageRadius(side),
        color: INK,
        fontFamily: SERIF,
      }}
    >
      <div className="flex shrink-0 items-center justify-between text-[19.2px] opacity-80">
        <span>{a}</span>
        <span>{b}</span>
      </div>
      <div className="relative min-h-0 flex-1">{children}</div>
      <div className="shrink-0 text-center text-[19.2px] opacity-80">{footer ?? `- ${number} -`}</div>
      {/* One wave print spans the spread; each page shows (and clips) its half */}
      <img
        src="/recap/paper-ink.webp"
        alt=""
        className="pointer-events-none absolute max-w-none object-cover"
        style={{ left: side === "left" ? -39 : -39 - PAGE_W, top: 0.6, width: 1278, height: 851.4 }}
      />
      {/* Fold line */}
      <div
        className="pointer-events-none absolute w-[0.6px] bg-[#efd69e]"
        style={{ [side === "left" ? "right" : "left"]: 0, top: 12, height: 828.6 }}
      />
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="text-balance text-[36px] first-letter:uppercase">{children}</h2>;
}

function Field({
  label,
  value,
  size = 19.2,
  labelSize = 19.2,
}: {
  label: string;
  value: ReactNode;
  size?: number;
  labelSize?: number;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[7.2px]">
      <p className="whitespace-nowrap" style={{ fontSize: labelSize }}>
        {label}
      </p>
      <p className="truncate font-bold" style={{ fontFamily: SLAB, fontSize: size }}>
        {value}
      </p>
    </div>
  );
}

// --------------------------------------------------------------------------- //
// Rubber stamps
// --------------------------------------------------------------------------- //
const PLANE =
  "M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z";
const ANCHOR =
  "M17 15l1.55 1.55c-.96 1.69-3.33 3.04-5.55 3.37V11h3V9h-3V7.82C14.16 7.4 15 6.3 15 5c0-1.65-1.35-3-3-3S9 3.35 9 5c0 1.3.84 2.4 2 2.82V9H8v2h3v8.92c-2.22-.33-4.59-1.68-5.55-3.37L7 15l-4-3v3c0 3.88 4.92 7 9 7s9-3.12 9-7v-3l-4 3z";
const STAR = "M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z";

type StampShape =
  | "oval" | "ticket" | "circle" | "triangle" | "barrel" | "dashed"
  | "block" | "diamond" | "bent" | "hexagon" | "perforated" | "portrait";

/** viewBox size, and drawn width relative to the page's stamp size. */
const STAMP_BOX: Record<StampShape, { w: number; h: number; k: number }> = {
  oval: { w: 260, h: 152, k: 1.26 },
  ticket: { w: 250, h: 150, k: 1.2 },
  circle: { w: 200, h: 200, k: 1 },
  triangle: { w: 230, h: 206, k: 1.18 },
  barrel: { w: 250, h: 150, k: 1.2 },
  dashed: { w: 200, h: 200, k: 1 },
  block: { w: 260, h: 116, k: 1.24 },
  diamond: { w: 230, h: 230, k: 1.2 },
  bent: { w: 250, h: 150, k: 1.2 },
  hexagon: { w: 204, h: 220, k: 1.02 },
  perforated: { w: 250, h: 136, k: 1.2 },
  portrait: { w: 170, h: 186, k: 0.9 },
};
const STAMP_ORDER = Object.keys(STAMP_BOX) as StampShape[];
const WIDE_SHAPES: StampShape[] = ["oval", "ticket", "barrel", "bent", "perforated"];

/** Neighbours never share a shape or an ink; long names only get wide stamps. */
function stampStyle(i: number, name: string): { shape: StampShape; ink: string; accent: string } {
  const lap = Math.floor(i / STAMP_ORDER.length);
  let shape = STAMP_ORDER[(i + lap * 5) % STAMP_ORDER.length];
  if (name.length > 9 && !WIDE_SHAPES.includes(shape)) shape = WIDE_SHAPES[i % WIDE_SHAPES.length];
  const [ink, accent] = INKS[(i * 7 + lap * 3) % INKS.length];
  return { shape, ink, accent };
}

function Stamp({
  shape,
  name,
  flag,
  date,
  count,
  word,
  ink,
  accent,
  width,
  layer,
}: {
  shape: StampShape;
  name: string;
  flag: string;
  date: string;
  count: string;
  word: string;
  ink: string;
  accent: string;
  width: number;
  /** Ink and flag are drawn on separate layers: only the ink is worn. */
  layer: "ink" | "flag";
}) {
  const { w, h } = STAMP_BOX[shape];
  const c = w / 2;
  const title = name.toUpperCase();

  const icon = (d: string, x: number, y: number, size: number, rotate = 0, fill = ink) => (
    <path d={d} fill={fill} transform={`translate(${x} ${y}) rotate(${rotate}) scale(${size / 24}) translate(-12 -12)`} />
  );
  const text = (value: string, x: number, y: number, size: number, fill = ink, spacing = 0.5) => (
    <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight="500" letterSpacing={spacing} fill={fill} fontFamily={STAMP_FONT}>
      {value}
    </text>
  );
  const city = (x: number, y: number, max: number, room: number, fill = ink) => (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontSize={Math.min(max, room / (title.length * 0.59))}
      fontWeight="600"
      letterSpacing="0.5"
      fill={fill}
      fontFamily={STAMP_FONT}
    >
      {title}
    </text>
  );
  const mono = (value: string, x: number, y: number, size: number, fill = accent) => (
    <text x={x} y={y} textAnchor="middle" fontSize={size} fill={fill} fontFamily={STAMP_MONO}>
      {value}
    </text>
  );
  const line = (x1: number, y: number, x2: number, width = 1.8, dash?: string) => (
    <line x1={x1} y1={y} x2={x2} y2={y} stroke={ink} strokeWidth={width} strokeDasharray={dash} />
  );
  const bars = (x1: number, x2: number, y: number, n = 3) =>
    Array.from({ length: n }, (_, i) => <g key={`${x1}-${i}`}>{line(x1, y + i * 5, x2, 1.6)}</g>);
  const outer = { fill: "none", stroke: ink, strokeWidth: 5, strokeLinejoin: "round" as const };
  const inner = { fill: "none", stroke: ink, strokeWidth: 1.6, strokeLinejoin: "round" as const };

  // Each design returns its ink; the flag is printed on top, clean, at `at`.
  let art: ReactNode;
  let at: [x: number, y: number, size: number];
  switch (shape) {
    case "oval":
      at = [c, 41, 22];
      art = (
        <>
          <ellipse cx={c} cy={76} rx={126} ry={72} {...outer} />
          <ellipse cx={c} cy={76} rx={117} ry={63} {...inner} />
          {icon(STAR, c - 28, 34, 11)}
          {icon(STAR, c + 28, 34, 11)}
          {line(34, 49, 226)}
          {city(c, 85, 38, 184)}
          {line(26, 93, 234)}
          {mono(date, c, 111, 19)}
          {text(`${word} ${count}`, c, 128, 12)}
          {bars(42, 74, 100)}
          {bars(186, 218, 100)}
        </>
      );
      break;
    case "ticket":
      at = [40, 74, 26];
      art = (
        <>
          <rect x={4} y={4} width={242} height={142} rx={12} {...outer} />
          <rect x={12} y={12} width={226} height={126} rx={6} {...inner} strokeDasharray="4 4" />
          {icon(PLANE, c, 31, 28, 90)}
          {mono(count, 38, 36, 15, ink)}
          {mono("2026", 211, 36, 15, ink)}
          {city(c + 14, 79, 36, 158)}
          <rect x={64} y={87} width={150} height={20} fill={ink} />
          {text(word, c + 14, 102.5, 14, PAPER, 2)}
          {mono(date, c + 14, 128, 19)}
          {bars(22, 58, 92, 4)}
        </>
      );
      break;
    case "circle":
      at = [c, 154, 24];
      art = (
        <>
          <circle cx={c} cy={100} r={95} {...outer} />
          <circle cx={c} cy={100} r={87} {...inner} />
          {icon(PLANE, c, 40, 42)}
          {city(c, 95, 36, 146)}
          {icon(STAR, 26, 78, 11)}
          {icon(STAR, 174, 78, 11)}
          {line(18, 103, 182)}
          {mono(date, c, 121, 21)}
          {line(20, 128, 180)}
          {text(`${word} ${count}`, c, 176, 13)}
        </>
      );
      break;
    case "triangle":
      at = [c, 88, 22];
      art = (
        <>
          <path d="M102 14 Q115 -4 128 14 L222 182 Q230 200 210 201 L20 201 Q0 200 8 182 Z" {...outer} />
          <path d="M106 23 Q115 9 124 23 L212 181 Q217 192 204 193 L26 193 Q13 192 18 181 Z" {...inner} />
          {icon(PLANE, c, 48, 34)}
          {text(`${word} ${count}`, c, 107, 14)}
          {city(c, 143, 34, 118)}
          {line(42, 151, 188)}
          {mono(date, c, 170, 21)}
          {line(28, 177, 202, 1.6, "4 4")}
        </>
      );
      break;
    case "barrel":
      at = [c, 36, 22];
      art = (
        <>
          <path d="M16 20 Q125 -12 234 20 Q244 23 245 33 L246 117 Q246 127 234 130 Q125 162 16 130 Q4 127 4 117 L5 33 Q6 23 16 20 Z" {...outer} />
          <path d="M20 27 Q125 -4 230 27 Q237 29 237 36 L238 114 Q238 121 230 123 Q125 154 20 123 Q12 121 12 114 L13 36 Q13 29 20 27 Z" {...inner} />
          {text(word, 56, 45, 13)}
          {text(count, 194, 45, 14)}
          {city(c, 88, 42, 160)}
          {icon(PLANE, 28, 74, 24, 90)}
          {icon(PLANE, 222, 74, 24, -90)}
          <rect x={62} y={100} width={126} height={26} rx={5} {...inner} strokeWidth={2.2} />
          {mono(date, c, 120, 21)}
          {bars(22, 54, 106)}
          {bars(196, 228, 106)}
        </>
      );
      break;
    case "dashed":
      at = [c, 34, 26];
      art = (
        <>
          <circle cx={c} cy={100} r={95} {...outer} strokeWidth={3.6} strokeDasharray="8 6" />
          {text(word, c, 61, 15)}
          {city(c, 101, 38, 156)}
          {mono(date, c, 125, 23)}
          {line(20, 132, 180)}
          {[142, 151, 160].map((y, i) => (
            <path key={y} d={`M${36 + i * 9} ${y} q8 -7 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 ${i < 2 ? "t16 0" : ""}`} {...inner} strokeWidth={2} />
          ))}
          {mono(count, c, 182, 15, ink)}
        </>
      );
      break;
    case "block":
      at = [98, 35, 22];
      art = (
        <>
          <rect x={3} y={3} width={254} height={110} rx={2} {...outer} strokeWidth={4} />
          <rect x={3} y={3} width={72} height={110} fill={ink} />
          {text(count, 39, 34, 24, PAPER)}
          <circle cx={39} cy={74} r={22} fill="none" stroke={PAPER} strokeWidth={3} />
          {icon(PLANE, 39, 73, 50, 0, PAPER)}
          {text(word, 176, 33, 16, ink, 3)}
          {city(166, 73, 38, 164)}
          {line(84, 82, 248)}
          {mono(date, 166, 102, 21)}
        </>
      );
      break;
    case "diamond":
      at = [c, 77, 24];
      art = (
        <>
          <path d="M106 8 Q115 0 124 8 L222 106 Q230 115 222 124 L124 222 Q115 230 106 222 L8 124 Q0 115 8 106 Z" {...outer} strokeWidth={4.4} />
          <path d="M108 19 Q115 13 122 19 L211 108 Q217 115 211 122 L122 211 Q115 217 108 211 L19 122 Q13 115 19 108 Z" {...inner} strokeDasharray="5 4" />
          {icon(PLANE, c, 43, 34)}
          {line(56, 86, 174)}
          {city(c, 123, 38, 146)}
          {line(40, 132, 190)}
          {mono(date, c, 152, 22)}
          {line(62, 160, 168)}
          {text(word, c, 178, 14)}
          {text(count, c, 197, 14)}
        </>
      );
      break;
    case "bent":
      at = [c, 34, 22];
      art = (
        <>
          <path d="M16 22 L125 5 L234 5 Q245 5 245 16 L245 118 Q245 127 235 129 L125 145 L16 145 Q5 145 5 134 L5 32 Q5 24 16 22 Z" {...outer} />
          {icon(PLANE, 88, 27, 24, 80)}
          {icon(PLANE, 162, 26, 24, 80)}
          {text(count, 210, 34, 17)}
          {mono("2026", 38, 42, 15, ink)}
          <rect x={58} y={46} width={134} height={28} rx={5} {...inner} strokeWidth={2.2} />
          {mono(date, c, 67, 23)}
          {bars(8, 54, 52, 4)}
          {bars(196, 242, 52, 4)}
          {city(c, 113, 40, 200)}
          {text(word, c, 134, 14, ink, 3)}
        </>
      );
      break;
    case "hexagon":
      at = [c, 72, 24];
      art = (
        <>
          <path d="M94 8 Q102 3 110 8 L193 54 Q200 58 200 66 L200 154 Q200 162 193 166 L110 212 Q102 217 94 212 L11 166 Q4 162 4 154 L4 66 Q4 58 11 54 Z" {...outer} />
          <path d="M97 17 Q102 14 107 17 L187 61 Q192 64 192 69 L192 151 Q192 156 187 159 L107 203 Q102 206 97 203 L17 159 Q12 156 12 151 L12 69 Q12 64 17 61 Z" {...inner} />
          {icon(ANCHOR, c, 37, 34)}
          {icon(STAR, 62, 58, 12)}
          {icon(STAR, 142, 58, 12)}
          {line(14, 80, 190)}
          {city(c, 117, 40, 160)}
          {line(14, 125, 190)}
          {mono(date, c, 147, 23)}
          {text(word, c, 170, 15)}
          {text(count, c, 191, 14)}
        </>
      );
      break;
    case "perforated":
      at = [36, 77, 24];
      art = (
        <>
          <rect x={4} y={4} width={242} height={128} rx={8} {...outer} strokeWidth={3.4} strokeDasharray="3 5" strokeLinecap="round" />
          {city(c, 45, 36, 180)}
          <rect x={60} y={54} width={130} height={30} {...inner} strokeWidth={2.4} />
          {mono(date, c, 76, 23)}
          {icon(PLANE, 214, 69, 36)}
          {icon(STAR, 78, 107, 14)}
          {text(word, c, 113, 18, ink, 1.5)}
          {icon(STAR, 172, 107, 14)}
          {mono(count, 34, 113, 16, ink)}
          {mono("2026", 214, 113, 16, ink)}
        </>
      );
      break;
    case "portrait":
      at = [c, 33, 26];
      art = (
        <>
          <rect x={4} y={4} width={162} height={178} rx={10} {...outer} strokeWidth={4.4} />
          {mono(count, 32, 30, 15, accent)}
          {icon(PLANE, 138, 25, 24, 45)}
          {line(5, 42, 165, 2)}
          {city(c, 93, 52, 142)}
          {line(5, 106, 165, 2)}
          {mono(date, c, 130, 24)}
          {line(5, 139, 165, 2)}
          {text(word, c, 168, 21, ink, 1.5)}
        </>
      );
      break;
  }

  return (
    <svg width={width} height={(width * h) / w} viewBox={`0 0 ${w} ${h}`} className="block overflow-visible" aria-hidden>
      {layer === "ink" ? (
        art
      ) : (
        <text x={at[0]} y={at[1]} textAnchor="middle" fontSize={at[2]} fill={ink}>
          {flag}
        </text>
      )}
    </svg>
  );
}

function StampIn({ delay, children, style }: { delay: number; children: ReactNode; style: CSSProperties }) {
  const { phase } = useContext(LeafContext);
  return (
    <div className="absolute" style={style}>
      <div
        style={{
          opacity: 0.92,
          animation: phase === "play" ? `rc-stamp 0.34s ease-out ${ENTER_DELAY + delay}s backwards` : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Style for something that arrives on the page the first time it is opened. */
function useEnter() {
  const { phase } = useContext(LeafContext);
  return (move: "toss" | "stick" | "tape" | "rise" | "write" | "develop" | "land", delay: number): CSSProperties => {
    if (phase !== "play") return {};
    const timing = {
      toss: "0.6s cubic-bezier(0.25, 0.7, 0.3, 1)",
      stick: "0.5s cubic-bezier(0.25, 0.7, 0.3, 1)",
      tape: "0.28s ease-out",
      rise: "0.4s ease-out",
      write: "0.12s linear",
      develop: "2s cubic-bezier(0.5, 0, 0.3, 1)",
      land: "0.36s ease-out",
    }[move];
    return { animation: `rc-${move} ${timing} ${ENTER_DELAY + delay}s backwards` };
  };
}

// --------------------------------------------------------------------------- //
// Spreads
// --------------------------------------------------------------------------- //
type SpreadProps = {
  data: Recap;
  name: string;
  t: T;
  f: Fmt;
  /** Number of the left page; the right one follows. */
  number: number;
  rating: RecapRating | null;
};

/** The experience rating on the last page. Keep the object stable between renders. */
export type RecapRating = RatingState & { save: (score: number) => Promise<RatingState> };

const personaImage = (data: Recap) => `/recap/cats/${data.persona}.webp`;

const GOLD: CSSProperties = {
  fontFamily: DISPLAY,
  backgroundImage: GOLD_TEXT,
  backgroundClip: "text",
  WebkitBackgroundClip: "text",
  color: "transparent",
};

/** Plain leather with the name at the foot, like the back of a real passport. */
function BackCover() {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: pageRadius("left") }}>
      {/* Same board seen from behind, so its light falls the other way. */}
      <div className="absolute inset-0 -scale-x-100 bg-cover" style={{ backgroundImage: "url(/recap/cover.webp)" }} />
      <div className="absolute inset-x-0 flex justify-center leading-[normal]" style={{ top: 750 }}>
        <span className="whitespace-nowrap text-[28px] tracking-[0.1em]" style={GOLD}>
          VNG MEET
        </span>
      </div>
    </div>
  );
}

function Cover() {
  return (
    <div
      className="absolute inset-0 overflow-hidden bg-cover"
      style={{ borderRadius: pageRadius("right"), backgroundImage: "url(/recap/cover.webp)" }}
    >
        <div className="absolute inset-x-0 flex justify-center leading-[normal]" style={{ top: 65.4 }}>
          <span className="whitespace-nowrap text-[48px]" style={GOLD}>
            VNG MEET PASSPORT
          </span>
        </div>
        <div className="absolute inset-x-0 flex justify-center leading-[normal]" style={{ top: 131.4 }}>
          <span className="whitespace-nowrap text-[36px] tracking-[0.1em]" style={GOLD}>
            2026 RECAP
          </span>
        </div>
        <img
          src="/recap/world.webp"
          alt=""
          className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
          style={{ width: 455, height: 300 }}
        />
        <img src="/recap/chip.svg" alt="" className="absolute max-w-none" style={{ left: 264, top: 744.6, width: 72, height: 48 }} />
    </div>
  );
}

function IdentitySpread({ data, name, t, f, number }: SpreadProps) {
  const stats = [
    { value: data.hours, decimals: 1, label: t("recap.intro.hours") },
    { value: data.weekStreak, decimals: 0, label: t(data.weekStreak === 1 ? "recap.intro.week" : "recap.intro.weeks") },
  ];
  return (
    <>
      <Page
        side="left"
        number={number}
        footer={
          <p className="overflow-hidden break-all text-left" style={{ height: "2.3em", lineHeight: 1.15 }}>
            {mrz(name)}
          </p>
        }
      >
        <div className="flex gap-9">
          <img
            src="/default-avatar.jpg"
            alt=""
            className="h-[240px] w-[180px] shrink-0 rounded-[7.2px] object-cover"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-9">
            <div className="flex">
              <Field label={t("recap.id.type")} value="P" />
              <Field label={t("recap.id.code")} value="VNG" />
            </div>
            <Field label={t("recap.id.number")} value={data.passportNo} />
            <Field label={t("recap.id.name")} value={name.toUpperCase()} />
          </div>
        </div>
        <div className="mt-9 flex">
          <Field label={t("recap.id.issued")} value={data.firstBooking ? f.passportDate(data.firstBooking) : "—"} />
          <Field label={t("recap.id.place")} value={t("recap.id.placeValue")} />
        </div>
        <div className="mt-9 flex">
          <Field label={t("recap.id.expiry")} value={f.passportDate("2026-12-31")} />
        </div>
      </Page>
      <Page side="right" number={number + 1}>
        <Heading>{t("recap.id.bookedTitle")}</Heading>
        <div className="mt-[7.2px] flex items-baseline gap-6 whitespace-nowrap">
          <span className="text-[120px] font-bold" style={{ fontFamily: SLAB, color: RED }}>
            <CountUp value={data.bookings} delay={0.3} />
          </span>
          <span className="text-[72px]">{t(data.bookings === 1 ? "recap.intro.time" : "recap.intro.times")}</span>
        </div>
        <div className="mt-9 flex flex-col gap-6">
          <p className="text-[24px]">{t("recap.intro.including")}</p>
          {stats.map((row) => (
            <div key={row.label} className="flex items-baseline gap-6 whitespace-nowrap">
              <span className="text-[48px] font-bold" style={{ fontFamily: SLAB }}>
                <CountUp value={row.value} decimals={row.decimals} delay={0.5} />
              </span>
              <span className="text-[36px]">{row.label}</span>
            </div>
          ))}
        </div>
      </Page>
    </>
  );
}

/** White-bordered print of a room, tossed onto the page; falls back to the app's default picture. */
function RoomPhoto({ src, className, delay }: { src: string | null; className: string; delay: number }) {
  const enter = useEnter();
  const [failed, setFailed] = useState(false);
  return (
    <img
      src={src && !failed ? src : DEFAULT_ROOM_THUMBNAIL}
      alt=""
      onError={() => setFailed(true)}
      className={`rounded-[2.4px] border-[7.2px] border-white bg-white object-cover ${className}`}
      style={{ boxShadow: PAPER_SHADOW, ...enter("toss", delay) }}
    />
  );
}

function VisaSpread({ data, t, f, number }: SpreadProps) {
  const enter = useEnter();
  const [top, ...rest] = data.topRooms;
  if (!top) return null;
  const topName = top.name.toUpperCase();
  const tilts = [2, -2, 4];
  return (
    <>
      <Page side="left" number={number}>
        <div className="flex h-full flex-col gap-9">
          <Heading>{t("recap.visa.favorite")}</Heading>
          <div className="relative min-h-0 flex-1 -rotate-3">
            <RoomPhoto src={top.thumbnail} className="absolute inset-0 h-full w-full" delay={0} />
          </div>
          <p
            className="whitespace-nowrap font-bold"
            style={{ fontFamily: SLAB, color: RED, fontSize: fitText(topName, 72, 504), ...enter("rise", 0.4) }}
          >
            {topName}
          </p>
          <div className="flex" style={enter("rise", 0.55)}>
            <Field label={t("recap.visa.entries")} value={t("recap.room.times", { count: top.count })} size={36} labelSize={24} />
            <Field label={t("recap.visa.stay")} value={t("recap.visa.hours", { hours: f.number(top.hours, 1) })} size={36} labelSize={24} />
          </div>
        </div>
      </Page>
      <Page side="right" number={number + 1}>
        {rest.length > 0 && (
          <div className="flex flex-col gap-9">
            <Heading>{t("recap.room.runnersUp")}</Heading>
            {rest.map((room, i) => (
              <div key={room.name} className="flex items-center gap-6">
                <div className="shrink-0" style={{ rotate: `${tilts[i % tilts.length]}deg` }}>
                  <RoomPhoto src={room.thumbnail} className="size-[120px]" delay={0.45 + i * 0.25} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-[14.4px]" style={enter("rise", 0.75 + i * 0.25)}>
                  <p
                    className="whitespace-nowrap font-bold"
                    style={{ fontFamily: SLAB, color: RED, fontSize: fitText(room.name, 36, 360) }}
                  >
                    {room.name.toUpperCase()}
                  </p>
                  <div className="flex">
                    <Field label={t("recap.visa.entries")} value={f.number(room.count)} size={24} />
                    <Field label={t("recap.visa.stay")} value={t("recap.visa.hours", { hours: f.number(room.hours, 1) })} size={24} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Page>
    </>
  );
}

function StampsSpread({ data, t, f, number }: SpreadProps) {
  const { side } = useContext(LeafContext);
  const visited = data.passport.stamps.filter((s) => s.visited);
  const { countries } = data.passport;

  // Grid density grows with the number of stamps; each slot gets a jitter and
  // tilt from the room name so the page looks hand-stamped but stays stable.
  const layouts = [
    { cols: 3, leftRows: 2, rightRows: 3, size: 126 },
    { cols: 3, leftRows: 3, rightRows: 4, size: 126 },
    { cols: 4, leftRows: 4, rightRows: 5, size: 108 },
    { cols: 5, leftRows: 5, rightRows: 6, size: 88 },
    { cols: 6, leftRows: 6, rightRows: 7, size: 76 },
  ];
  const layout =
    layouts.find((l) => l.cols * (l.leftRows + l.rightRows) >= visited.length) ?? layouts[layouts.length - 1];
  const capacity = layout.cols * (layout.leftRows + layout.rightRows);
  const shown = visited.slice(0, visited.length > capacity ? capacity - 1 : capacity);
  const overflow = visited.length - shown.length;
  const leftCap = layout.cols * layout.leftRows;
  const cellW = (PAGE_W - 80) / layout.cols;
  const LEFT_TOP = 225;

  const place = (i: number) => {
    const onLeft = i < leftCap;
    const k = onLeft ? i : i - leftCap;
    const rows = onLeft ? layout.leftRows : layout.rightRows;
    const areaTop = onLeft ? LEFT_TOP : 95;
    const areaH = BOOK_H - 90 - areaTop;
    // Few rows sit together from the top instead of drifting apart.
    const cellH = Math.min(areaH / rows, layout.size * 1.45);
    const col = k % layout.cols;
    const row = Math.floor(k / layout.cols);
    return { onLeft, x: 40 + col * cellW + cellW / 2, y: areaTop + row * cellH + cellH / 2 };
  };

  const stamps = shown.map((s, i) => {
    const p = place(i);
    const r = (rand(s.name, 2) - 0.5) * 24;
    const dx = (rand(s.name, 3) - 0.5) * cellW * 0.12;
    const dy = (rand(s.name, 4) - 0.5) * 18;
    const { shape, ink, accent } = stampStyle(i, s.name);
    const box = STAMP_BOX[shape];
    const w = layout.size * box.k;
    const h = (w * box.h) / box.w;
    const date = s.firstVisit ? f.stampDate(s.firstVisit) : "";
    const count = `×${s.count ?? 1}`;
    const node = (layer: "ink" | "flag") => (
      <StampIn
        key={s.name}
        delay={0.1 + Math.min(i, 45) * 0.05}
        style={{ left: p.x - w / 2 + dx, top: p.y - h / 2 + dy, transform: `rotate(${r}deg)` }}
      >
        <Stamp
          layer={layer}
          shape={shape}
          name={s.name}
          flag={s.flag}
          date={date}
          count={count}
          word={t("recap.stamp.arrived")}
          ink={ink}
          accent={accent}
          width={w}
        />
      </StampIn>
    );
    return { onLeft: p.onLeft, node };
  });
  const morePos = place(shown.length);
  const mine = stamps.filter((s) => s.onLeft === (side === "left"));

  return (
    <>
      <Page side="left" number={number}>
        <Heading>{t("recap.passport.title")}</Heading>
        <p className="mt-[14.4px] flex gap-6 whitespace-nowrap text-[36px]">
          <span className="font-bold" style={{ fontFamily: SLAB }}>
            {t(countries === 1 ? "recap.passport.country" : "recap.passport.countries", { count: countries })}
          </span>
          <span>{t("recap.passport.and")}</span>
          <span className="font-bold" style={{ fontFamily: SLAB }}>
            {t(visited.length === 1 ? "recap.passport.place" : "recap.passport.places", { count: visited.length })}
          </span>
        </p>
      </Page>
      <Page side="right" number={number + 1} />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ borderRadius: pageRadius(side) }}>
        {/* Worn rubber: one still texture over all the ink on the page. */}
        <div
          className="absolute inset-0"
          style={{ maskImage: "url(/recap/ink-wear.webp)", maskSize: "260px", WebkitMaskImage: "url(/recap/ink-wear.webp)", WebkitMaskSize: "260px" }}
        >
          {mine.map((s) => s.node("ink"))}
          {overflow > 0 && side === "right" && (
            <StampIn
              delay={0.1 + Math.min(shown.length, 45) * 0.05}
              style={{ left: morePos.x - layout.size / 2, top: morePos.y - layout.size / 2, transform: "rotate(-8deg)" }}
            >
              <Stamp
                layer="ink"
                shape="circle"
                name={t("recap.passport.more", { n: overflow })}
                flag=""
                date="2026"
                count=""
                word="VNG MEET"
                ink={INK}
                accent={INK}
                width={layout.size}
              />
            </StampIn>
          )}
        </div>
        {mine.map((s) => s.node("flag"))}
      </div>
    </>
  );
}

/** Rooms held but released by the system because nobody used them. */
function UnusedSpread({ data, t, number }: SpreadProps) {
  const enter = useEnter();
  const words = t("recap.unused.note").split(" ");
  return (
    <>
      <Page side="left" number={number}>
        <div className="flex flex-col gap-9">
          <Heading>{t("recap.unused.title")}</Heading>
          <div className="flex flex-col gap-[7.2px]">
            <p className="text-[24px]">{t("recap.unused.label")}</p>
            <p className="text-[36px] font-bold" style={{ fontFamily: SLAB }}>
              {t(data.unusedHolds === 1 ? "recap.unused.one" : "recap.unused.some", { count: data.unusedHolds })}
            </p>
          </div>
          <div className="relative flex h-[268.7px] w-[435.7px] items-center justify-center">
            <div
              className="flex h-[240px] w-[420px] shrink-0 -rotate-4 flex-col gap-[7.2px] rounded-[4.8px] bg-[#fbf0a8] p-6 text-[24px] text-[#6c5f4d]"
              style={{ fontFamily: HAND, boxShadow: PAPER_SHADOW, ...enter("stick", 0.15) }}
            >
              <p className="underline" style={enter("write", 1)}>
                {t("recap.unused.noteTitle")}
              </p>
              {/* Written out word by word. */}
              <p>
                {words.map((word, i) => (
                  <span key={i} style={enter("write", 1.2 + i * 0.06)}>
                    {word}{" "}
                  </span>
                ))}
              </p>
            </div>
            <img
              src="/recap/tape.svg"
              alt=""
              className="absolute max-w-none -rotate-4"
              style={{ left: 122, top: -4, width: 180, height: 36, ...enter("tape", 0.65) }}
            />
          </div>
        </div>
      </Page>
      <Page side="right" number={number + 1} />
    </>
  );
}

const FEEDBACK_FORM = "https://forms.office.com/r/tqXL5RYBqM";

/** A press is sent after this long without another one, so changing your mind is free. */
const RATE_SETTLE_MS = 900;

/** Five stamps: a press inks every stamp up to that one. Submissions are limited. */
function TripRating({ t, rating }: { t: T; rating: RecapRating }) {
  const [score, setScore] = useState(rating.score ?? 0);
  const [hover, setHover] = useState(0);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const waiting = useRef<{ timer: number; send: () => void } | null>(null);

  // Leaving within the settle time still sends the score.
  useEffect(
    () => () => {
      if (!waiting.current) return;
      window.clearTimeout(waiting.current.timer);
      waiting.current.send();
    },
    [],
  );

  const locked = rating.remaining === 0;
  const pick = (n: number) => {
    if (locked || sending) return;
    if (waiting.current) window.clearTimeout(waiting.current.timer);
    waiting.current = null;
    setScore(n);
    setFailed(false);
    if (n === rating.score) return;
    const send = () => {
      waiting.current = null;
      setSending(true);
      rating
        .save(n)
        .then((r) => setScore(r.score ?? 0))
        .catch(() => {
          setScore(rating.score ?? 0);
          setFailed(true);
        })
        .finally(() => setSending(false));
    };
    waiting.current = { timer: window.setTimeout(send, RATE_SETTLE_MS), send };
  };
  const saved = score > 0 && score === rating.score;

  return (
    <div className="flex w-full flex-col items-center gap-6 text-[24px]">
      <p>{t("recap.rate.question")}</p>
      <div className="flex" role="group" aria-label={t("recap.rate.question")} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => {
          const inked = n <= score;
          return (
            <button
              key={n}
              type="button"
              aria-label={t("recap.rate.score", { n })}
              aria-pressed={n === score}
              aria-disabled={locked || undefined}
              onClick={() => pick(n)}
              onMouseEnter={() => setHover(locked ? 0 : n)}
              onFocus={() => setHover(0)}
              className={`rounded-full px-[3px] outline-offset-2 ${locked ? "cursor-default" : "cursor-pointer"}`}
            >
              <svg
                // A new key restarts the landing when the stamp gets inked.
                key={inked ? "inked" : "blank"}
                width={60}
                height={60}
                viewBox="0 0 60 60"
                aria-hidden
                style={{
                  color: inked ? RED : INK,
                  opacity: inked ? 1 : n <= hover ? 0.75 : 0.32,
                  rotate: `${[-9, 6, -4, 8, -6][n - 1]}deg`,
                  transition: "opacity 0.15s",
                  animation: inked ? `rc-land 0.3s ease-out ${Math.max(0, n - 1) * 0.06}s backwards` : undefined,
                }}
              >
                <circle
                  cx={30}
                  cy={30}
                  r={27}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeDasharray={inked ? undefined : "4 3.5"}
                />
                {inked && <circle cx={30} cy={30} r={22.5} fill="none" stroke="currentColor" strokeWidth={1} />}
                <path d={PLANE} fill="currentColor" transform="translate(30 30) scale(1.2) translate(-12 -12)" />
              </svg>
            </button>
          );
        })}
      </div>
      {/* Always takes its two lines, so answering does not move the page. */}
      <div className="min-h-[56px]" aria-live="polite">
        {failed && <p style={{ color: RED }}>{t("recap.rate.failed")}</p>}
        {saved && !failed && (
          <div style={{ animation: "rc-rise 0.4s ease-out backwards" }}>
            <p>{t(locked ? "recap.rate.locked" : "recap.rate.thanks")}</p>
            <p className="whitespace-nowrap">
              {t("recap.rate.more")}{" "}
              <a href={FEEDBACK_FORM} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                {t("recap.rate.moreLink")}
              </a>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function StyleSpread({ data, t, number, rating }: SpreadProps) {
  const enter = useEnter();
  return (
    <>
      <Page side="left" number={number}>
        <div className="flex flex-col items-center gap-9 text-center">
          <h2 className="whitespace-pre-line text-[36px]">{t("recap.style.heading")}</h2>
          <div className="flex w-full flex-col items-center gap-[14.4px]">
            {/* The picture develops like an instant photo before the name lands. */}
            <div className="size-[360px] overflow-hidden rounded-[7.2px] bg-[#ddd0b3]">
              <img src={personaImage(data)} alt="" className="h-full w-full object-cover" style={enter("develop", 0.2)} />
            </div>
            <p className="whitespace-nowrap text-[36px] font-bold" style={{ fontFamily: SLAB, ...enter("land", 2) }}>
              {t(`recap.style.${data.persona}.title`)}
            </p>
            <p className="whitespace-pre-line text-balance text-[24px]" style={enter("rise", 2.4)}>{t(`recap.style.${data.persona}.body`)}</p>
          </div>
        </div>
      </Page>
      <Page side="right" number={number + 1}>
        <div className={`flex h-full flex-col items-center gap-[60px] text-center ${rating ? "" : "justify-center"}`}>
          <div className="flex flex-col items-center gap-12 text-[28.8px]">
            <p className="whitespace-pre-line" style={enter("rise", 2.9)}>{t("recap.end.thanks")}</p>
            <img src="/recap/door.svg" alt="" className="size-[120px]" style={enter("rise", 3.05)} />
            <p style={enter("rise", 3.2)}>{t("recap.end.bye")}</p>
          </div>
          {rating && (
            <div className="flex w-full flex-col items-center gap-[60px]" style={enter("rise", 3.6)}>
              <img src="/recap/divider.svg" alt="" className="h-[2px] w-[336px]" />
              <TripRating t={t} rating={rating} />
            </div>
          )}
        </div>
      </Page>
    </>
  );
}

// --------------------------------------------------------------------------- //
// Book
// --------------------------------------------------------------------------- //
type SpreadKey = "cover" | "identity" | "stamps" | "visa" | "unused" | "style" | "back";

/** One page of the book. Memoised, so turning a leaf re-renders no content. */
const SpreadPage = memo(function SpreadPage({
  spread,
  order,
  side,
  phase,
  data,
  name,
  rating,
}: {
  spread: SpreadKey;
  order: number;
  side: "left" | "right";
  phase: Phase;
  data: Recap;
  name: string;
  rating: RecapRating | null;
}) {
  const t = useT();
  const f = useFormatters();
  const leaf = useMemo<Leaf>(() => ({ side, phase }), [side, phase]);
  const props: SpreadProps = { data, name, t, f, number: order * 2, rating };
  return (
    <LeafContext.Provider value={leaf}>
      {spread === "cover" && side === "right" && <Cover />}
      {spread === "identity" && <IdentitySpread {...props} />}
      {spread === "stamps" && <StampsSpread {...props} />}
      {spread === "visa" && <VisaSpread {...props} />}
      {spread === "unused" && <UnusedSpread {...props} />}
      {spread === "style" && <StyleSpread {...props} />}
      {spread === "back" && side === "left" && <BackCover />}
    </LeafContext.Provider>
  );
});

const FLIP_SECONDS = 0.9;
const FLIP_EASE = [0.45, 0.05, 0.25, 1] as const;

/**
 * One sheet of paper, hinged on the spine. Its front is the right page of a
 * spread and its back the left page of the next one, so turning it carries both
 * like a real book: 0° lies on the right, -180° lies on the left.
 */
function Sheet({
  order,
  count,
  turned,
  resting,
  instant,
  front,
  back,
  showFront,
  showBack,
}: {
  order: number;
  count: number;
  turned: boolean;
  /** No leaf is moving: lay the page out flat, since 3D layers blur type. */
  resting: boolean;
  instant: boolean;
  front: ReactNode;
  back: ReactNode;
  /** Pages out of view stay mounted but unpainted. */
  showFront: boolean;
  showBack: boolean;
}) {
  const target = turned ? -180 : 0;
  const angle = useMotionValue(target);
  useEffect(() => {
    // Starts from wherever the sheet is, so a turn can be reversed midway.
    const run = animate(angle, target, { duration: instant ? 0 : FLIP_SECONDS, ease: [...FLIP_EASE] });
    return () => run.stop();
  }, [angle, target, instant]);

  // Right-hand pile: earlier sheets on top. Left-hand pile: later ones on top.
  const zIndex = useTransform(angle, (a) => (a < -90 ? order + 1 : count - order));
  const transform = useTransform(angle, (a) => `rotateY(${a}deg)`);
  const lift = useTransform(angle, (a) => Math.sin((-a * Math.PI) / 180)); // 0 flat, 1 upright
  const frontShade = useTransform(lift, (l) => l * 0.16);
  const backShade = useTransform(lift, (l) => l * 0.12);
  // Shadow on the page the leaf is hanging over.
  const castRight = useTransform(angle, (a) => (a > -90 ? Math.sin((-a * Math.PI) / 180) * 0.3 : 0));
  const castLeft = useTransform(angle, (a) => (a <= -90 && order > 0 ? Math.sin((-a * Math.PI) / 180) * 0.3 : 0));

  return (
    <motion.div className="pointer-events-none absolute inset-0" style={{ zIndex, perspective: resting ? "none" : 5000 }}>
      {order < count - 1 && (
        <motion.div
          className="absolute inset-y-0 right-0"
          style={{
            width: PAGE_W,
            opacity: castRight,
            borderRadius: pageRadius("right"),
            background: "linear-gradient(to right, #3a2408, rgba(58,36,8,0.15))",
          }}
        />
      )}
      <motion.div
        className="absolute inset-y-0 left-0"
        style={{
          width: PAGE_W,
          opacity: castLeft,
          borderRadius: pageRadius("left"),
          background: "linear-gradient(to left, #3a2408, rgba(58,36,8,0.15))",
        }}
      />
      <motion.div
        className="absolute inset-y-0"
        style={{
          left: resting && turned ? 0 : PAGE_W,
          width: PAGE_W,
          transform: resting ? "none" : transform,
          transformOrigin: "left center",
          transformStyle: resting ? "flat" : "preserve-3d",
          // Painted once per turn, then only moved.
          willChange: resting ? "auto" : "transform",
        }}
      >
        <div
          className="pointer-events-auto absolute inset-0"
          style={{ visibility: showFront ? "visible" : "hidden", backfaceVisibility: resting ? "visible" : "hidden" }}
        >
          {front}
          <motion.div
            className="pointer-events-none absolute inset-0 bg-[#2a1a06]"
            style={{ opacity: frontShade, borderRadius: pageRadius("right") }}
          />
        </div>
        <div
          className="pointer-events-auto absolute inset-0"
          style={{
            visibility: showBack ? "visible" : "hidden",
            backfaceVisibility: resting ? "visible" : "hidden",
            transform: resting ? "none" : "rotateY(180deg)",
          }}
        >
          {back}
          <motion.div
            className="pointer-events-none absolute inset-0 bg-[#2a1a06]"
            style={{ opacity: backShade, borderRadius: pageRadius("left") }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

function useFitScale(ref: React.RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(0.7);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      // Layout size: getBoundingClientRect would include the overlay's zoom-in.
      const { clientWidth: w, clientHeight: h } = el;
      setScale(Math.max(0.35, Math.min((w - 150) / BOOK_W, (h - 120) / BOOK_H, 1.25)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}

export function Recap2026Deck({
  data,
  name,
  startAt = 0,
  rating = null,
}: {
  data: Recap;
  name: string;
  startAt?: number;
  /** Left out when ratings can't be loaded: the last page then goes without. */
  rating?: RecapRating | null;
}) {
  const t = useT();
  const f = useFormatters();
  const reduced = usePrefersReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const scale = useFitScale(stage);

  const spreads = useMemo(() => {
    const list: SpreadKey[] = ["cover", "identity"];
    if (data.passport.visited) list.push("stamps");
    if (data.topRooms.length) list.push("visa");
    if (data.unusedHolds > 0) list.push("unused");
    list.push("style", "back");
    return list;
  }, [data]);

  // Load the type while the cover is still closed (pictures load by themselves:
  // every page is mounted), so no page turns onto fallback fonts.
  useEffect(() => {
    const fonts = ["700 30px Aleo", "500 30px Oswald", "600 30px Oswald", "30px 'Share Tech Mono'", "30px 'Patrick Hand'"];
    for (const font of fonts) document.fonts?.load(font, "AĐẾ0").catch(() => {});
  }, []);

  const first = Math.min(startAt, spreads.length - 1);
  // `lo..hi` are the spreads whose pages may be in view: just the open one at
  // rest, plus every one a leaf is still travelling between.
  // `seen` are the spreads the reader has already left once.
  const [{ index, lo, hi, seen }, setView] = useState({ index: first, lo: first, hi: first, seen: [] as number[] });
  const lock = useRef(0);

  const go = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(spreads.length - 1, next));
      setView((v) =>
        target === v.index
          ? v
          : {
              index: target,
              lo: Math.min(v.lo, target),
              hi: Math.max(v.hi, target),
              seen: v.seen.includes(v.index) ? v.seen : [...v.seen, v.index],
            },
      );
    },
    [spreads.length],
  );

  // Once the last leaf has landed, hide the pages that are covered again.
  useEffect(() => {
    const timer = setTimeout(
      () => setView((v) => (v.lo === v.index && v.hi === v.index ? v : { ...v, lo: v.index, hi: v.index })),
      reduced ? 0 : FLIP_SECONDS * 1000 + 80,
    );
    return () => clearTimeout(timer);
  }, [index, reduced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
      const next = ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey);
      const prev = ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey);
      if (!next && !prev) return;
      if (e.key === " " && target?.closest("button")) return; // Space presses it
      e.preventDefault();
      go(index + (next ? 1 : -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const onWheel = (e: React.WheelEvent) => {
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(d) < 25) return;
    const now = Date.now();
    if (now - lock.current < FLIP_SECONDS * 1000) return;
    lock.current = now;
    go(index + (d > 0 ? 1 : -1));
  };

  // Shut on the front cover, or turned over onto the back one.
  const front = index === 0;
  const back = index === spreads.length - 1;
  const inView = (n: number) => n >= lo && n <= hi;

  const page = (n: number, side: "left" | "right") =>
    n < spreads.length ? (
      <SpreadPage
        spread={spreads[n]}
        order={n}
        side={side}
        phase={reduced || seen.includes(n) ? "done" : n === index ? "play" : "idle"}
        data={data}
        name={name}
        rating={rating}
      />
    ) : null;

  return (
    <div
      ref={stage}
      data-recap-backdrop
      onWheel={onWheel}
      className="relative flex h-full w-full select-none items-center justify-center overflow-hidden"
    >
      <style>{ENTER_CSS}</style>

      <motion.div
        className="pointer-events-none relative"
        style={{ width: BOOK_W * scale, height: BOOK_H * scale }}
        initial={false}
        animate={{ x: (front ? -1 : back ? 1 : 0) * (PAGE_W / 2) * scale }}
        transition={{ duration: reduced ? 0 : FLIP_SECONDS, ease: [...FLIP_EASE] }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: BOOK_W, height: BOOK_H, transform: `scale(${scale})` }}
        >
          {/* Sheet n sits between spread n and n + 1. */}
          {spreads.slice(0, -1).map((k, n) => (
            <Sheet
              key={k}
              order={n}
              count={spreads.length - 1}
              turned={n < index}
              resting={lo === hi}
              instant={reduced}
              front={page(n, "right")}
              back={page(n + 1, "left")}
              showFront={inView(n)}
              showBack={inView(n + 1)}
            />
          ))}

          {/* The book itself takes clicks; the empty overlay around it closes. */}
          {front || back ? (
            <button
              type="button"
              aria-label={t(front ? "recap.open" : "recap.prev")}
              onClick={() => go(front ? 1 : index - 1)}
              className={`pointer-events-auto absolute inset-y-0 z-30 cursor-pointer ${front ? "right-0" : "left-0"}`}
              style={{ width: PAGE_W, borderRadius: pageRadius(front ? "right" : "left") }}
            />
          ) : (
            // Under the pages, so what is on them can be pressed.
            <div className="pointer-events-auto absolute inset-0 z-0" />
          )}
        </div>

      </motion.div>

      {/* Side arrows */}
      <button
        type="button"
        aria-label={t("recap.prev")}
        onClick={() => go(index - 1)}
        disabled={index === 0}
        className="absolute left-5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-0"
      >
        <ChevronLeft width={20} height={20} />
      </button>
      <button
        type="button"
        aria-label={t("recap.next")}
        onClick={() => go(index + 1)}
        disabled={index === spreads.length - 1}
        className="absolute right-5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-0"
      >
        <ChevronRight width={20} height={20} />
      </button>

      {/* Footer */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex items-end justify-between px-6 text-xs text-white/60">
        <span>{front ? t("recap.keysHint") : ""}</span>
        <span className="text-right">
          {!back &&
            t(spreads[index] === "style" || spreads[index] === "unused" ? "recap.styleNote" : "recap.scopeNote", {
              date: f.dayMonth(data.through),
            })}
        </span>
      </div>
    </div>
  );
}

/**
 * The black overlay the recap opens on. A native modal <dialog>: it sits above
 * the whole app, keeps keyboard focus inside, and closes with Esc, the ✕ or a
 * click beside the book. Desktop only.
 */
export function RecapOverlay({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return <AnimatePresence>{open && <RecapDialog onClose={onClose}>{children}</RecapDialog>}</AnimatePresence>;
}

function RecapDialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const t = useT();
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (el && !el.open) el.showModal();
    el?.focus();
    markRecapSeen();
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  return (
    <motion.dialog
      ref={ref}
      tabIndex={-1}
      aria-label={t("sidebar.recap")}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if ((e.target as HTMLElement).hasAttribute("data-recap-backdrop")) onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-black/85 p-0 outline-none backdrop:bg-transparent max-lg:hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.3 }}
    >
      <motion.div
        className="h-full w-full"
        initial={reduced ? false : { y: 60, scale: 0.92 }}
        animate={{ y: 0, scale: 1 }}
        exit={reduced ? undefined : { y: 30, scale: 0.96 }}
        transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
      >
        {children}
      </motion.div>
      <button
        type="button"
        aria-label={t("common.close")}
        onClick={onClose}
        className="absolute right-5 top-5 flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
      >
        <Xmark width={20} height={20} />
      </button>
    </motion.dialog>
  );
}
