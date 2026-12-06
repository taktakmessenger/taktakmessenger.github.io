---
name: "TakTak"
description: "Dark-first, high-energy vertical video and minigames design system inspired by TikTok with neon pink and cyan accents."
---

## Overview

TakTak is a short-form vertical video and integrated minigames platform built for fast, thumb-driven mobile discovery. The interface steps back behind full-bleed 9:16 video content, using a deep obsidian dark canvas, crisp translucent overlays, and high-voltage neon pink and cyan accents for social interactions, live badges, and creator actions.

## Colors

TakTak uses a dark-first palette grounded in deep neutral surfaces so video frames pop without harsh halation, adopting the signature colors from the TakTak logo: vibrant Magenta (`#FF2A85` / `#BA005C` for AA-compliant primary CTAs), Electric Violet (`#8B5CF6`) as the gradient bridge, and Luminous Turquoise (`#00F5D4`) for minigames, live indicators, and dual-tone brand accents.

```yaml
colors:
  taktak-pink: "#FF2A85"
  taktak-violet: "#8B5CF6"
  taktak-cyan: "#00F5D4"
  success: "#22C55E"
  warning: "#F59E0B"
  error: "#EF4444"
  light:
    primary: "#BA005C"
    on-primary: "#FFFFFF"
    secondary: "#006B5B"
    on-secondary: "#FFFFFF"
    background: "#FAFAFA"
    on-background: "#18181B"
    surface: "#FFFFFF"
    surface-container-low: "#F4F4F5"
    surface-container: "#E4E4E7"
    surface-container-high: "#D4D4D8"
    on-surface: "#18181B"
    on-surface-variant: "#52525B"
    outline: "#A1A1AA"
    scrim: "#09090B"
  dark:
    primary: "#BA005C"
    on-primary: "#FFFFFF"
    secondary: "#00F5D4"
    on-secondary: "#00201A"
    background: "#121214"
    on-background: "#F5F5F7"
    surface: "#121214"
    surface-container-low: "#18181B"
    surface-container: "#202024"
    surface-container-high: "#2A2A30"
    on-surface: "#F5F5F7"
    on-surface-variant: "#B4B4BE"
    outline: "#3F3F46"
    scrim: "#09090B"
```

## Typography

**Plus Jakarta Sans** drives display titles, creator handles, and navigation tabs with geometric energy. **Instrument Sans** handles captions, comments, and UI metadata for crisp legibility over video scrims at small mobile sizes. **Spline Sans Mono** formats tabular counters, timestamps, and game scores.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 800
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 800
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.2px
```

## Layout & Spacing

TakTak is mobile-first (`390px` viewport) with edge-to-edge full-bleed media in the vertical feed and a 4px base spacing grid. Overlay controls sit within safe-area insets (`16px` horizontal padding, `64px` bottom navigation bar clearance) while keeping the center 60% of the viewport unobstructed for video playback.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy over full-bleed video relies on directional dark scrims (bottom and top edge gradients) and translucent surface-container sheets rather than drop shadows. Modals, comment drawers, and bottom navigation bars use solid `surface-container-low` or `surface` fills with subtle `outline` borders.

## Shapes

Interactive pills, follow badges, and avatars use full circular radii (`9999px`). Drawers, video cards, and minigame banners use medium-to-large rounded corners (`12px`–`16px`) for a friendly, tactile mobile feel.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel immediate and snappy: like bursts, tab switches, and mute toggles respond within `120ms`, while comment drawers and share sheets slide up smoothly with a decelerating curve. Audio disc thumbnails rotate continuously during active playback.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is energetic, concise, and in Spanish (matching the user's language). Navigation tabs and CTAs use short, scannable labels (*Para ti*, *Siguiendo*, *Juegos*, *Seguir*, *Comentar*). Engagement counts use compact tabular notation (`24.8K`, `1.2K`) and hashtags stay lowercase (`#gaming`, `#beatrunner`, `#trend`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Avatar** → `@components/avatar.html` — `avatar-image`, `avatar-editable`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Drawer** → `@components/drawer.html` — `drawer-left`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
