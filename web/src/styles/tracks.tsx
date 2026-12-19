// The two-tracks motif: "main" and "PR" run side by side and part where the outputs differ.
// Decorative only (aria-hidden); every number it reflects is also on screen as text.
import type { CSSProperties } from "react";
import "./tracks.css";

/** The small glyph: logo, group cards. Two lines together, then the PR line parts at an amber point. */
export function ForkGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg className="fork-glyph" width={size * 1.6} height={size} viewBox="0 0 32 20" aria-hidden="true">
      <path className="track-main" d="M2 7H30" />
      <path className="track-pr" d="M2 13H13" />
      <path className="track-split" d="M13 13C18 13 18 18 23 18H30" />
      <circle className="fork-point" cx="13" cy="13" r="2.6" />
    </svg>
  );
}

/** The landing banner: two long tracks that part at about 60% of the width. */
export function HeroTracks() {
  return (
    <div className="hero-tracks" aria-hidden="true">
      <svg viewBox="0 0 1200 120" preserveAspectRatio="none">
        <path className="track-main draw" pathLength={1} d="M0 40H1200" />
        <path className="track-pr draw" pathLength={1} d="M0 64H700" />
        <path className="track-split draw late" pathLength={1} d="M700 64C780 64 790 104 880 104H1200" />
      </svg>
      <span className="hero-fork" style={{ left: "58.33%", top: "53.3%" }} />
      <span className="hero-label hero-label-main">main</span>
      <span className="hero-label hero-label-pr">PR</span>
    </div>
  );
}

/**
 * The run bar: both tracks grow with the inputs checked; one amber fork per behaviour group found so far.
 * `fraction` is inputs run over inputs planned (0 to 1).
 */
export function RunTracks({ fraction, forks }: { fraction: number; forks: number }) {
  const done = Math.max(0, Math.min(1, fraction));
  const style = { "--done": done } as CSSProperties;
  return (
    <div className="run-tracks" style={style} aria-hidden="true">
      <span className="run-line run-line-main" />
      <span className="run-line run-line-pr" />
      {Array.from({ length: forks }, (_, i) => (
        <span key={i} className="run-fork" style={{ left: `${(done * 100 * (i + 1)) / (forks + 1)}%` }} />
      ))}
    </div>
  );
}
