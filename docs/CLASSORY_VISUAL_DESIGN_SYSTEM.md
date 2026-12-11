# CLASSORY — PHASE 3 VISUAL DESIGN SYSTEM & REPLICATION AUDIT

This document records the design tokens, layout hierarchy, and pixel-level visual specifications extracted from the authenticated Classory reference screenshots (`https://classory.app/`) and implemented in our replica.

## 1. Typography & Hierarchy
- **Font Families**:
  - Headings & UI Labels: `Outfit`, system-ui, sans-serif (weights: 300, 400, 500, 600, 700).
  - Tabular Data, Code & Metadata: `JetBrains Mono`, monospace (weights: 400, 500).
- **Text Scale**:
  - Page Titles (`h1`): `text-2xl` (24px), font-bold, tracking-tight.
  - Section Titles (`h2`): `text-base` or `text-lg` (16–18px), font-bold.
  - Body & Form Labels: `text-xs` to `text-sm` (12–14px), font-medium or font-semibold.
  - Helper & Metadata: `text-[11px]` or `text-[10px]`, text-[var(--grey-text)].

## 2. Color Palette & Theming (Light & Dark)
- **Primary Brand**: Deep Forest Teal (`#1A6560` light, `#20766F` dark surface accent).
- **Accent & Interactive**: Vibrant Teal (`#2BA89A`), Warm Peach/Coral (`#F4A582` badge highlights).
- **Light Theme (`:root`)**:
  - Canvas Background: `#F8FAFC` (Slate 50 / soft off-white).
  - Cards & Elevates: `#FFFFFF` (pure white) with crisp `border-[var(--grey-border)]` (`#E2E8F0`).
  - Text Primary: `#0F172A` (Slate 900).
  - Text Muted: `#64748B` (Slate 500).
- **Dark Theme (`.dark`)**:
  - Canvas Background: `#0A1110` (deep ink forest black).
  - Cards & Elevates: `#121E1B` (deep surface card) with subtle `#223630` borders.
  - Text Primary: `#EBF2F0`.
  - Text Muted: `#9BB0A9`.

## 3. Sidebar & Header Layout
- **Sidebar Width**: Fixed `w-64` (256px) on desktop with `border-r` and persistent scrollable navigation.
- **Header Height**: `h-14` (56px) sticky top bar with tenant badge, breadcrumbs, action buttons, theme toggle, notifications popover, and profile menu dropdown.
- **Navigation Groups**: Collapsible category sections (`Learning Tools`, `Management`, `Organization`, `Brand Studio`) with chevron indicators and 12px pill/rounded active states (`bg-[var(--teal-surface)] text-[var(--teal-ink)]`).
