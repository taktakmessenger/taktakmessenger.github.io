# AGENTS.md

Contexto del repositorio para futuras sesiones.

## Qué es

Sitio estático de TakTak publicado con GitHub Pages en https://taktakmessenger.github.io/.
No hay aplicación React publicada: el producto son páginas HTML autocontenidas.

## Cómo se publica

- Pages está en modo **legacy**: origen `main`, ruta `/`. Se publica el contenido de la
  rama tal cual, sin build ni artefacto.
- Verificado vía API: `GET /repos/taktakmessenger/taktakmessenger.github.io/pages` devuelve
  `"build_type": "legacy"` y `"source": {"branch": "main", "path": "/"}`.
- Consecuencia: un workflow con `actions/deploy-pages` no puede funcionar mientras el origen
  sea la rama. No añadir jobs de despliegue sin cambiar antes el origen de Pages.
- El sitio en vivo se comprobó idéntico a `index.html` de `main`.

## Páginas publicadas

| Archivo | URL |
|---|---|
| `index.html` | `/` |
| `taktak-app/index.html` | `/taktak-app/` |
| `preview.html` | `/preview.html` |
| `landing/index.html` | `/landing/` |
| `Taktak.brave/index.html` | `/Taktak.brave/` |

`preview.html` es una copia de `taktak-app/index.html` con rutas relativas a la raíz.
Si se edita una, hay que editar la otra.

## Comandos

```bash
npm ci
npm run dev      # Vite en :3000, proxy /api /uploads /feed -> :4000
npm run build    # Vite -> dist/ (smoke test de PostCSS/Tailwind/Vite)
npm run check    # scripts/check-static-site.mjs
npm run verify   # build + check, igual que CI
```

## Invariantes que rompen la CI

- Ningún JSON con BOM UTF-8 ni CRLF. El BOM en `package.json` impedía a Vite cargar
  la configuración de PostCSS.
- Una sola configuración por herramienta en la raíz (`vite.config.*`, `postcss.config.*`).
  Vite solo carga una; tener duplicados ya causó que se usara la equivocada.
- Toda referencia local (`src`/`href`) de una página publicada debe existir en disco,
  resolviendo desde el directorio de esa página.

## Estado de `src/`

App React (feed, chat, póker, libp2p) que **no está enlazada desde ningún HTML publicado**:
no existe `<script type="module" src="/src/main.tsx">`. Le faltan dependencias declaradas
(`@radix-ui/*`, `libp2p`, `helia`, `webtorrent`, `socket.io-client`, `recharts`, `vaul`…) y
no pasa `tsc -p tsconfig.app.json`. La CI no la compila ni la typechequea a propósito.
No asumir que `src/` es el sitio; el sitio es el HTML estático.

## Trampas conocidas

- `server/` y `android/` no forman parte del sitio publicado.
- Los `.txt` de la raíz son notas de trabajo; `whataka.txt` solo se menciona en comentarios
  del código, no se lee en tiempo de ejecución.
- Las imágenes del sitio son PNG con extensión `.png` (`taktak-cover.png`); antes había seis
  copias idénticas de 1 MB con extensiones `.jpeg` incorrectas.
- `.gitignore` ya no ignora `public/`, `android/` ni imágenes: si vuelve a ignorarlas, los
  archivos nuevos se quedan fuera de los commits.
