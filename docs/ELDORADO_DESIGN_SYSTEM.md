# ELDORADO X — Design System & Frontend Architecture

## 1. Brand Identity
- **Product Name**: ELDORADO X
- **Tagline**: *Your AI. Your Devices. Your World.*
- **Visual Direction**: High-contrast obsidian dark mode (`#070708` / `#0D0D10`) and crisp off-white light mode (`#FFFFFF` / `#F7F8FA`) with focused royal blue accent (`#2F71E3` dark, `#2F75C3` light).
- **Typography**: `Plus Jakarta Sans` (display & navigation), `DM Sans` (body prose), `JetBrains Mono` (`tabular-nums` telemetry & schemas).

## 2. Token Architecture (`src/design-tokens/colors.css`)
- **Semantic Surfaces**: `--color-bg-canvas`, `--color-bg-surface`, `--color-bg-elevated`, `--color-bg-overlay`
- **Text Hierarchy**: `--color-text-primary`, `--color-text-secondary`, `--color-text-muted`, `--color-text-on-accent`
- **Borders & Hairlines**: `--color-border-subtle`, `--color-border-default`, `--color-border-focus`
- **Semantic Status**: `--color-status-success`, `--color-status-warning`, `--color-status-error`, `--color-status-info`
- **Spacing, Radius, Shadow & Motion**: `--space-1`..`--space-12`, `--radius-sm`..`--radius-pill`, `--shadow-sm`..`--shadow-modal`, `--motion-fast` (`160ms`), `--motion-standard` (`240ms`), honoring `@media (prefers-reduced-motion: reduce)`.

## 3. UI Primitives (`src/components/primitives/index.tsx`)
Reusable accessible building blocks consumed across `TopBar`, `VoiceConsole`, `IntegrationsHub`, `CommandLibrary`, and `SettingsPanel`:
- `Button` (`primary`, `secondary`, `outline`, `ghost`, `danger`, single-line `whitespace-nowrap`)
- `Input`, `Textarea`, `Select` (explicit focus-visible outline and label support)
- `Card` (single-elevation hairline surface)
- `Modal` (`role="dialog"`, backdrop click / Escape close)
- `StatusIndicator` (unboxed dot + semantic label — zero pill capsules for static metadata)
- `EmptyState`, `LoadingState`, `Toast`

## 4. Layout Boundaries
- **Public Gate (`AntigravityLoginScreen.tsx`)**: Brand logo (`AntigravityMark`), `"Your AI. Your Devices. Your World."`, primary/secondary entry actions, and a toggleable `"Explore Capabilities"` overview without unverified metrics.
- **Authenticated Workspace (`App.tsx` + `TopBar.tsx`)**: Desktop single-row header with responsive mobile menu drawer (`< 1024px`) so `320px`–`1920px` viewports stay free of horizontal overflow.
