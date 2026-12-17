# Starter Theme CSS (Tailwind CSS v4)

Drop this stylesheet directly into `src/index.css` after installing `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` (or swap the two font imports for your font loader). It defines the entire Slate OS dark surface hierarchy, semantic tokens, translucent badges, hover/drag effects, animations, scrollbars, and accessibility guards.

```css
@import "tailwindcss";
@import "@fontsource-variable/inter";
@import "@fontsource-variable/jetbrains-mono";

@custom-variant dark (&:is(.dark *));

@theme inline {
  --font-heading: var(--font-sans);
  --font-sans: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: "JetBrains Mono Variable", ui-monospace, monospace;

  /* Surfaces & Structural Tokens */
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);

  /* Named Slate OS Palette Utilities (bg-canvas, border-subtle, text-accent-orange, etc.) */
  --color-canvas: #16181d;
  --color-chrome: #13151a;
  --color-surface: #1b1e26;
  --color-elevated: #232732;
  --color-subtle: #282c37;
  --color-strong: #3a4050;

  --color-positive: #68d391;
  --color-negative: #f07178;
  --color-orange: #e59960;
  --color-accent-orange: #e59960;
  --color-accent-green: #68d391;
  --color-accent-blue: #76b9f0;
  --color-accent-purple: #a78bfa;
  --color-accent-red: #f07178;
  --color-accent-amber: #ecc46b;
  --color-accent-cyan: #56d4c8;
  --color-accent-pink: #e879a8;

  /* Radii */
  --radius-sm: calc(var(--radius) * 0.6);
  --radius-md: calc(var(--radius) * 0.8);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);
  --radius-2xl: calc(var(--radius) * 1.8);
}

:root,
.dark {
  --background: #16181d;
  --foreground: #e2e8f0;
  --card: #1b1e26;
  --card-foreground: #e2e8f0;
  --popover: #232732;
  --popover-foreground: #e2e8f0;
  --primary: #e59960;
  --primary-foreground: #1c140f;
  --secondary: #232732;
  --secondary-foreground: #94a3b8;
  --muted: #13151a;
  --muted-foreground: #94a3b8;
  --accent: #232732;
  --accent-foreground: #e2e8f0;
  --destructive: #f07178;
  --border: #282c37;
  --input: #13151a;
  --ring: #e59960;
  --radius: 0.75rem;

  /* Surface & Text Aliases */
  --bg-chrome: #13151a;
  --bg-canvas: #16181d;
  --bg-surface: #1b1e26;
  --bg-elevated: #232732;
  --bg-glass: rgba(22, 24, 29, 0.78);
  --border-subtle: #282c37;
  --border-strong: #3a4050;
  --text-primary: #e2e8f0;
  --text-secondary: #94a3b8;
  --text-muted: #7c8ea6;

  /* Accents */
  --accent-red: #f07178;
  --accent-orange: #e59960;
  --accent-amber: #ecc46b;
  --accent-green: #68d391;
  --accent-cyan: #56d4c8;
  --accent-blue: #76b9f0;
  --accent-purple: #a78bfa;
  --accent-pink: #e879a8;

  /* Motion */
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  html {
    @apply font-sans;
    color-scheme: dark;
  }
  body {
    @apply bg-background text-foreground antialiased;
    min-height: 100svh;
  }
  @media (max-width: 1023px) {
    html,
    body {
      overscroll-behavior-y: contain;
    }
  }
  button:not(:disabled),
  [role="button"]:not(:disabled) {
    cursor: pointer;
  }
  ::selection {
    background: #e5996059;
  }
  input:-webkit-autofill {
    -webkit-text-fill-color: #ffffff;
    caret-color: #ffffff;
    transition: background-color 9999s ease-out;
  }
}

/* Primary Card Surface */
@layer components {
  .saas-card {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.035),
      0 6px 24px -8px rgba(0, 0, 0, 0.42);
    transition: border-color 0.2s ease, transform 0.2s ease;
  }
  .saas-card:hover {
    border-color: var(--border-strong);
  }
}

/* Thin Dark Scrollbar */
* {
  scrollbar-width: thin;
  scrollbar-color: #282c37 #16181d;
}
*::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
*::-webkit-scrollbar-track {
  background: #16181d;
}
*::-webkit-scrollbar-thumb {
  background: #282c37;
  border-radius: 999px;
}
*::-webkit-scrollbar-thumb:hover {
  background: #3a4050;
}

/* Glass Header & Profile Avatar Ring */
.glass-header {
  background: var(--bg-glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-subtle);
}
.op-avatar-ring {
  background: linear-gradient(45deg, #f09365 0%, #e879a8 50%, #a78bfa 100%);
  padding: 2px;
  border-radius: 50%;
  flex-shrink: 0;
}
.op-avatar-inner {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background-color: #16181d;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-weight: 700;
  letter-spacing: -0.02em;
  user-select: none;
}

/* Translucent Semantic Badges (12% fill / 28% border / 100% text) */
.badge-orange    { background: rgba(229, 153, 96, 0.12);  border: 1px solid rgba(229, 153, 96, 0.28);  color: #e59960; }
.badge-green     { background: rgba(104, 211, 145, 0.12); border: 1px solid rgba(104, 211, 145, 0.28); color: #68d391; }
.badge-blue      { background: rgba(118, 185, 240, 0.12); border: 1px solid rgba(118, 185, 240, 0.28); color: #76b9f0; }
.badge-purple    { background: rgba(167, 139, 250, 0.12); border: 1px solid rgba(167, 139, 250, 0.28); color: #a78bfa; }
.badge-red       { background: rgba(240, 113, 120, 0.12); border: 1px solid rgba(240, 113, 120, 0.28); color: #f07178; }
.badge-amber     { background: rgba(236, 196, 107, 0.12); border: 1px solid rgba(236, 196, 107, 0.28); color: #ecc46b; }
.badge-cyan      { background: rgba(86, 212, 200, 0.12);  border: 1px solid rgba(86, 212, 200, 0.28);  color: #56d4c8; }
.badge-pink      { background: rgba(232, 121, 168, 0.12); border: 1px solid rgba(232, 121, 168, 0.28); color: #e879a8; }
.badge-indigo    { background: rgba(129, 140, 248, 0.13); border: 1px solid rgba(129, 140, 248, 0.30); color: #818cf8; }
.badge-emerald   { background: rgba(52, 211, 153, 0.12);  border: 1px solid rgba(52, 211, 153, 0.28);  color: #34d399; }
.badge-gold      { background: rgba(245, 197, 66, 0.16);  border: 1px solid rgba(245, 197, 66, 0.44);  color: #f5c542; }
.badge-slate     { background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.28); color: #94a3b8; }
.badge-amber-red { background: rgba(240, 117, 98, 0.14);  border: 1px solid rgba(240, 117, 98, 0.34);  color: #f07562; }

/* Card & Chart Hover Effects */
.kpi-card {
  transition:
    border-color 0.2s ease,
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.18s ease,
    box-shadow 0.2s ease;
}
.kpi-card:hover {
  border-color: var(--border-strong);
  transform: translateY(-2px);
}
.pie-slice {
  transform-origin: 110px 110px;
  transition:
    transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1),
    opacity 0.2s ease,
    fill-opacity 0.2s ease,
    stroke-opacity 0.2s ease,
    stroke-width 0.2s ease,
    filter 0.22s ease;
}
.treemap-tile {
  transition: opacity 0.2s ease, filter 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}

/* Interactive Account Card with Hover-Reveal Edit Hint */
.billing-card-item {
  user-select: text;
  transition:
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.2s ease,
    background-color 0.2s ease,
    box-shadow 0.22s ease;
}
.billing-card-item:hover {
  transform: translateY(-2px);
  background-color: rgba(35, 39, 50, 0.72);
  box-shadow:
    0 10px 24px -8px rgba(0, 0, 0, 0.55),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.billing-card-edit-hint {
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.18s ease, transform 0.2s ease;
}
.billing-card-item:hover .billing-card-edit-hint,
.billing-card-edit-hint:focus-visible {
  opacity: 1;
  transform: translateX(0);
}

/* Linked Legend / Category Goal Row + Drag States */
.pie-leg-row {
  position: relative;
  border-left-width: 3px;
  border-left-color: transparent;
  transition:
    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.18s ease,
    background-color 0.18s ease,
    opacity 0.18s ease,
    box-shadow 0.22s ease;
}
.pie-leg-row .cat-icon-badge {
  transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.pie-leg-row:hover,
.pie-leg-row.is-hovered,
.pie-leg-row.is-selected {
  transform: translateX(4px);
  background-color: rgba(35, 39, 50, 0.96);
  border-color: var(--border-strong);
  border-left-color: var(--cat-color, #e59960);
  box-shadow:
    0 6px 18px -6px rgba(0, 0, 0, 0.52),
    inset 0 0 0 1px rgba(255, 255, 255, 0.03);
}
.pie-leg-row.is-selected {
  border-color: var(--cat-color, #e59960);
  box-shadow:
    0 0 0 1px var(--cat-color, #e59960),
    0 8px 20px -6px rgba(0, 0, 0, 0.58);
}
.pie-leg-row:hover .cat-icon-badge,
.pie-leg-row.is-hovered .cat-icon-badge,
.pie-leg-row.is-selected .cat-icon-badge {
  transform: scale(1.07);
}
.pie-leg-row:active {
  transform: translateX(2px) scale(0.985);
}
.pie-leg-row.is-editing-reorder {
  cursor: grab;
  user-select: none;
}
.pie-leg-row.is-editing-reorder:active {
  cursor: grabbing;
}
.pie-leg-row.cat-dragging {
  opacity: 0.48 !important;
  transform: scale(0.97) !important;
  touch-action: none;
  border-color: var(--accent-orange) !important;
  box-shadow: 0 0 0 2px rgba(229, 153, 96, 0.55);
}
.pie-leg-row.cat-drag-over {
  border-color: var(--accent-orange) !important;
  box-shadow:
    0 0 0 2px rgba(229, 153, 96, 0.32),
    0 10px 26px -8px rgba(0, 0, 0, 0.55);
}
.pie-leg-cancel-hint {
  display: none;
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.16s ease, transform 0.18s ease;
}
.pie-leg-row:hover .pie-leg-cancel-hint,
.pie-leg-row.is-hovered .pie-leg-cancel-hint,
.pie-leg-row.is-selected .pie-leg-cancel-hint {
  display: inline;
  opacity: 1;
  transform: translateX(0);
}

/* Entrance & Chart Animations */
.init-reveal {
  opacity: 0;
  animation: cardCascadeIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes cardCascadeIn {
  0% { opacity: 0; transform: translateY(14px) scale(0.992); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes svgLineDraw {
  to { stroke-dashoffset: 0; }
}
.svg-draw-line {
  stroke-dasharray: 1500;
  stroke-dashoffset: 1500;
  animation: svgLineDraw 1.1s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes comboBarRise {
  0% { transform: scaleY(0); opacity: 0.25; }
  100% { transform: scaleY(1); opacity: 1; }
}
.combo-bar-anim {
  transform-box: fill-box;
  transform-origin: bottom center;
  animation: comboBarRise 0.62s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.donut-reveal {
  transform-origin: center;
  animation: donutSpinReveal 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes donutSpinReveal {
  0% { opacity: 0; transform: rotate(-40deg) scale(0.92); }
  100% { opacity: 1; transform: rotate(0deg) scale(1); }
}

/* Threshold Progress Bars & Breathing Alerts */
.threshold-bar-ok   { background: linear-gradient(90deg, #49a66e 0%, #5ec286 100%); }
.threshold-bar-warn { background: linear-gradient(90deg, #b88c3b 0%, #ecc46b 100%); animation: warnGlowPulse 3.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
.threshold-bar-crit { background: linear-gradient(90deg, #d8535d 0%, #f07178 100%); animation: critGlowPulse 2.2s cubic-bezier(0.37, 0, 0.63, 1) infinite; }

@keyframes warnRowBreathing {
  0%, 100% { border-color: rgba(236, 196, 107, 0.24); box-shadow: 0 0 6px rgba(236, 196, 107, 0.05), inset 0 0 8px rgba(236, 196, 107, 0.02); }
  50%      { border-color: rgba(236, 196, 107, 0.48); box-shadow: 0 0 14px rgba(236, 196, 107, 0.14), inset 0 0 12px rgba(236, 196, 107, 0.06); }
}
@keyframes critRowBreathing {
  0%, 100% { border-color: rgba(240, 113, 120, 0.28); box-shadow: 0 0 6px rgba(240, 113, 120, 0.06), inset 0 0 8px rgba(240, 113, 120, 0.03); }
  50%      { border-color: rgba(240, 113, 120, 0.56); box-shadow: 0 0 16px rgba(240, 113, 120, 0.18), inset 0 0 14px rgba(240, 113, 120, 0.08); }
}
@keyframes warnGlowPulse {
  0%, 100% { box-shadow: 0 0 4px rgba(236, 196, 107, 0.18); }
  50%      { box-shadow: 0 0 9px rgba(236, 196, 107, 0.36); }
}
@keyframes critGlowPulse {
  0%, 100% { box-shadow: 0 0 4px rgba(240, 113, 120, 0.22); }
  50%      { box-shadow: 0 0 10px rgba(240, 113, 120, 0.44); }
}
.threshold-row-warn { animation: warnRowBreathing 3.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
.threshold-row-crit { animation: critRowBreathing 2.2s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
.init-reveal.threshold-row-warn {
  animation:
    cardCascadeIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards,
    warnRowBreathing 3.4s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
.init-reveal.threshold-row-crit {
  animation:
    cardCascadeIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards,
    critRowBreathing 2.2s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}

.risk-ping { animation: riskPing 1.6s cubic-bezier(0, 0, 0.2, 1) infinite; }
@keyframes riskPing {
  75%, 100% { transform: scale(2.2); opacity: 0; }
}

/* Backdrops & Radial FAB System */
.modal-backdrop { background: rgba(11, 12, 16, 0.78); backdrop-filter: blur(6px); }
.fab-backdrop   { background: rgba(11, 12, 16, 0.56); backdrop-filter: blur(4px); opacity: 0; pointer-events: none; transition: opacity 0.24s ease; }
.fab-backdrop.is-open { opacity: 1; pointer-events: auto; }

.fab-main-btn {
  background: linear-gradient(145deg, #2a2f3d 0%, #1b1e26 100%);
  border: 1.5px solid rgba(226, 232, 240, 0.42);
  box-shadow: 0 8px 24px -4px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.06) inset, 0 0 16px rgba(226, 232, 240, 0.14);
  transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.2s ease, box-shadow 0.22s ease, background 0.22s ease, color 0.2s ease;
}
.fab-main-btn:hover {
  background: linear-gradient(145deg, #353b4d 0%, #242936 100%);
  border-color: rgba(248, 250, 252, 0.8);
  color: #ffffff;
  transform: scale(1.08);
  box-shadow: 0 10px 28px -4px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.12) inset, 0 0 22px rgba(226, 232, 240, 0.3);
}
.fab-main-btn:active { transform: scale(0.9); }
.fab-menu-root.is-open .fab-main-btn {
  background: linear-gradient(145deg, #f1f5f9 0%, #cbd5e1 100%);
  border-color: #ffffff;
  color: #13151a;
  box-shadow: 0 10px 28px -4px rgba(226, 232, 240, 0.36), 0 0 20px rgba(226, 232, 240, 0.28);
}
.fab-main-icon { transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease; }
.fab-icon-close { position: absolute; opacity: 0; transform: rotate(-90deg) scale(0.6); }
.fab-menu-root.is-open .fab-icon-menu  { opacity: 0; transform: rotate(90deg) scale(0.6); }
.fab-menu-root.is-open .fab-icon-close { opacity: 1; transform: rotate(0deg) scale(1); }

@keyframes fabRippleBurst {
  0% { transform: scale(0.85); opacity: 0.72; }
  100% { transform: scale(2.35); opacity: 0; }
}
.fab-ripple { pointer-events: none; border: 2px solid rgba(226, 232, 240, 0.72); opacity: 0; }
.fab-ripple.animate { animation: fabRippleBurst 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

.fab-item-btn {
  position: absolute; right: 3px; bottom: 3px; width: 44px; height: 44px; border-radius: 9999px;
  background: rgba(27, 30, 38, 0.96);
  border: 1.5px solid var(--fab-border, rgba(148, 163, 184, 0.35));
  color: var(--fab-color, #e2e8f0);
  box-shadow: 0 8px 20px -4px rgba(0, 0, 0, 0.62);
  transform: translate3d(0, 0, 0) scale(0.35);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.22s ease, box-shadow 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
}
.fab-menu-root.is-open .fab-item-btn {
  transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) scale(1);
  opacity: 1;
  pointer-events: auto;
  transition-delay: var(--fab-delay, 0ms);
}
.fab-menu-root.is-open .fab-item-btn:hover {
  z-index: 20;
  transition-delay: 0ms;
  transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) scale(1.14);
  background: var(--fab-active-bg, rgba(229, 153, 96, 0.2));
  border-color: var(--fab-color, #e59960);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.12), 0 10px 24px -4px rgba(0, 0, 0, 0.72), 0 0 20px var(--fab-glow, rgba(229, 153, 96, 0.48));
}
.fab-menu-root.is-open .fab-item-btn:active {
  transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) scale(0.9);
}

.tx-add-fab {
  background: linear-gradient(145deg, rgba(104, 211, 145, 0.22) 0%, rgba(27, 30, 38, 0.96) 100%);
  border: 1.5px solid rgba(104, 211, 145, 0.48);
  color: #68d391;
  box-shadow: 0 8px 24px -4px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(104, 211, 145, 0.08) inset, 0 0 18px rgba(104, 211, 145, 0.22);
  transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease, box-shadow 0.22s ease, background 0.22s ease, border-color 0.2s ease, color 0.2s ease;
}
.tx-add-fab:hover {
  background: linear-gradient(145deg, rgba(104, 211, 145, 0.34) 0%, rgba(35, 39, 50, 0.98) 100%);
  border-color: rgba(104, 211, 145, 0.85);
  color: #8ce3ad;
  transform: scale(1.08);
  box-shadow: 0 10px 28px -4px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(104, 211, 145, 0.16) inset, 0 0 24px rgba(104, 211, 145, 0.42);
}
.tx-add-fab:active { transform: scale(0.9); }
.tx-add-fab.fab-menu-open-hide { opacity: 0; transform: scale(0.72); pointer-events: none; }

/* 3-Zone Range Slider */
.budget-range-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 8px;
  border-radius: 9999px;
  cursor: pointer;
  outline: none;
  background: linear-gradient(
    90deg,
    var(--slider-color, #e59960) 0%,
    var(--slider-color, #e59960) var(--slider-pct, 0%),
    rgba(255, 255, 255, 0.11) var(--slider-pct, 0%),
    rgba(255, 255, 255, 0.11) var(--slider-avail-pct, var(--slider-pct, 0%)),
    #232732 var(--slider-avail-pct, var(--slider-pct, 0%)),
    #232732 100%
  );
  transition: filter 0.15s ease;
}
.budget-range-slider:hover { filter: brightness(1.08); }
.budget-range-slider:disabled { cursor: not-allowed; opacity: 0.45; }
.budget-range-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #16181d;
  border: 2.5px solid var(--slider-color, #e59960);
  box-shadow: 0 0 0 2px rgba(22, 24, 29, 0.7), 0 0 10px rgba(0, 0, 0, 0.55);
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.budget-range-slider:hover::-webkit-slider-thumb,
.budget-range-slider:focus-visible::-webkit-slider-thumb {
  transform: scale(1.12);
  box-shadow: 0 0 0 3px rgba(229, 153, 96, 0.25), 0 0 12px var(--slider-color, #e59960);
}
.budget-range-slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #16181d;
  border: 2.5px solid var(--slider-color, #e59960);
  box-shadow: 0 0 0 2px rgba(22, 24, 29, 0.7), 0 0 10px rgba(0, 0, 0, 0.55);
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.budget-range-slider::-moz-range-track {
  height: 8px;
  border-radius: 9999px;
  background: transparent;
}

/* Reduced Motion Guard */
@media (prefers-reduced-motion: reduce) {
  .kpi-card:hover,
  .init-reveal,
  .svg-draw-line,
  .combo-bar-anim,
  .donut-reveal,
  .threshold-bar-warn,
  .threshold-bar-crit,
  .threshold-row-warn,
  .threshold-row-crit,
  .risk-ping,
  .fab-ripple,
  .fab-item-btn,
  .fab-main-btn {
    animation: none !important;
    transform: none !important;
    filter: none;
    transition: none;
    opacity: 1 !important;
    stroke-dashoffset: 0 !important;
  }
}

/* Prevent iOS Safari / PWA Auto-Zoom on Compact Inputs */
@media (max-width: 1023px) {
  input,
  select,
  textarea {
    font-size: 16px !important;
  }
}
```
