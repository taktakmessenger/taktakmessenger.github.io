---
name: "TakTak Neon Social"
description: "Sistema de diseño oscuro de alto contraste para la plataforma TakTak de vídeos cortos, minijuegos, mensajería P2P y economía TTC."
---

## Overview

TakTak combina el ritmo inmediato de un feed vertical de vídeos cortos con minijuegos en vivo, mensajería cifrada P2P (TakTak P2P / QuantumCall) y recompensas para creadores en tokens TTC. La interfaz adopta un **modo oscuro profundo** (`#121214`) sobre el que destacan acentos neón fosforescentes en violeta (`#C084FC`) y cian (`#00F5D4`), inspirados en el logotipo oficial de la marca. El resultado es energético, directo y legible en pantallas móviles de 390px.

## Colors

La paleta se apoya en neutros oscuros escalonados para evitar el halo del negro puro (`#000000`) y reservar el brillo neón para acciones clave, estados activos y marcadores de identidad.

- **Primary (`dark-primary`):** Violeta profundo (`#B04BFB`) para botones de acción principal con texto blanco legible (WCAG AA).
- **Secondary (`dark-secondary`):** Cian eléctrico (`#00F5D4`) para acciones secundarias, indicadores activos y saldo TTC.
- **Brand accents:** `taktak-pink` (`#C084FC`, violeta claro), `taktak-violet` (`#8B5CF6`) y `taktak-cyan` (`#00F5D4`) para detalles de marca, iconos activos y bordes de enfoque.
- **Semantic:** `success`, `warning` y `error` comunican exclusivamente estados de red, partidas y transacciones.

```yaml
colors:
  taktak-pink: "#C084FC"
  taktak-violet: "#8B5CF6"
  taktak-cyan: "#00F5D4"
  success: "#22C55E"
  warning: "#F59E0B"
  error: "#EF4444"
  dark:
    primary: "#B04BFB"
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

Usamos **Plus Jakarta Sans** para titulares, navegación y etiquetas de acción; **Instrument Sans** para descripciones, chats y formularios; y **Spline Sans Mono** para códigos de creador (`TAK-XXXX`), hashes y métricas técnicas. Todos los valores numéricos de saldo, contadores y métricas usan `tabular-nums`.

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
    fontFamily: "Plus Jakarta Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

El sistema está optimizado para móvil (`390px` de ancho máximo centrado en `max-w-md`) con una barra de navegación inferior fija de `64px` (`h-16`) en pantallas destino. La escala de espaciado parte de un paso base de `4px` (`gutter-xs` a `section`), manteniendo `16px` (`gutter-lg`) como margen horizontal estándar de página.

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

La jerarquía visual se construye mediante **capas tonales** (`dark-surface` → `dark-surface-container-low` → `dark-surface-container` → `dark-surface-container-high`) combinadas con bordes sutiles de `1px` en `dark-outline`. Sobre vídeo o fotografía a sangre completa se aplica un degradado oscuro desde `dark-scrim` para garantizar el contraste del texto.

## Shapes

Las tarjetas principales y contenedores de vídeo emplean esquinas amplias (`xl` = `24px` o `lg` = `16px`), los campos de formulario usan `md` (`12px`) o `DEFAULT` (`8px`), y los botones principales, chips e insignias de saldo adoptan formato píldora (`full` = `9999px`).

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

Las transiciones son rápidas y precisas (`120ms` para cambios de estado y feedback táctil `active:scale-95`). Los paneles y cajones modales entran en `220ms` con desaceleración suave. Se animan únicamente `transform`, `opacity` y color, respetando `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Toda la interfaz se redacta en **español** cercano, directo y orientado a la acción. Los botones usan verbos concretos (*"Publicar en Para ti"*, *"Jugar mano"*, *"Retirar TTC"*), los titulares van en *sentence case* o *title case* limpio sin signos innecesarios, y los estados vacíos o de error indican siempre el siguiente paso posible.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
