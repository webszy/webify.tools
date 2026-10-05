---
name: Precision Utility
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#464555'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#777587'
  outline-variant: '#c7c4d8'
  surface-tint: '#4d44e3'
  primary: '#3525cd'
  on-primary: '#ffffff'
  primary-container: '#4f46e5'
  on-primary-container: '#dad7ff'
  inverse-primary: '#c3c0ff'
  secondary: '#565e74'
  on-secondary: '#ffffff'
  secondary-container: '#dae2fd'
  on-secondary-container: '#5c647a'
  tertiary: '#7e3000'
  on-tertiary: '#ffffff'
  tertiary-container: '#a44100'
  on-tertiary-container: '#ffd2be'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e2dfff'
  primary-fixed-dim: '#c3c0ff'
  on-primary-fixed: '#0f0069'
  on-primary-fixed-variant: '#3323cc'
  secondary-fixed: '#dae2fd'
  secondary-fixed-dim: '#bec6e0'
  on-secondary-fixed: '#131b2e'
  on-secondary-fixed-variant: '#3f465c'
  tertiary-fixed: '#ffdbcc'
  tertiary-fixed-dim: '#ffb695'
  on-tertiary-fixed: '#351000'
  on-tertiary-fixed-variant: '#7b2f00'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  headline-xl:
    fontFamily: Geist
    fontSize: 40px
    fontWeight: '600'
    lineHeight: 48px
    letterSpacing: -0.025em
  headline-xl-mobile:
    fontFamily: Geist
    fontSize: 30px
    fontWeight: '600'
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Geist
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Geist
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Geist
    fontSize: 20px
    fontWeight: '500'
    lineHeight: 28px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-md:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: -0.005em
  body-sm:
    fontFamily: Geist
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: '0'
  label-md:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: -0.01em
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: '0'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-tablet: 1.5rem
  margin-desktop: 2.5rem
  space-2xs: 0.125rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
  space-2xl: 2.5rem
---

## Brand & Style

This design system delivers an uncompromised, hyper-performant utility environment for technical professionals, designers, and web operators. The identity centers on immediacy, local-first execution, and uncompromising privacy. It avoids playful ornamentation, AI-centric iridescent effects, and decorative weight in favor of razor-sharp efficiency, typographic tension, and tactile feedback inspired by precision command bars and developer consoles.

The core aesthetic combines:
- **Radical Minimalism:** High-density, structured metadata layouts anchored by crisp structural borders rather than heavy surface colors.
- **Instrumental Tactility:** Keyboard-first affordances, monospaced shortcut anchors, and sub-pixel alignment reminiscent of macOS native utilities and modern developer tool suites.
- **Surgical Restraint:** The visual tone is clear, calm, and deliberate. Interactive elements announce themselves purely through state shifts, micro-borders, and disciplined accent placement rather than ambient blurs or ambient gradients.

## Colors

The color palette is built on strict utility and clarity:

- **Primary Accent (`#4F46E5`):** Reserved strictly for interactive focus, primary actions, running process states, and high-priority indicators. It should never be used as a pervasive background fill or large decorative surface.
- **Base Surfaces (`#FFFFFF`, `#FAFAFA`, `#F1F5F9`):** Pure `#FFFFFF` anchors elevated modules, modals, and tool execution canvases. The application background sits on `#FAFAFA` to establish subtle contrast against card containers. Neutral sub-surfaces (`#F1F5F9`) handle code inputs, token badges, and inactive shortcut keys.
- **Content Slate Hierarchy:**
  - Primary text and titles: `#0F172A` (Deep Slate)
  - Secondary metadata and tool descriptions: `#475569` (Muted Slate)
  - Tertiary hints, empty states, and inactive icons: `#94A3B8` (Border Slate)
- **Structural Outlines (`#E2E8F0` / `#CBD5E1`):** Sub-pixel and 1px borders define all boundaries, tables, and partitions. Hover states lift borders to `#CBD5E1` or primary `#4F46E5` without layout shifts.
- **Functional Semantics:**
  - Success/Local processing: `#059669` (Clean Emerald)
  - Warning/Rate limits: `#D97706` (Amber)
  - Critical/Destructive: `#DC2626` (Crimson)

## Typography

The typography strategy leverages `Geist` for balanced, neutral, and highly legible product interfaces alongside `JetBrains Mono` for code blocks, shortcut chips, parameter flags, and numeric readouts.

- Headings use tight letter-spacing to reinforce density and modern desktop app aesthetics.
- Body sizes lean toward 13px–14px to support data-dense configurations, side-by-side input/output diff views, and deep configuration tables without overwhelming screen real estate.
- Code blocks, payload previews, and keyboard markers rely on `JetBrains Mono` at consistent 11px and 12px steps with tabular figures enabled by default to ensure precise structural alignment.

## Layout & Spacing

Layouts follow an explicit desktop-first utility model built around dense structural grids and fast visual scanning:

- **Grid Architecture:** Desktop tooling screens use a 12-column system, collapsing into responsive 2-column or 1-column layouts on tablets and mobile screens. Max content bounds are capped at 1440px for global dashboards and 1120px for focused single-tool canvases.
- **Utility Rhythm:** Layout spacing follows a strict 4px base increment. Densities favor 8px (`space-sm`) and 12px (`space-md`) paddings inside actionable components to maintain an instrument-like feel.
- **Split-Screen Ergonomics:** Tool interfaces (e.g., JSON formatter, regex tester, image compressor) default to horizontal 50/50 split views on viewports above 1024px, transitioning to stacked tabbed panes on mobile viewports.

## Elevation & Depth

Visual hierarchy avoids heavy shadows, blur cascades, and high-contrast drop-shadows. Depth is articulated purely through surface tiering, border transitions, and razor-thin ambient occlusion:

- **Surface Level 0 (Canvas):** `#FAFAFA` base screen background.
- **Surface Level 1 (Panels & Tool Cards):** Pure `#FFFFFF` enclosed in a 1px `#E2E8F0` border. Zero default shadow; hover adds a subtle hairline boundary darkening to `#CBD5E1` and an imperceptible micro-shadow: `0 1px 3px rgba(15, 23, 42, 0.04)`.
- **Surface Level 2 (Command Bars, Dropdowns, Flyouts):** Pure `#FFFFFF` backed by `0 4px 16px -2px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)` combined with a 1px `#CBD5E1` border.
- **Surface Level 3 (Modals & Command Center ⌘K):** Pure `#FFFFFF` elevated above a semi-opaque neutral scrim (`#0F172A` with 20% opacity). Elevation shadow: `0 20px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.04)`.
- **Active State Depths:** Form focus uses an inset or zero-offset ring: `box-shadow: 0 0 0 1px #4F46E5, 0 0 0 3px rgba(79, 70, 229, 0.12)`.

## Shapes

The design system employs refined geometric continuity:

- **Tool Cards & Main Panels:** Consistent 14px to 16px radius (`rounded-lg` / `rounded-xl`) creating a modern, friendly framing without feeling overly pill-like or juvenile.
- **Input Fields & Action Controls:** Standardized at 6px to 8px radius to preserve sharp operational discipline.
- **Kbd Badges & Metadata Chips:** 4px to 6px radius, tailored to match monospaced character proportions.
- **Buttons:** 6px to 8px radius for standardized button controls; absolute circular borders are restricted solely to icon-only avatar anchors or execution status pings.

## Components

### Buttons
- **Primary:** Background `#0F172A`, text `#FFFFFF`, 1px border `#0F172A`. On hover, background `#1E293B`. Active state `#334155`.
- **Accent Utility:** Background `#4F46E5`, text `#FFFFFF`, 1px border `#4338CA`. Used strictly for "Run", "Process", or "Download".
- **Secondary/Ghost:** Background `#FFFFFF`, text `#334155`, 1px border `#E2E8F0`. On hover, background `#F8FAFC` and border `#CBD5E1`.
- **Dimensions:** 32px height for standard density; 28px height for compact toolbar variations. Typography set to `body-sm` (medium weight).

### Tool Cards
- Flat `#FFFFFF` container with a clean 1px `#E2E8F0` border and 14px–16px corner radius.
- Header holds the tool icon (monochrome slate or deep indigo glyph), title in `headline-md` or `body-lg` bold, and an optional category badge.
- Hover behavior triggers a seamless border transition to `#CBD5E1` accompanied by a micro-translation of 1px upwards.

### Keyboard Shortcut Badges (`<kbd>`)
- Monospaced 11px font (`JetBrains Mono`), padding `2px 6px`, border-radius `4px`.
- Background `#F1F5F9`, text `#475569`, border `1px solid #CBD5E1`, baseline drop `1px` shadow to emulate a physical keycap.

### Input Fields & Code Areas
- Single-line inputs: Height 36px, background `#FFFFFF`, border `1px solid #E2E8F0`, text `#0F172A`, placeholder `#94A3B8`. Focused: border `#4F46E5`, ring `0 0 0 3px rgba(79, 70, 229, 0.12)`.
- Code & Data Editors: Background `#FAFAFA`, border `1px solid #E2E8F0`, font `JetBrains Mono` 13px, padding 12px, custom thin scrollbars (4px slate thumbs).

### Badges & Chips
- Status/Privacy Indicator: 22px height, 6px radius. Background `#F8FAFC`, border `1px solid #E2E8F0`, text `#475569`. Features a 6px status dot (Emerald `#059669` for "Client-side / 100% Private").

### Command Palette (⌘K)
- Centered modal container with 12px radius, width 640px max, border `1px solid #CBD5E1`.
- Fast search input with no border, 48px height, `body-lg` scale.
- Scrollable list item height 36px, selected item styled with background `#F1F5F9` and text `#0F172A` with right-aligned `<kbd>` action guides.