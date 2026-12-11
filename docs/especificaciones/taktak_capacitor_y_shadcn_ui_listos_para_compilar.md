# TakTak — Configuración Corregida de Capacitor y shadcn/ui

Este documento corrige los fallos detectados en `capacitor.config.ts` y `components.json` e incluye los archivos base que faltaban para compilar el proyecto web y Android.

---

## 1. `capacitor.config.ts` (Seguro para HTTPS, WebRTC y Play Store)

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.taktaknew.app',
  appName: 'TakTak',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#121214',
      showSpinner: false,
    },
    Keyboard: {
      resize: 'body',
      style: 'DARK',
    },
  },
};

export default config;
```

### Paquetes faltantes para móvil (`package.json`)

```bash
npm install @capacitor/core @capacitor/preferences @capacitor/camera @capacitor/splash-screen
npm install -D @capacitor/cli @capacitor/android
npx cap add android
```

> **Nota de seguridad**: Guarda el JWT y la sesión de la billetera usando `@capacitor/preferences` (o almacenamiento seguro cifrado en Android) en lugar de `localStorage`.

### Permisos requeridos en `android/app/src/main/AndroidManifest.xml`

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
```

---

## 2. `components.json` (Ruta corregida hacia `tailwind.config.js`)

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "tailwind.config.js",
    "css": "src/index.css",
    "baseColor": "slate",
    "cssVariables": true,
    "prefix": ""
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "registries": {}
}
```

---

## 3. `src/lib/utils.ts` (Helper `cn()` requerido por shadcn/ui)

```ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

---

## 4. `src/index.css` (Base Tailwind + Variables Oscuras TakTak)

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 240 5% 7%;
    --foreground: 250 18% 90%;
    --card: 240 6% 10%;
    --card-foreground: 250 18% 90%;
    --popover: 240 6% 12%;
    --popover-foreground: 250 18% 90%;
    --primary: 334 100% 58%;
    --primary-foreground: 0 0% 100%;
    --secondary: 263 90% 66%;
    --secondary-foreground: 0 0% 100%;
    --muted: 240 5% 15%;
    --muted-foreground: 252 6% 61%;
    --accent: 171 100% 48%;
    --accent-foreground: 240 5% 7%;
    --destructive: 348 100% 66%;
    --destructive-foreground: 0 0% 100%;
    --border: 250 7% 28%;
    --input: 240 5% 18%;
    --ring: 171 100% 48%;
    --radius: 0.75rem;
  }

  body {
    @apply bg-background text-foreground antialiased;
  }
}
```

---

## 5. Checklist Rápido para Compilar Web + APK

1. Verifica que `tsconfig.json` y `vite.config.ts` tengan el alias `@/* -> ./src/*`.
2. Ejecuta `npm run build` para generar la carpeta `dist/`.
3. Ejecuta `npx cap sync android` para copiar `dist/` al proyecto nativo.
4. Abre `npx cap open android` en Android Studio y genera el APK/AAB firmado para Play Store.
