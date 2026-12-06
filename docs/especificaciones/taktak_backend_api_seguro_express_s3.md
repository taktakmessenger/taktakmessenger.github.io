# TakTak — Backend API Seguro (Express + S3 / MinIO)

Versión endurecida del backend prototipo (`taktak.txt`) y de `render.yaml`:

- **Sin secreto JWT de respaldo**: el servidor falla al arrancar si `JWT_SECRET` no está definido o tiene menos de 32 caracteres.
- **`/presign` validado**: acepta solo videos (`video/mp4`, `video/webm`), genera un UUID seguro en lugar de usar el `filename` del usuario (evita path traversal y archivos HTML/SVG maliciosos), y limita el tamaño máximo.
- **Rate limiting** con `express-rate-limit` para frenar abuso en subidas y likes.
- **Likes únicos por usuario** (`Set` por video/usuario en memoria o tabla única en Postgres).
- **`render.yaml` limpio**: `NPM_CONFIG_PRODUCTION: true` para no instalar `devDependencies` en producción.

---

## 1. `backend/index.js` seguro

```javascript
require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const AWS = require('aws-sdk');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET === 'change-me') {
  throw new Error('JWT_SECRET inseguro o no definido');
}

const app = express();
app.use(helmet());
app.use(express.json({ limit: '100kb' }));

const s3 = new AWS.S3({
  endpoint: process.env.S3_ENDPOINT,
  accessKeyId: process.env.S3_ACCESS_KEY,
  secretAccessKey: process.env.S3_SECRET_KEY,
  s3ForcePathStyle: true,
  signatureVersion: 'v4',
  region: process.env.S3_REGION || 'us-east-1',
});

const ALLOWED_VIDEO_TYPES = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Demasiadas subidas, intenta más tarde' },
});

const interactionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'Límite de interacciones alcanzado' },
});

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }
  try {
    req.user = jwt.verify(auth.slice(7), JWT_SECRET, { algorithms: ['HS256'] });
    return next();
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
}

const feed = [];
const likedByVideo = new Map(); // videoId -> Set<userId>

app.get('/health', (_req, res) => res.json({ ok: true }));

app.post('/presign', authMiddleware, uploadLimiter, async (req, res) => {
  const { contentType, sizeBytes } = req.body;
  const ext = ALLOWED_VIDEO_TYPES[contentType];
  if (!ext) {
    return res.status(400).json({ error: 'Formato de video no permitido' });
  }
  if (typeof sizeBytes !== 'number' || sizeBytes <= 0 || sizeBytes > MAX_VIDEO_BYTES) {
    return res.status(400).json({ error: 'Tamaño fuera de rango (máx. 50 MB)' });
  }

  const userId = String(req.user.sub).replace(/[^a-zA-Z0-9_-]/g, '');
  const key = `videos/${userId}/${crypto.randomUUID()}.${ext}`;

  try {
    const url = await s3.getSignedUrlPromise('putObject', {
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Expires: 180, // 3 minutos
      ContentType: contentType,
    });
    return res.json({ url, key });
  } catch (err) {
    console.error('presign error', err);
    return res.status(500).json({ error: 'Error generando URL de subida' });
  }
});

app.post('/interactions/like', authMiddleware, interactionLimiter, (req, res) => {
  const { id } = req.body;
  const item = feed.find((f) => f.id === id);
  if (!item) return res.status(404).json({ error: 'No encontrado' });

  const voters = likedByVideo.get(id) || new Set();
  if (voters.has(req.user.sub)) {
    return res.json({ ok: true, likes: item.likes, alreadyLiked: true });
  }
  voters.add(req.user.sub);
  likedByVideo.set(id, voters);
  item.likes += 1;
  return res.json({ ok: true, likes: item.likes });
});
```

---

## 2. `render.yaml` recomendado

```yaml
envVars:
  - key: NODE_ENV
    value: production
  - key: NPM_CONFIG_PRODUCTION
    value: "true"
  - key: JWT_SECRET
    generateValue: true
  - key: MONGODB_URI
    sync: false
```
