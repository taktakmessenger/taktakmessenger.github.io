# TakTak 🎵 — Plataforma de Vídeos Cortos y Juegos

TakTak es una plataforma de vídeos cortos en formato vertical con minijuegos, un backend Express con soporte S3/MinIO y Cloudflare R2, y un proyecto Android (Capacitor). El sitio público es estático y se publica con GitHub Pages.

**Sitio en vivo:** https://taktakmessenger.github.io/

---

## 🗺️ Qué hay en el repositorio

| Ruta | Qué es | ¿Se publica? |
|---|---|---|
| `index.html` | Landing de TakTak.brave (acortador + panel de anuncios) | Sí, en `/` |
| `taktak-app/index.html` | App completa (feed, juegos, perfil, pagos) en un solo archivo | Sí, en `/taktak-app/` |
| `preview.html` | Copia de `taktak-app/index.html` con rutas relativas a la raíz | Sí, en `/preview.html` |
| `landing/` | Landing alternativa con `404.html` y `_redirects` | Sí, en `/landing/` |
| `Taktak.brave/` | Variante de la landing de TakTak.brave | Sí, en `/Taktak.brave/` |
| `manifest.json` | Manifest PWA (icono, colores, modo standalone) | Sí |
| `server/` | API Express (MongoDB, pagos, minería, P2P) | No, se despliega aparte |
| `android/` | Proyecto Capacitor/Android | No |
| `src/` | App React + Vite | **No. Hoy no está conectada a ninguna página publicada** |

---

## 🚀 Cómo se publica el sitio

GitHub Pages está configurado en modo **legacy** (*Settings → Pages → Deploy from a branch*), con origen `main` y ruta `/`. Eso significa que **lo que se publica es el contenido de la rama, no un artefacto de build**. No hay paso de compilación ni de despliegue: al hacer push a `main`, Pages sirve los archivos tal cual.

Por eso el workflow de CI **no despliega nada**, solo valida. Si en el futuro se quiere publicar un artefacto generado por Vite, hay que cambiar el origen de Pages a "GitHub Actions" y añadir un job de despliegue; hasta entonces, cualquier workflow de `deploy-pages` fallará porque el sitio no está configurado para Actions.

### Reglas al tocar archivos publicados

- Las rutas son sensibles a mayúsculas y no hay reescrituras: `taktak-app/index.html` solo puede referenciar archivos dentro de `taktak-app/` o con `../`.
- Cualquier recurso nuevo debe existir en el repositorio. `npm run check` falla si una página referencia algo que no está.
- Los archivos JSON no deben llevar BOM ni CRLF: el BOM rompe el parseo de Vite y de Node.

---

## 🧑‍💻 Desarrollo

```bash
npm ci
npm run dev      # http://localhost:3000, con proxy de /api, /uploads y /feed a localhost:4000
```

```bash
npm run build    # compila con Vite y deja el resultado en dist/
npm run check    # valida páginas, referencias locales, manifest y configuraciones
npm run verify   # build + check (lo mismo que ejecuta la CI)
```

`npm run build` genera `dist/` a partir de `index.html` y de `public/`. Es una comprobación de que la cadena de herramientas (PostCSS, Tailwind, Vite) funciona; el sitio que se publica sigue siendo la raíz de la rama.

### Sobre `src/`

`src/` contiene una app React (feed, chat, póker, P2P con libp2p, vistas de administración) que **no está enlazada desde ninguna página publicada**: no hay `<script type="module" src="/src/main.tsx">` en `index.html`. Además le faltan dependencias declaradas (`@radix-ui/*`, `libp2p`, `helia`, `webtorrent`, `socket.io-client`, `recharts`, `vaul`…) y no pasa `tsc`. La CI no la compila ni la typechequea a propósito.

Si se quiere convertir en la app real, hay que decidir una de dos cosas y hacerlo en un PR aparte:

1. Conectarla: añadir el entrypoint a un HTML propio, declarar las dependencias que faltan y arreglar los errores de tipos.
2. Archivarla: moverla a `legacy/` y dejar claro que el producto actual es el HTML estático.

---

## 🔧 Backend (`server/`)

```bash
cd server
npm install
npm start        # API en http://localhost:4000
```

### Infraestructura Docker (opcional)

```bash
docker-compose up -d
```

- **MinIO S3**: `http://localhost:9000` (consola: `http://localhost:9001`, `minioadmin` / `minioadmin`)
- **PostgreSQL**: `localhost:5432` (db: `taktak`, user: `taktak`, pass: `taktakpass`)
- **Redis**: `localhost:6379`

---

## 🔥 Configuración de Firebase (Firestore & Storage)

Variables de entorno en `.env` (usa `.env.example` como plantilla):

```env
VITE_FIREBASE_API_KEY=AIzaSyTuApiKeyFirebase
VITE_FIREBASE_AUTH_DOMAIN=tu-proyecto.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=tu-proyecto
VITE_FIREBASE_STORAGE_BUCKET=tu-proyecto.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789012
VITE_FIREBASE_APP_ID=1:123456789012:web:abcdef0123456789
VITE_BASE_URL=http://localhost:3000
VITE_API_URL=http://localhost:4000
```

### Reglas de Seguridad de Firestore (`firestore.rules`)
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /posts/{postId} {
      allow read: if true;
      allow create: if request.auth != null && 
                    request.resource.data.keys().hasAll(['videoUrl', 'ownerId', 'createdAt']);
      allow update, delete: if request.auth != null && request.auth.uid == resource.data.ownerId;
    }
    match /users/{userId} {
      allow read: if true;
      allow create, update: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

### Reglas de Seguridad de Storage (`storage.rules`)
```javascript
service firebase.storage {
  match /b/{bucket}/o {
    match /videos/{userId}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.uid == userId
                   && request.resource.contentType.matches('video/.*')
                   && request.resource.size < 50 * 1024 * 1024;
    }
  }
}
```

---

## 📱 Guía para el Proyecto Android (ExoPlayer & Clean Architecture)

1. Coloca tu archivo `google-services.json` dentro del directorio `app/`.
2. En `app/build.gradle` añade las dependencias recomendadas:
```groovy
dependencies {
    implementation platform('com.google.firebase:firebase-bom:31.2.3')
    implementation 'com.google.firebase:firebase-auth'
    implementation 'com.google.firebase:firebase-firestore'
    implementation 'com.google.firebase:firebase-storage'
    implementation 'com.google.android.exoplayer:exoplayer:2.20.2'
    implementation 'com.squareup.retrofit2:retrofit:2.9.0'
    implementation 'com.squareup.retrofit2:converter-gson:2.9.0'
    implementation 'io.coil-kt:coil:2.4.0'
}
```
3. Permisos en `AndroidManifest.xml`:
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
```

---

## 📄 Licencia

Este proyecto está distribuido bajo la licencia MIT.
