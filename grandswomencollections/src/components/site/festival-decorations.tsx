"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { getActiveFestival, type FestivalTheme } from "@/lib/festivals";

interface ParticleSpec {
  left: string;
  delay: string;
  duration: string;
  size: number;
  kind: "star" | "ribbon" | "orb" | "petal";
  dir: "right" | "left";
  mobile: boolean;
}

const PARTICLES: ParticleSpec[] = [
  { left: "3%", delay: "0s", duration: "9.5s", size: 12, kind: "star", dir: "right", mobile: true },
  { left: "9%", delay: "2.4s", duration: "11s", size: 11, kind: "ribbon", dir: "left", mobile: true },
  { left: "16%", delay: "1.1s", duration: "12.5s", size: 7, kind: "orb", dir: "right", mobile: false },
  { left: "22%", delay: "4.6s", duration: "10s", size: 10, kind: "star", dir: "left", mobile: true },
  { left: "29%", delay: "3.1s", duration: "11.5s", size: 12, kind: "ribbon", dir: "right", mobile: false },
  { left: "35%", delay: "0.6s", duration: "13s", size: 9, kind: "petal", dir: "left", mobile: false },
  { left: "42%", delay: "5.2s", duration: "9.8s", size: 8, kind: "orb", dir: "right", mobile: true },
  { left: "49%", delay: "2.0s", duration: "12s", size: 13, kind: "star", dir: "left", mobile: false },
  { left: "56%", delay: "3.9s", duration: "10.6s", size: 11, kind: "ribbon", dir: "right", mobile: true },
  { left: "63%", delay: "1.5s", duration: "11.8s", size: 8, kind: "orb", dir: "left", mobile: false },
  { left: "69%", delay: "4.2s", duration: "10.2s", size: 12, kind: "star", dir: "right", mobile: true },
  { left: "75%", delay: "0.9s", duration: "12.4s", size: 11, kind: "ribbon", dir: "left", mobile: false },
  { left: "81%", delay: "2.8s", duration: "9.6s", size: 10, kind: "petal", dir: "right", mobile: true },
  { left: "87%", delay: "4.9s", duration: "11.2s", size: 13, kind: "star", dir: "left", mobile: true },
  { left: "93%", delay: "1.8s", duration: "10.8s", size: 10, kind: "ribbon", dir: "right", mobile: true },
  { left: "97%", delay: "3.4s", duration: "12.2s", size: 8, kind: "orb", dir: "left", mobile: false },
];

const FIREWORK_BURSTS = [
  { top: "86px", left: "10%", size: 118, delay: "0s", duration: "4.4s", mobile: true },
  { top: "118px", right: "8%", size: 134, delay: "1.6s", duration: "5.0s", mobile: true },
  { top: "210px", left: "24%", size: 96, delay: "3.1s", duration: "4.8s", mobile: false },
  { top: "190px", right: "22%", size: 108, delay: "2.3s", duration: "5.2s", mobile: false },
];

function paletteFor(theme: FestivalTheme): [string, string, string] {
  if (theme.motif === "tricolor") return ["#e07a2c", "#faf6ee", "#2d6a4f"];
  if (theme.motif === "toran") return [theme.accentHex, "#d97706", theme.secondaryHex];
  if (theme.motif === "petals") return ["#e05d8f", "#f2b138", "#3caea3"];
  if (theme.motif === "stars") return [theme.accentHex, "#b83a48", theme.secondaryHex];
  return [theme.accentHex, theme.secondaryHex, "#f9eed3"];
}

function FestiveGarland({ theme }: { theme: FestivalTheme }) {
  const colors = paletteFor(theme);
  const isToran = theme.motif === "toran";
  const isDiya = theme.motif === "diya";
  const swags = [0, 150, 300, 450, 600, 750, 900, 1050];

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-40 overflow-hidden">
      <svg viewBox="0 0 1200 56" preserveAspectRatio="none" className="h-10 w-full opacity-90 sm:h-14">
        <defs>
          <linearGradient id={`fest-cord-${theme.id}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor={colors[0]} stopOpacity="0.45" />
            <stop offset="25%" stopColor={colors[1]} stopOpacity="0.95" />
            <stop offset="50%" stopColor={colors[0]} stopOpacity="1" />
            <stop offset="75%" stopColor={colors[1]} stopOpacity="0.95" />
            <stop offset="100%" stopColor={colors[2]} stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {/* Main sweeping festoon cord */}
        <path
          d={swags.map((x) => `M${x},3 Q${x + 75},34 ${x + 150},3`).join(" ")}
          fill="none"
          stroke={`url(#fest-cord-${theme.id})`}
          strokeWidth="2"
        />
        {/* Secondary delicate lower fairy-light thread */}
        <path
          d={swags.map((x) => `M${x},6 Q${x + 75},44 ${x + 150},6`).join(" ")}
          fill="none"
          stroke={colors[1]}
          strokeOpacity="0.5"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Hanging leaves / bulbs / glowing drops along every swag */}
        {swags.map((x, idx) => {
          const midX = x + 75;
          const bulbColor = colors[idx % 3];
          const altColor = colors[(idx + 1) % 3];
          return (
            <g key={x}>
              {/* Two side fairy bulbs */}
              <circle cx={x + 36} cy={17} r={3.2} fill={altColor} className="festival-twinkle" style={{ animationDelay: `${(idx * 0.28).toFixed(2)}s` }} />
              <circle cx={x + 114} cy={17} r={3.2} fill={bulbColor} className="festival-twinkle" style={{ animationDelay: `${(idx * 0.28 + 0.6).toFixed(2)}s` }} />
              {/* Center glow halo + hanging drop */}
              <circle cx={midX} cy={27} r={isDiya ? 10 : 7.5} fill={bulbColor} opacity="0.22" className="festival-twinkle" style={{ animationDelay: `${(idx * 0.32).toFixed(2)}s` }} />
              {isToran ? (
                <>
                  {/* Mango leaf + marigold flower */}
                  <path d={`M${midX - 7},21 Q${midX},39 ${midX + 7},21 Z`} fill="#4d7c4f" fillOpacity="0.88" />
                  <circle cx={midX} cy={23} r={5} fill="#e59a24" />
                  <circle cx={midX} cy={23} r={2.2} fill="#fce3a4" />
                </>
              ) : isDiya ? (
                <>
                  {/* Mini glowing festive lantern drop */}
                  <line x1={midX} y1={22} x2={midX} y2={31} stroke={colors[0]} strokeWidth="1.2" />
                  <path d={`M${midX - 5},36 C${midX - 5},31 ${midX + 5},31 ${midX + 5},36 L${midX + 3},42 L${midX - 3},42 Z`} fill={colors[0]} />
                  <circle cx={midX} cy={36} r={2.2} fill="#fff3c4" className="festival-twinkle" />
                </>
              ) : (
                <>
                  {/* Champagne star & tassel drop */}
                  <line x1={midX} y1={22} x2={midX} y2={31} stroke={colors[1]} strokeWidth="1" strokeOpacity="0.85" />
                  <path
                    d={`M${midX},29 L${midX + 2.2},34 L${midX + 7},35.5 L${midX + 2.2},37 L${midX},42 L${midX - 2.2},37 L${midX - 7},35.5 L${midX - 2.2},34 Z`}
                    fill={bulbColor}
                    className="festival-twinkle"
                    style={{ animationDelay: `${(idx * 0.32).toFixed(2)}s` }}
                  />
                </>
              )}
              {/* Knot bulb at join point */}
              <circle cx={x} cy={5} r={2.8} fill={colors[1]} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CornerHangingOrnament({
  side,
  theme,
}: {
  side: "left" | "right";
  theme: FestivalTheme;
}) {
  const colors = paletteFor(theme);
  const posClass = side === "left" ? "left-1.5 sm:left-5" : "right-1.5 sm:right-5";
  const delay = side === "left" ? "0s" : "1.4s";
  const isMandala =
    theme.motif === "toran" || theme.motif === "kasavu" || theme.motif === "petals";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed top-0 z-30 ${posClass}`}
    >
      {isMandala ? (
        <svg
          viewBox="0 0 120 120"
          className="festival-spin-slow -mt-6 h-24 w-24 opacity-60 sm:-mt-8 sm:h-36 sm:w-36 sm:opacity-75"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <g key={i} transform={`rotate(${i * 30} 60 60)`}>
              <ellipse
                cx="60"
                cy="20"
                rx="7"
                ry="16"
                fill={i % 2 === 0 ? colors[0] : colors[1]}
                fillOpacity="0.65"
              />
              <circle cx="60" cy="40" r="3" fill={colors[2]} />
            </g>
          ))}
          <circle cx="60" cy="60" r="14" fill={colors[0]} fillOpacity="0.8" />
          <circle cx="60" cy="60" r="7" fill={colors[2]} />
        </svg>
      ) : (
        <div className="festival-sway flex flex-col items-center" style={{ animationDelay: delay }}>
          <svg
            viewBox="0 0 70 190"
            className="h-32 w-12 opacity-85 sm:h-48 sm:w-[70px] sm:opacity-95"
          >
            {/* Main hanging thread + star */}
            <line x1="22" y1="0" x2="22" y2="82" stroke={colors[0]} strokeWidth="1.2" strokeOpacity="0.85" />
            <circle cx="22" cy="88" r="11" fill={colors[0]} fillOpacity="0.2" className="festival-twinkle" />
            <path
              d="M22,74 L25.2,84.8 L36,88 L25.2,91.2 L22,102 L18.8,91.2 L8,88 L18.8,84.8 Z"
              fill={colors[1]}
              className="festival-twinkle"
            />
            {/* Secondary hanging bauble / diamond */}
            <line x1="48" y1="0" x2="48" y2="122" stroke={colors[1]} strokeWidth="1" strokeOpacity="0.8" />
            <rect x="44" y="121" width="8" height="4" rx="1" fill={colors[0]} />
            <circle cx="48" cy="136" r="12" fill={colors[0]} fillOpacity="0.85" />
            <circle cx="44" cy="132" r="3.5" fill="#fff8e1" fillOpacity="0.6" />
            {/* Gold tassel tail */}
            <line x1="48" y1="148" x2="48" y2="170" stroke={colors[1]} strokeWidth="1.5" />
            <line x1="45" y1="148" x2="42" y2="167" stroke={colors[0]} strokeWidth="1" />
            <line x1="51" y1="148" x2="54" y2="167" stroke={colors[0]} strokeWidth="1" />
          </svg>
        </div>
      )}
    </div>
  );
}

function FireworkBursts({ theme }: { theme: FestivalTheme }) {
  const colors = paletteFor(theme);
  const rays = Array.from({ length: 12 }).map((_, i) => i * 30);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {FIREWORK_BURSTS.map((b, idx) => {
        const ringColor = colors[idx % 3];
        const innerColor = colors[(idx + 1) % 3];
        return (
          <svg
            key={idx}
            viewBox="0 0 120 120"
            className={`festival-burst absolute ${b.mobile ? "block" : "hidden sm:block"}`}
            style={{
              top: b.top,
              left: b.left,
              right: b.right,
              width: `${b.size}px`,
              height: `${b.size}px`,
              animationDelay: b.delay,
              animationDuration: b.duration,
            }}
          >
            {rays.map((angle) => (
              <g key={angle} transform={`rotate(${angle} 60 60)`}>
                <line
                  x1="60"
                  y1="30"
                  x2="60"
                  y2="12"
                  stroke={ringColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                />
                <circle cx="60" cy="7" r="2.6" fill={innerColor} />
                <circle cx="60" cy="39" r="1.6" fill={innerColor} fillOpacity="0.8" />
              </g>
            ))}
            <circle cx="60" cy="60" r="4" fill="#fff7dd" fillOpacity="0.95" />
          </svg>
        );
      })}
    </div>
  );
}

function AmbientParticles({ theme }: { theme: FestivalTheme }) {
  const colors = paletteFor(theme);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {PARTICLES.map((p, idx) => {
        const color = colors[idx % 3];
        return (
          <span
            key={idx}
            className={`absolute top-0 ${p.dir === "left" ? "festival-particle-left" : "festival-particle"} ${
              p.mobile ? "block" : "hidden sm:block"
            }`}
            style={{
              left: p.left,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          >
            {p.kind === "star" ? (
              <svg width={p.size + 4} height={p.size + 4} viewBox="0 0 18 18" fill="none">
                <path
                  d="M9 0L11 7L18 9L11 11L9 18L7 11L0 9L7 7L9 0Z"
                  fill={color}
                  fillOpacity="0.92"
                />
              </svg>
            ) : p.kind === "ribbon" ? (
              <span
                className="block rounded-[2px]"
                style={{
                  width: `${Math.round(p.size * 0.45)}px`,
                  height: `${p.size + 3}px`,
                  background: `linear-gradient(180deg, ${color}, ${colors[(idx + 1) % 3]})`,
                  opacity: 0.85,
                  transform: "rotate(24deg)",
                }}
              />
            ) : p.kind === "petal" ? (
              <span
                className="block rounded-full"
                style={{
                  width: `${p.size}px`,
                  height: `${Math.round(p.size * 0.6)}px`,
                  backgroundColor: color,
                  opacity: 0.78,
                  transform: "rotate(-18deg)",
                }}
              />
            ) : (
              <span
                className="block rounded-full"
                style={{
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor: color,
                  opacity: 0.78,
                  boxShadow: `0 0 12px ${color}`,
                }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}

function BottomLeftCrest({ theme }: { theme: FestivalTheme }) {
  const colors = paletteFor(theme);
  const yearLabel = theme.greeting.match(/\d{4}/)?.[0];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 z-30 sm:bottom-6 sm:left-6"
    >
      {theme.motif === "diya" ? (
        <div className="flex items-center gap-2 rounded-full border border-[#e5b856]/45 bg-[#1b120c]/88 px-3 py-2 shadow-lg backdrop-blur-md">
          <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
            <path
              className="festival-flame"
              d="M16 3C19.5 8 21.5 11 21.5 14C21.5 17 19 19.5 16 19.5C13 19.5 10.5 17 10.5 14C10.5 11 12.5 8 16 3Z"
              fill="#f8d26a"
            />
            <circle cx="16" cy="14" r="3.2" fill="#fff7d6" />
            <path d="M4 20H28C26.5 25.5 22 28.5 16 28.5C10 28.5 5.5 25.5 4 20Z" fill="#c98524" />
          </svg>
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-[#fce9b5] sm:inline">
            {theme.badge}
          </span>
        </div>
      ) : (
        <div
          className="flex items-center gap-2 rounded-full border px-3 py-2 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.4)] backdrop-blur-md"
          style={{
            background: theme.ribbonBg,
            borderColor: theme.ribbonBorder,
            color: theme.ribbonText,
          }}
        >
          <svg width="22" height="22" viewBox="0 0 28 28" fill="none" className="festival-spin-slow shrink-0">
            <path
              d="M14 1L16.8 9.2L25 7L19.5 13.5L26 19L17.6 18.8L14 27L10.4 18.8L2 19L8.5 13.5L3 7L11.2 9.2L14 1Z"
              fill={colors[0]}
              fillOpacity="0.92"
            />
            <circle cx="14" cy="14" r="3.5" fill={colors[1]} />
          </svg>
          <span className="font-serif text-sm font-medium tracking-[0.08em] text-[#f8e4b0] lining-nums tabular-nums">
            {yearLabel ?? theme.badge}
          </span>
        </div>
      )}
    </div>
  );
}

export function FestivalDecorations() {
  const pathname = usePathname();
  const { storefront, isAdmin } = useInlineEdit();
  const [mounted, setMounted] = useState(false);
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.sessionStorage.getItem("gwc_festival_dismissed");
      if (saved) setDismissedId(saved);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  if (!mounted) return null;
  if (pathname.startsWith("/admin")) return null;

  const festival = getActiveFestival(new Date(), storefront.festivalMode ?? "auto");
  if (!festival) return null;

  const isDismissed = dismissedId === festival.id;

  function dismiss() {
    setDismissedId(festival!.id);
    try {
      window.sessionStorage.setItem("gwc_festival_dismissed", festival!.id);
    } catch {
      // Ignore.
    }
  }

  return (
    <div data-festival={festival.id} className="festival-root">
      <FestiveGarland theme={festival} />
      <CornerHangingOrnament side="left" theme={festival} />
      <CornerHangingOrnament side="right" theme={festival} />
      <FireworkBursts theme={festival} />
      <AmbientParticles theme={festival} />
      {!isAdmin && <BottomLeftCrest theme={festival} />}

      {!isDismissed && (
        <div className="pointer-events-none fixed inset-x-0 top-[76px] z-40 flex justify-center px-3 sm:top-[84px]">
          <div
            className="festival-shimmer pointer-events-auto flex max-w-full items-center gap-2 rounded-full border px-3.5 py-2 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:gap-3 sm:px-5"
            style={{
              backgroundImage: `linear-gradient(110deg, transparent 20%, rgba(255,244,210,0.18) 50%, transparent 80%), ${festival.ribbonBg}`,
              borderColor: festival.ribbonBorder,
              color: festival.ribbonText,
            }}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: festival.accentHex }} />
            <p className="truncate text-[10px] font-medium tracking-[0.06em] sm:text-[11px]">
              <span
                className="font-semibold uppercase tracking-[0.16em]"
                style={{ color: festival.secondaryHex }}
              >
                {festival.greeting}
              </span>
              <span className="mx-2 hidden opacity-45 md:inline">·</span>
              <span className="hidden opacity-90 md:inline">{festival.subtitle}</span>
            </p>
            <span
              className="hidden shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] sm:inline-block"
              style={{
                borderColor: festival.ribbonBorder,
                color: festival.accentHex,
              }}
            >
              {festival.badge}
            </span>
            <Sparkles className="hidden h-3.5 w-3.5 shrink-0 sm:block" style={{ color: festival.accentHex }} />
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss festive greeting"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-75 transition-opacity hover:bg-white/10 hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
