const crypto = require('crypto');
const ApiKey = require('../models/ApiKey');
const { HttpError } = require('../utils/http');

// Prefijo de todas las claves. `live` distingue las reales de las de prueba y
// ayuda a que un secreto pegado por error en un issue se reconozca de un vistazo.
const KEY_PREFIX = 'tkt_live_';
const PREFIX_LENGTH = 8;

// Alto a propósito: el widget consulta el estado del render cada dos segundos.
// Lo que corta el abuso real es la cuota diaria de vídeos, no el sondeo.
const MINUTE_LIMIT = 120;

// Ventana por minuto en memoria. Vive en el proceso: con una sola instancia en
// Render es suficiente y evita una escritura a Mongo por petición. La cuota
// diaria, que sí es dinero/abuso a largo plazo, se lleva en la base.
const minuteHits = new Map();

function hashKey(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function normalizeOrigins(list) {
  const origins = (Array.isArray(list) ? list : String(list || '').split(','))
    .map((item) => String(item || '').trim().toLowerCase())
    .filter(Boolean)
    .map((item) => {
      // Se acepta "midominio.com" y se guarda el origen completo, que es lo que
      // manda el navegador en `Origin`.
      if (/^https?:\/\//.test(item)) return item.replace(/\/+$/, '');
      return `https://${item.replace(/\/+$/, '')}`;
    });
  return [...new Set(origins)];
}

function originHost(origin) {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return '';
  }
}

function publicView(key) {
  return {
    id: String(key._id),
    name: key.name,
    prefix: `${key.prefix}…`,
    scopes: key.scopes,
    allowedOrigins: key.allowedOrigins,
    dailyQuota: key.dailyQuota,
    usageToday: key.usageDay === today() ? key.usageCount : 0,
    requestCount: key.requestCount,
    lastUsedAt: key.lastUsedAt,
    revokedAt: key.revokedAt,
    createdAt: key.createdAt,
  };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function createKey(ownerId, { name, allowedOrigins, dailyQuota } = {}) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) throw new HttpError(400, 'Ponle un nombre a la clave');

  const secret = crypto.randomBytes(20).toString('hex');
  const raw = `${KEY_PREFIX}${secret}`;
  const quota = Number(dailyQuota ?? 20);
  if (!Number.isInteger(quota) || quota < 1 || quota > 500) {
    throw new HttpError(400, 'La cuota diaria debe estar entre 1 y 500');
  }

  const key = await ApiKey.create({
    owner: ownerId,
    name: cleanName,
    prefix: `${KEY_PREFIX}${secret.slice(0, PREFIX_LENGTH)}`,
    hash: hashKey(raw),
    allowedOrigins: normalizeOrigins(allowedOrigins),
    dailyQuota: quota,
  });

  // `key` solo existe en esta respuesta: no se puede volver a leer.
  return { key: raw, record: publicView(key) };
}

async function listKeys(ownerId) {
  const rows = await ApiKey.find({ owner: ownerId }).sort({ createdAt: -1 });
  return rows.map(publicView);
}

async function revokeKey(ownerId, id) {
  const key = await ApiKey.findOneAndUpdate(
    { _id: id, owner: ownerId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  );
  if (!key) throw new HttpError(404, 'Clave no encontrada o ya revocada');
  return publicView(key);
}

// Devuelve la clave viva sin contar uso. Lo usa el widget al cargar, para saber
// qué dominios pueden enmarcarlo antes de que haya peticiones a la API.
async function lookup(raw) {
  if (!raw) return null;
  const key = await ApiKey.findOne({ hash: hashKey(raw) });
  if (!key || key.revokedAt) return null;
  return key;
}

function readRawKey(req) {
  const header = req.get('x-api-key');
  if (header) return String(header).trim();
  const auth = req.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  return match ? match[1].trim() : '';
}

// Devuelve la clave viva o lanza 401. Cuenta el uso y aplica la cuota diaria.
async function authenticate(req) {
  const raw = readRawKey(req);
  if (!raw) throw new HttpError(401, 'Falta la clave de API (cabecera x-api-key)');

  const key = await ApiKey.findOne({ hash: hashKey(raw) });
  if (!key) throw new HttpError(401, 'Clave de API inválida');
  if (key.revokedAt) throw new HttpError(401, 'La clave de API está revocada');

  const hits = (minuteHits.get(String(key._id)) || []).filter((t) => Date.now() - t < 60_000);
  if (hits.length >= MINUTE_LIMIT) {
    minuteHits.set(String(key._id), hits);
    throw new HttpError(429, 'Demasiadas peticiones: espera un minuto');
  }
  hits.push(Date.now());
  minuteHits.set(String(key._id), hits);

  const updated = await ApiKey.findOneAndUpdate(
    { _id: key._id },
    { $inc: { requestCount: 1 }, $set: { lastUsedAt: new Date() } },
    { new: true }
  );

  return updated;
}

// Consume una unidad de la cuota diaria. Se llama solo al crear un vídeo: si
// contara cada petición, el sondeo del widget agotaría la cuota en un minuto.
async function consumeQuota(key) {
  const day = today();
  const updated = await ApiKey.findOneAndUpdate(
    { _id: key._id },
    [
      {
        $set: {
          usageDay: day,
          usageCount: {
            $cond: [{ $eq: ['$usageDay', day] }, { $add: ['$usageCount', 1] }, 1],
          },
        },
      },
    ],
    { new: true }
  );

  if (!updated || updated.usageCount > updated.dailyQuota) {
    throw new HttpError(
      429,
      `Cuota diaria agotada (${key.dailyQuota} vídeos). Se reinicia a medianoche UTC.`
    );
  }
  return updated;
}

// Un dominio no listado no puede usar la clave desde un navegador. Sin
// cabecera `Origin` (llamada servidor a servidor) se deja pasar: la clave es el
// secreto, y exigir origen rompería integraciones legítimas.
function assertOrigin(key, origin, ownHost) {
  if (!origin || !key.allowedOrigins.length) return;
  // El widget llama desde su propio iframe, así que el `Origin` que ve el
  // servidor es el nuestro, no el de la web anfitriona. Ese caso se deja pasar:
  // quién puede enmarcar el widget ya lo decide `frame-ancestors`, que el
  // navegador sí aplica y no se puede falsear.
  if (ownHost && originHost(origin) === ownHost) return;
  const host = originHost(origin);
  const allowed = key.allowedOrigins.some((item) => originHost(item) === host);
  if (!allowed) {
    throw new HttpError(403, `El dominio ${host} no está autorizado para esta clave`);
  }
}

// Lista de orígenes para `frame-ancestors` del widget. Vacío = cualquiera.
function frameAncestorsFor(key) {
  if (!key || !key.allowedOrigins.length) return '*';
  return key.allowedOrigins.map((item) => originHost(item) && item).filter(Boolean).join(' ');
}

function resetRateLimiter() {
  minuteHits.clear();
}

module.exports = {
  KEY_PREFIX,
  createKey,
  listKeys,
  lookup,
  revokeKey,
  authenticate,
  consumeQuota,
  assertOrigin,
  frameAncestorsFor,
  hashKey,
  normalizeOrigins,
  publicView,
  resetRateLimiter,
};
