# UI design system

- Tokens: `apps/desktop/src/app/app.css` (`:root` light, `[data-theme='dark']`). Brand: Ink `#1D2D3D`, Steel `#5980A6`, Tint `#94BCE3`, Paper `#F2F2F3`.
- Root data attributes set from Settings (instant, no reload): `data-theme`, `data-accent` (steel/ink/teal/violet/amber/rose), `data-density`, `data-radius`, `data-stripes`, `data-motion`; base font size 12–15px.
- Primitives: `src/app/ui.tsx` (Button, Badge, Card, Kpi, Tabs, Segmented, DataTable with sort, Modal, Drawer, Toggle, Empty/Error/Skeleton states, Toasts). Charts: `src/app/charts.tsx` (Recharts, colours resolved from tokens per theme).
- Shell: `src/app/Shell.tsx` — title bar (macOS overlay traffic lights / Windows controls), collapsible + resizable sidebar with pinning/hiding, ⌘K palette, notifications, inactivity lock.
- **All customization lives in Settings** (`pages/System.tsx → SettingsPage`), persisted locally under `ascelstack.settings`.
- Deviation: plain CSS tokens instead of Tailwind + shadcn/ui, to stay consistent with the foundation slice. Revisit before Phase 3 if you want shadcn.
