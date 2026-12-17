---
name: slate-os-design-system
description: Applies the Slate OS dark dashboard design system—exact cool-slate color tokens, Inter + JetBrains Mono typography, restrained semantic badges, hover and drag micro-interactions, staggered CSS and Framer Motion animations, and modular dashboard component layouts—when designing, building, or restyling dark SaaS dashboards, analytics tools, or personal-finance web apps.
---

# Slate OS Design System Blueprint

A portable UI/UX blueprint for a **Dark Financial & SaaS OS** aesthetic: layered cool-slate surfaces, crisp `1px` borders with subtle top sheen, strict sans/monospace typographic pairing, muted-yet-legible semantic accents, tactile micro-interactions, and high-density responsive dashboard layouts.

For copy-pasteable starter stylesheets and React primitive scaffolds, read:
- [Starter Theme CSS](references/starter-css.md) — Complete Tailwind CSS v4 `@theme`, `:root` tokens, badge utilities, hover/drag rules, and keyframes.
- [Component Recipes](references/component-recipes.md) — Reusable TypeScript/React primitives (`CycleToggle`, `useCountUp`, `KpiCard`, `smoothCurvePath`, `RadialFab` math, `ModalShell`, `ToastStack`).

---

## 1. Design Philosophy & Visual Identity

1. **Dark-Only Precision (`color-scheme: dark`)**: Never use pure `#000000` backgrounds or harsh `#ffffff` borders. Depth comes from four tightly stepped cool-slate surfaces (`#13151a` → `#16181d` → `#1b1e26` → `#232732`) plus a `1px` top inner specular highlight (`rgba(255, 255, 255, 0.035)`).
2. **Restrained Semantic Color**: Chrome, typography, and structural containers remain neutral slate. Saturated accents appear strictly on data meaning (positive/negative, status badges, chart series, category icons, active controls, and primary CTAs).
3. **Dual-Voice Typography**: Human-readable titles and descriptions use **Inter Variable**; every numeric metric, date, badge, chart tick, breadcrumb, and micro-eyebrow uses **JetBrains Mono Variable** with `tabular-nums` so columns never jitter during updates or count-ups.
4. **Tactile Feedback Without Noise**: Cards respond with `1px` border brightening or `2px` lifts, linked charts and legend rows highlight bidirectionally, and alerts breathe gently (`1s–2s` sinusoidal glow) instead of flashing harshly.
5. **Reference Stack**: Tailwind CSS v4 (`@theme inline`), React, Framer Motion (layout spring pills & toast stacks), `lucide-react` / `24×24` outline SVGs (`strokeWidth` `1.85`–`2.2`, `strokeLinecap="round"`, `strokeLinejoin="round"`). Every token below is standard CSS and maps cleanly to any framework.

---

## 2. Color Palette & Semantic Tokens

### 2.1 Surface Hierarchy & Glass Layers

| Role | Token | Value | Usage |
| :--- | :--- | :--- | :--- |
| **Chrome** (deepest) | `--bg-chrome` / `--sidebar` / `--input` | `#13151a` | Left sidebar, slide-over drawers, floating chart tooltips, JSON code wells (`#0e1014` for code blocks) |
| **Canvas** (base) | `--bg-canvas` / `--background` | `#16181d` | Page background, recessed inner card wells, form inputs, table date-group headers, inactive filter chips |
| **Surface** (card) | `--bg-surface` / `--card` | `#1b1e26` | Primary `.saas-card` panels, dropdown menus, modal surfaces, disabled action controls |
| **Elevated** (active) | `--bg-elevated` / `--popover` | `#232732` | Hover states, active segmented pills, secondary buttons, progress tracks, scrollbar track contrast (`#2c3140` on nested button hover) |
| **Glass Header** | `--bg-glass` | `rgba(22, 24, 29, 0.78)` + `blur(12px)` | Sticky `62px` top header bar |
| **Modal Backdrop** | `.modal-backdrop` | `rgba(11, 12, 16, 0.78)` + `blur(6px)` | Modals and right slide-over drawers |
| **FAB Backdrop** | `.fab-backdrop` | `rgba(11, 12, 16, 0.56)` + `blur(4px)` | Radial menu overlay |

### 2.2 Borders, Dividers & Selection

| Role | Token | Value | Usage |
| :--- | :--- | :--- | :--- |
| **Subtle Border** | `--border-subtle` / `--border` | `#282c37` | Default card borders, section dividers, table lines, input outlines, chart gridlines |
| **Strong Border** | `--border-strong` | `#3a4050` | Card/input hover & focus borders, floating menus, tooltips, active secondary buttons |
| **Focus Ring** | `--ring` | `#e59960` (`outline-ring/50`) | Keyboard focus outlines |
| **Text Selection** | `::selection` | `#e5996059` | Highlighted text across the app |

### 2.3 Text Hierarchy

| Role | Token / Class | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **Highlight** | `text-white` | `#ffffff` | KPI numbers, page/section headings, active values, primary entity titles |
| **Primary** | `--text-primary` / `--foreground` | `#e2e8f0` | Body copy, transaction descriptions, tooltip labels |
| **Secondary** | `--text-secondary` / `--muted-foreground` | `#94a3b8` | Card titles, form labels, inactive nav links, secondary metadata (`#cbd5e1` for button text) |
| **Muted** | `--text-muted` | `#7c8ea6` | Timestamps, chart axis ticks, subtitles, uppercase micro-eyebrows, placeholders |
| **Dark on Accent** | `--primary-foreground` | `#1c140f` / `#13151a` | High-contrast dark text on `#e59960` primary buttons & selected date-range pills |

### 2.4 Core Accents & Semantic Meaning

| Accent | Token | Hex | Primary Semantic Usage |
| :--- | :--- | :--- | :--- |
| **Warm Orange** | `--accent-orange` / `--primary` | `#e59960` | Primary brand, primary CTA (`hover: #eda772`), active range pills, Goal reference line, "Edit"/"Today" actions |
| **Mint Green** | `--accent-green` / `--positive` | `#68d391` | Positive delta, Income curve, Cash Flow, Healthy status, Paid/Settled pills, Add-Transaction FAB |
| **Coral Red** | `--accent-red` / `--negative` | `#f07178` | Negative delta, Expense bars, Debt/Over-Limit alerts, Critical status, Delete actions |
| **Soft Amber** | `--accent-amber` | `#ecc46b` | Warning / Over-Goal state, Pending status, Today vertical timeline line, Billing nav accent |
| **Sky Blue** | `--accent-blue` | `#76b9f0` | Info / Links / Active filter highlight, After-Statement credit cycle, Avg Pace curve, Transactions nav accent |
| **Soft Purple** | `--accent-purple` | `#a78bfa` | Dashboard nav accent, Monthly Saving KPI badge, Borrow windows, Card Collecting category |
| **Bright Cyan** | `--accent-cyan` | `#56d4c8` | Investment KPI badge, FPS/Transfer badge, Transport category, Dev-mode indicator |
| **Rose Pink** | `--accent-pink` | `#e879a8` | Entertainment category, Avatar ring midpoint |
| **Extended** | Indigo / Emerald / Gold / Amber-Red | `#818cf8` / `#34d399` / `#f5c542` / `#f07562` | Tax (`#818cf8`), Investments/IBKR (`#34d399`), Loans/Borrow (`#f5c542`), Gambling (`#f07562`) |

### 2.5 Translucent Badge Formula (`.badge-*`)

Every status pill, category icon well, KPI icon box, and timeline event chip follows the same glass-tint recipe: **12% translucent fill, 28% border, 100% foreground text** (with slightly higher opacity on Indigo, Gold, and Amber-Red for legibility).

| Class | Background | Border (`1px solid`) | Text |
| :--- | :--- | :--- | :--- |
| `.badge-orange` | `rgba(229, 153, 96, 0.12)` | `rgba(229, 153, 96, 0.28)` | `#e59960` |
| `.badge-green` | `rgba(104, 211, 145, 0.12)` | `rgba(104, 211, 145, 0.28)` | `#68d391` |
| `.badge-blue` | `rgba(118, 185, 240, 0.12)` | `rgba(118, 185, 240, 0.28)` | `#76b9f0` |
| `.badge-purple` | `rgba(167, 139, 250, 0.12)` | `rgba(167, 139, 250, 0.28)` | `#a78bfa` |
| `.badge-red` | `rgba(240, 113, 120, 0.12)` | `rgba(240, 113, 120, 0.28)` | `#f07178` |
| `.badge-amber` | `rgba(236, 196, 107, 0.12)` | `rgba(236, 196, 107, 0.28)` | `#ecc46b` |
| `.badge-cyan` | `rgba(86, 212, 200, 0.12)` | `rgba(86, 212, 200, 0.28)` | `#56d4c8` |
| `.badge-pink` | `rgba(232, 121, 168, 0.12)` | `rgba(232, 121, 168, 0.28)` | `#e879a8` |
| `.badge-indigo` | `rgba(129, 140, 248, 0.13)` | `rgba(129, 140, 248, 0.30)` | `#818cf8` |
| `.badge-emerald` | `rgba(52, 211, 153, 0.12)` | `rgba(52, 211, 153, 0.28)` | `#34d399` |
| `.badge-gold` | `rgba(245, 197, 66, 0.16)` | `rgba(245, 197, 66, 0.44)` | `#f5c542` |
| `.badge-slate` | `rgba(148, 163, 184, 0.12)` | `rgba(148, 163, 184, 0.28)` | `#94a3b8` |
| `.badge-amber-red` | `rgba(240, 117, 98, 0.14)` | `rgba(240, 117, 98, 0.34)` | `#f07562` |

### 2.6 Gradients & Special Shading

- **Profile Avatar Ring (`.op-avatar-ring`)**: `linear-gradient(45deg, #f09365 0%, #e879a8 50%, #a78bfa 100%)` with `2px` padding wrapping a `#16181d` circular inner badge (`#ffffff` bold initials, `-0.02em` tracking).
- **Threshold Progress Bars**:
  - Healthy (`.threshold-bar-ok`): `linear-gradient(90deg, #49a66e 0%, #5ec286 100%)`
  - Warning (`.threshold-bar-warn`): `linear-gradient(90deg, #b88c3b 0%, #ecc46b 100%)`
  - Critical (`.threshold-bar-crit`): `linear-gradient(90deg, #d8535d 0%, #f07178 100%)`
- **Chart SVG Gradients**:
  - Expense Bar Fill: vertical `#f07178` from `0.88` (top) to `0.28` (bottom).
  - Income Area Fill: vertical `#68d391` from `0.22` (top) to `0.00` (bottom).
  - Projection Confidence Band: vertical `#68d391` `0.14` (Goal top) to `#ecc46b` `0.04` (Limit bottom).
- **Floating Action Orbs**:
  - Menu FAB (closed): `linear-gradient(145deg, #2a2f3d 0%, #1b1e26 100%)`, border `1.5px solid rgba(226, 232, 240, 0.42)`.
  - Menu FAB (open): inverted metallic light `linear-gradient(145deg, #f1f5f9 0%, #cbd5e1 100%)`, `#ffffff` border, `#13151a` icon.
  - Add-Action FAB: `linear-gradient(145deg, rgba(104, 211, 145, 0.22) 0%, rgba(27, 30, 38, 0.96) 100%)`, border `1.5px solid rgba(104, 211, 145, 0.48)`, icon `#68d391`.
- **Timeline Cycle Phase Shading** (each cell also carries a `2px` top inset strip):
  - Past Statement (dead grey): fill `rgba(82, 88, 102, 0.22)`, top inset `rgba(100, 116, 139, 0.28)`
  - Before Statement (active due): fill `rgba(240, 113, 120, 0.065)`, top inset `rgba(240, 113, 120, 0.24)`
  - After Statement (new cycle): fill `rgba(118, 185, 240, 0.075)`, top inset `rgba(118, 185, 240, 0.28)`
  - Next Statement (future): fill `rgba(104, 211, 145, 0.075)`, top inset `rgba(104, 211, 145, 0.28)`
  - Today Highlight: fill `rgba(236, 196, 107, 0.14)`

### 2.7 Categorical Data Palette (Donut / Treemap / Tag Cycles)

Assign distinct pastel-saturated slots across categories so adjacent donut slices and treemap tiles stay visually separated without neon glare:

| Slot | Hex | Badge Class | Example Domain |
| :--- | :--- | :--- | :--- |
| 1 | `#e59960` | `.badge-orange` | Home / Housing |
| 2 | `#f07178` | `.badge-red` | Food / Dining |
| 3 | `#76b9f0` | `.badge-blue` | Travel |
| 4 | `#a78bfa` | `.badge-purple` | Hobbies / Collectibles |
| 5 | `#56d4c8` | `.badge-cyan` | Transport |
| 6 | `#e879a8` | `.badge-pink` | Entertainment |
| 7 | `#ecc46b` | `.badge-amber` | Bills / Utilities |
| 8 | `#f07562` | `.badge-amber-red` | Discretionary / Speculative |
| 9 | `#818cf8` | `.badge-indigo` | Tax / Compliance |
| 10 | `#94a3b8` | `.badge-slate` | Others / Uncategorized |
| System | `#68d391` / `#34d399` / `#f5c542` | `.badge-green` / `.badge-emerald` / `.badge-gold` | Income / Investments / Loans |

---

## 3. Typography & Numeric Precision

### 3.1 Font Stack

```css
--font-sans: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, sans-serif;
--font-mono: "JetBrains Mono Variable", ui-monospace, monospace;
```

Install via `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` (or equivalent self-hosted WOFF2 variable fonts). Enable font smoothing (`antialiased`) on `body`.

### 3.2 Type Scale

| Element | Family | Size (Mobile → Desktop) | Weight | Tracking / Leading | Color |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **KPI Hero Value** | Mono | `18px` → `24px` (`sm`) → `26px` (`lg`) | `600` | `tracking-tight`, `leading-none`, `tabular-nums` | `#ffffff` (or semantic green/red) |
| **Auth / Page Hero** | Sans | `20px` (`text-xl`) | `600` | `tracking-tight` | `#ffffff` |
| **Card / Section Title** | Sans | `14px` (`text-sm`) or `16px` (`text-base`) | `600` | `tracking-tight` | `#ffffff` |
| **Sub-Card Entity Title** | Sans | `15px` (`text-[15px]`) | `600` | `tracking-tight` | `#ffffff` |
| **Header Bar Title** | Sans | `14px` → `15px` | `600` | `tracking-tight` | `#ffffff` |
| **Body / List Row Title** | Sans | `12px`–`13px` | `500` | `leading-snug` | `#e2e8f0` / `#ffffff` |
| **KPI / Form Labels** | Sans | `11px` → `12px` | `500` | default | `#94a3b8` |
| **Table / Card Numeric** | Mono | `11px`–`14px` | `600`–`700` | `tabular-nums`, `whitespace-nowrap` | `#ffffff` / semantic |
| **Badges / Filter Pills** | Mono | `10px`–`11px` | `500`–`600` | `tabular-nums` | badge color |
| **Chart Ticks & Captions** | Mono | `10px` → `11px` | `400` | `leading-none`, `tabular-nums` | `#64748b` |
| **Uppercase Eyebrows** | Mono | `9px`–`10px` | `600` | `uppercase`, `tracking-wider` / `tracking-widest` | `#64748b` / `#94a3b8` |

### 3.3 Mandatory Numeric & Input Rules

- **Always apply `tabular-nums`** (`font-variant-numeric: tabular-nums`) on KPI counters, tables, percentage pills, chart tooltips, calendar metrics, and countdowns.
- **Explicit Sign Convention**: Prefix positive deltas/inflows with `+` (green) and negative outflows with `-` (red); use `▲` / `▼` arrows inside delta pills.
- **iOS Auto-Zoom Prevention**: Enforce `font-size: 16px !important` on `input, select, textarea` at `@media (max-width: 1023px)` so mobile browsers never zoom when focusing compact dark inputs.
- **Dark Autofill Override**: Keep `input:-webkit-autofill` text `#ffffff` with `transition: background-color 9999s ease-out` so browser yellow/blue autofill plates never break the dark theme.

---

## 4. Surfaces, Radii, Spacing & Scrollbars

- **Primary Card (`.saas-card`)**:
  ```css
  background-color: #1b1e26;
  border: 1px solid #282c37;
  border-radius: 12px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035), 0 6px 24px -8px rgba(0, 0, 0, 0.42);
  ```
- **Nested Wells**: Inside a `.saas-card` (`#1b1e26`), drop back down one surface tier to `bg-canvas` (`#16181d` or `bg-canvas/85`) with `rounded-xl` (`12px`) or `rounded-lg` (`8px`) and `border border-subtle` for summary boxes, category rows, calendar cells, and form fields.
- **Radius Scale**: `--radius: 0.75rem` (`12px` cards/modals), `8px` (`rounded-lg` inputs, buttons, icon boxes, dropdown options), `6px` (`rounded-md` compact badges), `9999px` (pills, status dots, progress tracks, circular FABs).
- **Page Spacing Rhythm**: Main content wrapper is `mx-auto w-full max-w-[1540px] flex-1 space-y-5 p-4 pb-24 sm:p-6 lg:pb-6`. Card padding is `p-3.5 sm:p-5` (dense charts/KPIs) or `p-4 sm:p-5` (standard sections). Section headers always close with `border-b border-subtle pb-3.5` (or `pb-4`).
- **Scrollbars**: `6px` width/height, `#16181d` track, `#282c37` pill thumb (`999px` radius), brightening to `#3a4050` on hover.

---

## 5. Hover, Active, Focus & Drag Interaction Specs

| Component | Hover / Active / Focus Behavior | Timing & Easing |
| :--- | :--- | :--- |
| **Standard `.saas-card`** | Border brightens `#282c37` → `#3a4050`. | `0.2s ease` |
| **`.kpi-card`** | Border → `#3a4050`, vertical lift `translateY(-2px)`. | `0.22s cubic-bezier(0.22, 1, 0.36, 1)` |
| **`.billing-card-item`** | Lifts `translateY(-2px)`, fill warms to `rgba(35,39,50,0.72)`, deeper shadow + `0.05` top sheen. Reveals `.billing-card-edit-hint` (`opacity 0→1`, `translateX(-4px→0)`). Click-to-edit waits `180ms` and cancels if cursor moved `>4px` or text is selected (`user-select: text`). | `0.2s cubic-bezier(0.22, 1, 0.36, 1)` |
| **`.pie-leg-row` (Category Card)** | Slides right `translateX(4px)`, `bg: rgba(35,39,50,0.96)`, `border-left` (`3px`) switches from `transparent` to `var(--cat-color)`, icon box `.cat-icon-badge` springs to `scale(1.07)`, inline hint (`select` / `open →`) fades & slides in. Selected state locks `--cat-color` `1px` outer ring. `:active` presses to `translateX(2px) scale(0.985)`. | Row `0.22s decel`, Icon `0.22s spring` |
| **Category Drag Reorder** | Pointer-event drag (`6px` threshold; immediate on `.cat-grip`). Dragged card `.cat-dragging`: `opacity: 0.48`, `scale(0.97)`, `#e59960` border + `2px rgba(229,153,96,0.55)` ring. Drop target `.cat-drag-over`: `#e59960` border + `0 0 0 2px rgba(229,153,96,0.32)` glow. | `0.18s–0.22s` |
| **Donut Slice (`.pie-slice`)** | Hovered/selected slice translates `7.5px` radially along angle bisector (`--tx`, `--ty`), `fillOpacity` rises `0.26 → 0.46`, `drop-shadow(0 0 8px ${color}66)`. Non-focused slices dim to `opacity: 0.42`. Syncs bidirectionally with legend cards. | `0.28s spring` transform, `0.2s ease` opacity |
| **Calendar Heatmap Cell** | Background & border opacity scale non-linearly: `intensity = (val / max)^0.78`. Expense uses red (`bgAlpha: 0.08 + i*0.60`), Income uses green (`bgAlpha: 0.08 + i*0.56`). Above `i >= 0.45`, adds `0 0 12px` outer + inset glow. Hover applies `brightness-110`; selected locks `ring-1 ring-white/80`. | `transition-all` |
| **Primary CTA Button** | Solid `#e59960` fill, `#13151a` semibold text → hover `#eda772`. Disabled switches to `border-subtle bg-surface text-[#64748b] cursor-not-allowed`. | `transition-colors` |
| **Secondary / Filter Controls** | `border-subtle bg-elevated text-[#cbd5e1]` → hover `border-strong text-white`. Active filter dropdowns highlight with `border-accent-blue/40 bg-elevated/70 font-semibold text-accent-blue`. | `transition-colors` |
| **Radial Menu FAB & Orbs** | `.fab-main-btn` & `.tx-add-fab`: hover `scale(1.08)` + soft outer glow; active `scale(0.9)`. Menu icon rotates `90deg` out while close `×` rotates `-90deg → 0deg` in. Opening triggers a `0.52s` `.fab-ripple` expanding ring (`scale 0.85 → 2.35`). Radial `.fab-item-btn` nodes hover to `scale(1.14)` (`transition-delay: 0ms`) with per-route `--fab-color` & `--fab-glow`. | `0.24s–0.32s spring` |
| **3-Zone Range Slider** | `.budget-range-slider` renders a single `8px` pill track with 3 gradient segments (selected `--slider-color`, available `rgba(255,255,255,0.11)`, locked `#232732`). `16px` `#16181d` thumb with `2.5px` colored border scales to `1.12` + glow on hover/focus-visible. | `0.14s ease` |
| **Disabled Action Explanation** | Wrap disabled buttons in a portal `DisabledPreviewTooltip` (`z-[60]`, `224px` wide, `bg-surface border-strong shadow-2xl`) triggered on mouse enter or keyboard focus, showing an amber dot heading + bulleted reasons. | Instant collision-aware portal |

---

## 6. Motion & Animation System

### 6.1 Easing Curves

- **Smooth Decel** (entries, cards, bars, lines): `cubic-bezier(0.22, 1, 0.36, 1)`
- **Expo Out** (`--ease-out-expo`): `cubic-bezier(0.16, 1, 0.3, 1)`
- **Playful Spring** (`--ease-spring`, FABs, donut pop, icon scale): `cubic-bezier(0.34, 1.56, 0.64, 1)`
- **Breathing Sine** (threshold glow loops): `cubic-bezier(0.37, 0, 0.63, 1)`

### 6.2 Page Entry Stagger Schedule (`.init-reveal`)

Every top-level dashboard section uses `.init-reveal` (`opacity: 0; animation: cardCascadeIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards`, transitioning from `translateY(14px) scale(0.992)` to `0 / 1`):

| Order | Section | Inline `animationDelay` |
| :--- | :--- | :--- |
| 1 | Top Alert / Health Banner | `0.04s` |
| 2 | KPI Cards (`index = 0..5`) | `0.08s + index * 0.05s` (`0.08s` → `0.33s`) |
| 3 | Primary Combo Chart | `0.38s` |
| 4 | Category Breakdown & Goals | `0.42s` |
| 5 | Savings & Expense Projection | `0.48s` |
| 6 | Financial Calendar | `0.54s` |

### 6.3 Chart & Numeric Reveal Animations

- **Numeric Count-Up (`useCountUp`)**: Animates KPI values via `requestAnimationFrame` over `760ms` with cubic ease-out `1 - (1 - t)^3`. Snap immediately when reduced motion is preferred.
- **Bar Rise (`.combo-bar-anim`)**: `scaleY(0) opacity(0.25) → scaleY(1) opacity(1)` from `transform-origin: bottom center` (`transform-box: fill-box`), `0.62s`, staggered by `index * 30ms`.
- **Line Draw (`.svg-draw-line`)**: `stroke-dasharray: 1500; stroke-dashoffset: 1500 → 0` over `1.1s`.
- **Donut Spin Reveal (`.donut-reveal`)**: `opacity: 0; rotate(-40deg) scale(0.92) → 1 / 0deg / 1` over `0.7s`.

### 6.4 Ambient Threshold & Status Pulses

- **Warning Breathe (`.threshold-row-warn`, `.threshold-bar-warn`)**: `3.4s` infinite amber border (`rgba(236,196,107, 0.24 ↔ 0.48)`) and soft outer+inset glow pulse.
- **Critical Breathe (`.threshold-row-crit`, `.threshold-bar-crit`)**: `2.2s` infinite red border (`rgba(240,113,120, 0.28 ↔ 0.56)`) and stronger outer+inset glow pulse.
- **Combined Entrance + Breathe**: Use compound selectors `.init-reveal.threshold-row-warn` / `.init-reveal.threshold-row-crit` with dual comma-separated animations so the breathe loop does not cancel the initial `cardCascadeIn`.
- **Status Beacon (`.risk-ping`)**: `1.6s cubic-bezier(0, 0, 0.2, 1) infinite`, scaling a halo span from `1 → 2.2` as opacity fades to `0` (active strictly on critical states).

### 6.5 Framer Motion Spring Presets

- **Segmented Pill (`CycleToggle`)**: Active background pill uses `<motion.span layoutId={id} />` with `{ type: "spring", stiffness: 520, damping: 36, mass: 0.7 }`.
- **Toast Stack (`Toasts`)**: `<AnimatePresence initial={false}>` slide from `x: 48, scale: 0.96, opacity: 0` → `0 / 1 / 1` with `{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }`; exit `x: 32, scale: 0.96, opacity: 0` (`0.18s`). Auto-dismiss after `5000ms`, pausing timer while hovered.
- **Portal Dropdown (`FilterDropdown`)**: Enters `y: openTop ? 4 : -4, scale: 0.98, opacity: 0` → `0 / 1 / 1` over `0.14s easeOut`.

### 6.6 Reduced Motion Accessibility

Always include a `@media (prefers-reduced-motion: reduce)` block disabling all CSS keyframe animations, transforms, and stroke-dashoffset draws (`opacity: 1 !important; stroke-dashoffset: 0 !important; animation: none !important;`), and branch Framer Motion transitions with `useReducedMotion()`.

---

## 7. Dashboard & Component Layout Blueprints

### 7.1 AppShell, Collapsible Sidebar & Glass Header

```
┌──────────┬──────────────────────────────────────────────────────────┐
│ Sidebar  │ Sticky Glass Header (h-[62px], .glass-header)            │
│ bg-chrome│ [☰] Page Title  ·  [● HEALTHY]  [👁] [↩ Undo]  (Avatar) │
│ 68px /   ├──────────────────────────────────────────────────────────┤
│ 240px    │ Main Canvas (bg-canvas, max-w-[1540px], p-4 sm:p-6)      │
│          │   space-y-5 sections ...                                 │
│ [Nav 1]  │                                                          │
│ [Nav 2]  │                                         [↑]  (scroll)    │
│ [Nav 3]  │                                         [+]  (add tx)    │
│ ──────── │                                         [☰]  (radial)    │
│ Net Mix  │                                                          │
└──────────┴──────────────────────────────────────────────────────────┘
```

- **Sidebar (`bg-chrome border-r border-subtle`)**: Desktop sticky rail toggling between `68px` (icon-only + centered `32px` BrandMark) and `240px` (`transition-[width] duration-200`). Mobile `< lg` uses a `240px` fixed slide-over drawer with `.modal-backdrop`.
- **Active Nav Row**: `bg-elevated text-white` with a `3px` flush-left vertical bar (`rounded-r-full`) colored to the route's accent (Purple Dashboard, Blue Transactions, Amber Billing, Green Investment, Orange Settings), plus an optional pending-count pill badge (`bg-accent-red`).
- **Bottom Sidebar Summary Card**: Recessed `bg-surface/80 border-subtle rounded-xl p-3` showing Net Balance + a `6px` 3-segment proportional bar (Green Cash / Cyan Investment / Red Debt) that triggers a `240px` portal hover breakdown card (`bg-chrome/95 backdrop-blur-md`).
- **Glass Header (`h-[62px] sticky top-0 z-20`)**: Left hamburger + page title; right status badge (`badge-green` / `badge-red` with `.risk-ping` dot), privacy eye toggle (`bg-elevated`), Undo trigger, and `36px` `GradientAvatar`.

### 7.2 Health / Reminder Status Banner

Full-width rounded-xl (`12px`) bar above the KPI grid (`px-3.5 py-2.5 sm:px-4`), tinted by state:
- Critical: `border-accent-red/40 bg-accent-red/[0.07]`
- Warning: `border-accent-amber/40 bg-accent-amber/[0.07]`
- Healthy: `border-accent-green/30 bg-accent-green/[0.06]`
- Layout: `flex flex-wrap items-center justify-between gap-2.5` — Left: `8px` status dot + crisp single-line summary (`text-xs text-[#e2e8f0]`). Right: `1px` vertical divider on desktop + mono pill links (`font-mono text-[11px]`).

### 7.3 KPI Metric Grid

- **Grid**: `grid grid-cols-2 items-stretch gap-3 sm:gap-4 lg:grid-cols-3` (6 cards in 2×3 mobile / 3×2 desktop).
- **Card Anatomy**: `.saas-card.kpi-card flex h-full min-h-[126px] sm:min-h-[138px] flex-col justify-between p-3.5 sm:p-5`.
  1. **Top Row**: Truncated secondary label (`11px–12px text-[#94a3b8]`) + right-aligned `28px`/`32px` rounded-lg `.badge-*` icon box.
  2. **Middle**: `CountUp` hero mono metric (`18px → 26px font-semibold leading-none tracking-tight`).
  3. **Footer Row**: Compact contextual comparison—either a mono target/MTD label + semantic delta pill (`▲ +12.4%` / `▼ -4.2%`), or delta pill + muted horizon label (`30d`).

### 7.4 Monthly Combo Chart (Bars + Smooth Curve + Forecast Overlay)

- **Header**: Split `flex-col lg:flex-row lg:items-center justify-between border-b border-subtle pb-4`. Left: `14px` white title + inline dashed-line legend (`Goal`, `Limit`, `Forecast`, `font-mono text-[10px] text-[#94a3b8]`). Right: `CycleToggle` (`YTD` / `All Time`) + two toggleable series pills (`Expense` coral square / `Income` green line).
- **Plot Geometry**: Left Y-axis rail (`w-8 sm:w-11 h-[215px]`) + responsive SVG (`viewBox="0 0 1000 215"`, `preserveAspectRatio="none"`).
  - Horizontal `#282c37` dashed gridlines (`strokeDasharray="3 3"`), plus horizontal dashed Goal (`#e59960`) and Limit (`#f07178`) lines.
  - Coral Red gradient expense bars (`barW = clamp(14, slotW * 0.42, 34)`, `rx="4"`), with an overlapping dashed outline bar on the current month for EOM pace and dashed bars for `+2M` forecast months.
  - Smooth Catmull-Rom cubic Bezier income spline (`#68d391`, `2.5px`) with area fill gradient, transitioning to a dashed green forecast continuation; hollow `#16181d`-filled data nodes (`r="3.5"`).
  - Click any historical bar to sync-filter the Category Breakdown month; selected month bar gains an amber/orange outline.
- **Hover-Only Tooltip**: Transparent full-plot hit `<rect>` + vertical `#3a4050` dashed crosshair + floating glass card (`bg-chrome/95 border-strong rounded-xl p-3 shadow-2xl backdrop-blur-md`, `pointer-events-none`) that disappears immediately on `onMouseLeave`.

### 7.5 Category Breakdown & 3-Row Goal Cards (12-Col Split)

- **Header**: Left title; Right compact control strip: `Expense`/`Income` `CycleToggle`, `Donut`/`Treemap` `CycleToggle`, month stepper (`‹ Dec 2026 ›` + always-visible `Now` button), `Goals` modal trigger, and Edit/Reorder toggle (`SquarePen` / `Check`).
- **Body**: `grid grid-cols-1 gap-5 lg:grid-cols-12`.
  - **Left Column (`lg:col-span-4`)**: Centered interactive visualization (`220×220` Donut SVG with center readout showing active slice or month total, OR squarified Treemap with proportional glass tiles) stacked above a recessed `bg-canvas/85 border-subtle rounded-xl p-3` **Month Summary** table (`Month Total` + status pill, `Target`, `Max Cap`, `Est. EOM Pace`).
  - **Right Column (`lg:col-span-8`)**: `grid grid-cols-1 gap-3 md:grid-cols-2` of `.pie-leg-row` cards (`bg-canvas/85 rounded-xl border p-3`):
    1. **Row 1**: `[Drag Grip & Eye in Edit Mode]` + `28px` `.cat-icon-badge` + Category Name + status icon/Fixed chip + hover hint (`select`/`open →`) | Right: ratio `%` badge + bold mono amount.
    2. **Row 2**: `6px` `rounded-full bg-elevated` progress track with `.threshold-bar-*` fill + `2px` crisp white vertical notch (`bg-white/80`) marking the Goal point inside the Max Limit bar.
    3. **Row 3**: `font-mono text-[10px] flex-wrap justify-between` — Left: remaining/over-limit status + green rollover note (wraps cleanly, never clipped); Right: `Goal $X · Max $Y` (or `Est. $X` for Fixed).
  - **Two-Step Drill-Down**: First click locks selection; second click navigates to filtered Transactions while saving scroll/UI state for exact return restoration.

### 7.6 Multi-Scenario Savings Projection

- **Header**: Icon (`TrendingUp` green) + title/subtitle | Right: `3M / 6M / 12M` `CycleToggle`, `New Savings / Cash Balance` `CycleToggle`, and `Adjust Plan` button.
- **KPI Summary Strip**: `grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3` recessed `bg-canvas/85 border-subtle rounded-xl p-3` cards (Projected Expense + Pace badge, Projected Saving + Rate badge, Horizon Forecast + `vs avg` delta badge).
- **Multi-Line SVG (`1000×210`)**: Shaded Goal-to-Limit band, solid `#68d391` Goal curve (`2.6px`, `.svg-draw-line`) with nodes, dashed `#76b9f0` Avg Pace (`1.9px`), dashed `#ecc46b` (or `#f07178` if negative) Limit Cap (`2px`), optional red zero-line if negative, touch/mouse scrub crosshair + floating glass tooltip.
- **Footer**: Inline line-style legend on left; clickable semantic lever chips (`badge-red`/`amber`/`green`) on right that open the Budget Modal focused on that category.

### 7.7 Heatmap Financial Calendar + Day Inspector

- **Header**: Title + mono month stepper (`‹ Month Year ›`) + orange `Today` button.
- **Grid**: 7-column weekday header (`10px uppercase tracking-wider text-[#64748b]`) + 7-column day grid (`gap-1 sm:gap-1.5`). Leading/trailing empty slots use `border-subtle/25 bg-canvas/35`. Each day cell (`h-14 sm:h-[70px] rounded-lg border p-1.5 sm:p-2`) displays day number + optional `#1`/`#2`/`#3` top-spend micro-badge (`bg-chrome/85 border-accent-red`) at top, and compact mono amount (`-1.2k` / `+58k`) at bottom.
- **Day Inspector Footer (`border-t border-subtle pt-3`)**: Selected date + Expense/Income summary badge + `View in Transactions →` blue link, followed by clickable `bg-canvas border-subtle rounded-lg` rows (category badge, description, meta, signed mono amount) and scheduled dot events.

### 7.8 Multi-Lane Horizontal Timeline + Coming Events Feed

- **Header**: Title + `Regular` config button + `Today` button (triggers smooth horizontal scroll `behavior: "smooth"` centering the Today line).
- **Horizontal Grid**: Sticky left `Account` column (`76px` mobile / `104px` desktop, `bg-surface/95 border-r border-subtle z-20`) + variable-width day columns (`20px`/`28px` empty days, `68px`/`86px` event days, `border-l border-subtle/75`, month header dividers `border-subtle/80`).
  - Phase shading fills each card lane with `2px` top inset indicators and vertical `1.5px` dashed cut dividers.
  - Event pills (`Due` red, `Next Due` blue, `Paid` green, `Borrow` purple) fill each event cell vertically (`top-1.5 bottom-1.5 rounded-lg font-mono`).
  - Full-height `2px` glowing vertical markers overlay the grid: Today (`bg-accent-amber`), Income (`bg-accent-green`), Paid (`bg-accent-green/80`), and Regular Expenses (`bg-accent-red`).
- **Coming Events Feed (`border-t border-subtle pt-3.5`)**: Vertical `<ol>` grouped by date: right-aligned `74px`/`92px` date & countdown column → `10px` status node dot (`ring-4` amber today / orange ≤3d / slate later) with `1px bg-subtle` connecting stem → stacked event cards (`bg-canvas/70 border-subtle/80 rounded-lg px-3 py-2`) showing uppercase badge, clean description (no redundant payment method suffix), and right-aligned signed mono amount.

### 7.9 Account / Billing Cards & Cash Pool Cards

- **Grid**: `grid-cols-1 md:grid-cols-2 gap-4 items-start` inside a parent `.saas-card`.
- **Card Anatomy (`bg-canvas border-subtle rounded-xl p-4 sm:p-5 space-y-3.5`)**:
  1. **Header**: Title (`15px font-semibold text-white`) + badge or hover-reveal orange `Edit` hint | Right: action buttons (`Borrow`/`Pay Due` or `Edit` button).
  2. **Primary Metric + Track**: Countdown pill / Hero balance + total vs limit or `% share`, above a `6px`–`8px` rounded-full progress track (`bg-elevated`, supports dual-color split segments with `gap-0.5`).
  3. **2-Col Stat Strip (Billing)**: `grid-cols-2 divide-x divide-subtle/80 rounded-lg border-subtle/75 bg-surface/70` showing Before/After Statement splits with colored `6px` indicator dots.
  4. **Collapsible Activity Accordion**: Recessed `bg-surface/50 border-subtle/75 rounded-lg` toggle with rotating `ChevronDown` (`duration-150`) expanding a `max-h-64 overflow-y-auto` dense 3-column grid (`date | description | signed mono amount`).

### 7.10 Ledger List, Multi-Filter Toolbar & Slide-Over Drawer

- **Toolbar Stack (strict order)**:
  1. **Header Row**: Title + Period `CycleToggle` (`All`/`MTD`/`YTD`) + Date-Range calendar popover (`276px`, orange range start/end + `bg-accent-orange/20` span + blue entry dots) + contextual `Back to Dashboard` button.
  2. **Secondary Filters Row**: Flow `CycleToggle`, Status `CycleToggle`, Payment Method `FilterDropdown`, Clear-Filters icon button (`FilterX`) | Right: `Showing X of Y entries` + net signed total.
  3. **Category Icon Grid**: `grid-cols-6 sm:flex sm:flex-wrap gap-1.5` square icon toggles (`h-9 sm:h-8 sm:w-8`). Selecting a category highlights with `meta.badge ring-1 ring-white/75 scale-105` and auto-switches period to `All`.
  4. **Compact Search Bar** (positioned **below** category icons): `w-full sm:max-w-sm`, `bg-canvas border-subtle rounded-lg py-1.5 pl-8 pr-3 text-[11px] placeholder:text-[11px]`.
- **Responsive Ledger**: Mobile `< md` renders date-grouped rounded-xl card stacks (`bg-canvas` with `bg-surface/80` date header + count pill + daily net); Desktop `>= md` renders a full-width border-collapse table with date header rows and hoverable `ledger-row` rows (`hover:bg-elevated/60`) with inline delete/copy icon actions. Infinite scroll via `IntersectionObserver` (`rootMargin: "240px 0px"`).
- **Right Slide-Over Drawer**: Global `AppShell` overlay (`fixed top-0 right-0 z-50 h-screen w-full max-w-md bg-chrome border-l border-subtle p-5 transition-transform duration-200`), featuring status/category pills, 3-card `bg-surface` stat strip, a syntax-highlighted JSON payload viewer on `#0e1014` (`accent-blue` keys, `accent-green` strings, `accent-orange` numbers, `accent-purple` booleans), and `Close Drawer` + `Edit Transaction` footer actions.

### 7.11 Modals, Portal Dropdowns & Toast Stack

- **Modal**: Portaled to `document.body` inside `.modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4`. Inner shell: `.saas-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5`. Header has title + mono subtitle + `✕`; footer has optional left `badge-red` Delete button and right `Cancel` (`bg-elevated`) + primary `#e59960` Submit CTA. Use `useBackdropClose` (pointer-down **and** pointer-up on backdrop) so dragging text selection outside never accidentally closes the modal.
- **Portal Dropdown (`FilterDropdown`)**: Portaled `fixed z-[60] rounded-xl border-strong bg-surface p-1 shadow-2xl` with automatic top/bottom flip, viewport clamping (`12px` margin), keyboard arrow/Home/End/Escape navigation, and `650ms` typeahead buffer.
- **Toast Stack**: Fixed `top-[74px] right-5 z-[70]` (clears the `62px` sticky header) stack of cards (`bg-surface/95 border-strong backdrop-blur-md shadow-2xl`) with semantic badge, title/message, optional `Undo` button, and dismiss `✕` (`AnimatePresence` exit).

### 7.12 Floating Radial Menu FAB & Stacked Action Orbs

Fixed bottom-right utility cluster (`right-5 bottom-5`):
- **Main Menu FAB (`lg:hidden`)**: `50×50px` circular `.fab-main-btn` on mobile/tablet (hidden on `lg+` where the sticky Sidebar is visible). Clicking opens a `90°` quarter-circle fan (`radius = 124px`, angles `0°` to `90°` pointing up-left, `30ms` stagger per item) of `44×44px` `.fab-item-btn` route orbs, each tinted to its route's accent color.
- **Stacked Utility Orbs** (automatically hidden via `.fab-menu-open-hide` when mobile radial menu opens):
  - **Add Action FAB** (`bottom-[82px] lg:bottom-5`): Global `50×50px` `.tx-add-fab` green-tinted orb for quick entry across all routes.
  - **Back-to-Top Orb** (`bottom-[144px] lg:bottom-[82px]`): `44×44px` glass button revealed once `window.scrollY > 240`.

### 7.13 Centered Auth / Login Card

`min-h-screen flex items-center justify-center bg-canvas p-4 sm:p-6` wrapping a single `.saas-card.init-reveal max-w-md w-full p-6 sm:p-8`:
- Brand row (`52×52px` `rounded-[13px]` BrandMark + title + mono version chip + uppercase subtitle + optional mode pill).
- Form stack (`space-y-4`) with `bg-canvas border-subtle rounded-lg px-3.5 py-2.5` inputs, an informational `bg-canvas border-subtle rounded-xl p-3` callout with status dot, full-width primary `#e59960` CTA with `→` arrow, and subtle mono timezone/footer strip.

---

## 8. Implementation & Verification Checklist

When applying this design system to a new project:

1. **Bootstrap tokens first**: Copy the `@theme inline`, `:root, .dark` variables, `.saas-card`, `.badge-*`, scrollbar, and keyframe rules from [Starter Theme CSS](references/starter-css.md).
2. **Load variable fonts**: Import Inter Variable and JetBrains Mono Variable before global styles; verify `html { color-scheme: dark; }`.
3. **Assemble layout shell**: Build the `AppShell` (collapsible `68px/240px` `bg-chrome` sidebar + `62px` `.glass-header` + `max-w-[1540px]` `bg-canvas` main area) before individual widgets.
4. **Enforce design invariants**:
   - [ ] Zero pure `#000000` surfaces; all cards use `.saas-card` (`#1b1e26`) and recessed sub-blocks use `#16181d`.
   - [ ] Every numeric value, currency, percentage, date, and axis tick uses `font-mono tabular-nums`.
   - [ ] Badges strictly follow the `12%` fill / `28%` border / `100%` text semantic rule.
   - [ ] Primary CTAs use `#e59960` with dark `#13151a` text (`hover: #eda772`); never white text on orange.
   - [ ] Interactive overlays (dropdowns, disabled tooltips, modals) render via portals at `z-50` / `z-[60]` with viewport collision clamping.
   - [ ] Hover tooltips on charts clear immediately on pointer leave.
   - [ ] `@media (prefers-reduced-motion: reduce)` disables all loops/transforms, and `@media (max-width: 1023px)` keeps inputs at `16px`.
