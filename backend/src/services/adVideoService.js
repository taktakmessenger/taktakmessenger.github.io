const crypto = require('crypto');
const mongoose = require('mongoose');
const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const AdVideo = require('../models/AdVideo');
const env = require('../config/env');
const storageService = require('./storageService');
const { hasFfmpeg, resolveBrandFont } = require('./transcodeService');
const { HttpError } = require('../utils/http');

const WIDTH = 720;
const HEIGHT = 1280;
const FPS = 25;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Cada estilo es solo una pareja de colores: el fondo oscuro de la app y el
// color de marca. El texto siempre va en blanco para que el contraste no
// dependa de la imagen que suba el cliente.
const STYLES = {
  violeta: { bg: '0x150b26', panel: '0x2b1450', accent: '0xc084fc' },
  cian: { bg: '0x04181a', panel: '0x06333a', accent: '0x00f5d4' },
  dorado: { bg: '0x1a1405', panel: '0x3a2a06', accent: '0xffd600' },
};

function styleFor(name) {
  return STYLES[name] || STYLES.violeta;
}

// `drawtext` no sabe partir líneas solo, y el texto lo escribe el cliente: sin
// este corte, un nombre largo se sale del cuadro en vez de bajar de línea.
function wrapText(value, perLine) {
  const words = String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= perLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4).join('\n');
}

// `y` usa `h` (alto del cuadro) y no `ih`: la expresión de drawtext solo
// conoce variables de texto (`h`, `w`, `text_h`, `text_w`, `line_h`, `t`) y
// `ih` la hace fallar con "Undefined constant".
function drawText({ fontFile, textFile, size, y, color = 'white', boxColor = null, boxPad = 0 }) {
  const box = boxColor ? `box=1:boxcolor=${boxColor}:boxborderw=${boxPad}:` : '';
  return (
    `drawtext=fontfile=${fontFile}:textfile=${textFile}:` +
    `fontcolor=${color}:fontsize=${size}:line_spacing=${Math.round(size / 3)}:` +
    `text_align=center:${box}x=(w-text_w)/2:y=${y}`
  );
}

// Plan de render, separado del proceso para poder comprobarlo en los tests sin
// ffmpeg: qué ficheros de texto se escriben y con qué filtros se compone.
function buildPlan(ad, { fontFile, textDir }) {
  const style = styleFor(ad.style);
  const textFiles = {
    headline: path.join(textDir, 'headline.txt'),
    claim: path.join(textDir, 'claim.txt'),
    cta: path.join(textDir, 'cta.txt'),
    brand: path.join(textDir, 'brand.txt'),
  };
  const contents = {
    headline: wrapText(ad.business.name, 16),
    claim: wrapText(ad.business.claim, 24),
    cta: wrapText(ad.business.cta || 'Ver más', 18),
    brand: 'TAK TAK\n',
  };

  // Con foto de fondo las capas van semitransparentes: si fueran opacas, el
  // dibujo taparía la imagen y el vídeo saldría igual que sin ella.
  const hasImage = Boolean(ad.imageUrl);
  const baseAlpha = hasImage ? '0.45' : '1';
  const panelAlpha = hasImage ? '0.6' : '1';

  const filters = [
    `drawbox=x=0:y=0:w=iw:h=ih:color=${style.bg}@${baseAlpha}:t=fill`,
    `drawbox=x=0:y=0:w=iw:h=ih*0.62:color=${style.panel}@${panelAlpha}:t=fill`,
    `drawbox=x=0:y=ih*0.62:w=iw:h=6:color=${style.accent}@1:t=fill`,
    drawText({
      fontFile,
      textFile: textFiles.headline,
      size: 58,
      y: 'h*0.16',
    }),
  ];
  if (contents.claim) {
    filters.push(
      drawText({ fontFile, textFile: textFiles.claim, size: 32, y: 'h*0.34', color: '0xe9e4ff' })
    );
  }
  filters.push(
    drawText({
      fontFile,
      textFile: textFiles.cta,
      size: 34,
      y: 'h*0.68',
      color: '0x0b0714',
      boxColor: style.accent,
      boxPad: 22,
    }),
    drawText({ fontFile, textFile: textFiles.brand, size: 26, y: 'h-th-56', color: '0xc9c2e0' }),
    // Solo fundido de salida: con fundido de entrada, el fotograma que se ve
    // cuando el vídeo está parado (y el que usa el navegador como miniatura)
    // es negro, y parece que el anuncio no se ha generado.
    `fade=t=out:st=${Math.max(0, ad.durationSeconds - 0.8)}:d=0.8`
  );

  return {
    textFiles,
    contents,
    filter:
      (hasImage
        ? `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT},`
        : '') + filters.join(','),
  };
}

function ffmpegArgs({ plan, inputArgs, outputPath, durationSeconds }) {
  return [
    '-y',
    ...inputArgs,
    '-t', String(durationSeconds),
    '-r', String(FPS),
    '-vf', plan.filter,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '23',
    '-pix_fmt', 'yuv420p',
    '-threads', '1',
    '-movflags', '+faststart',
    '-an',
    outputPath,
  ];
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile(env.ffmpegPath || 'ffmpeg', args, { timeout: 120_000 }, (err, _stdout, stderr) => {
      if (err) {
        reject(new Error(String(stderr || err.message).slice(-500)));
        return;
      }
      resolve();
    });
  });
}

async function downloadImage(url, dest) {
  if (!/^https?:\/\//i.test(url)) throw new HttpError(400, 'La imagen debe ser una URL http(s)');
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new HttpError(400, `No se pudo descargar la imagen (${res.status})`);
  const type = String(res.headers.get('content-type') || '');
  if (!type.startsWith('image/')) throw new HttpError(400, 'La URL no devuelve una imagen');
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'La imagen supera 5 MB');
  await fs.writeFile(dest, buffer);
  return dest;
}

// Guarda el MP4 en el bucket si está configurado y, si no, en el disco local,
// igual que el resto de subidas: en desarrollo no hace falta S3 para probar.
async function storeRendered(filePath) {
  const key = `ads/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.mp4`;
  if (storageService.isConfigured()) {
    return storageService.putFile(filePath, key);
  }
  await fs.mkdir(env.uploadsDir, { recursive: true });
  const filename = path.basename(key);
  await fs.copyFile(filePath, path.join(env.uploadsDir, filename));
  return `/uploads/${filename}`;
}

async function render(adId) {
  const ad = await AdVideo.findById(adId);
  if (!ad) return;

  await AdVideo.updateOne({ _id: ad._id }, { $set: { status: 'rendering', error: '' } });

  const dir = path.join(env.uploadsDir, `ad-${ad._id}-${crypto.randomBytes(4).toString('hex')}`);
  try {
    await fs.mkdir(dir, { recursive: true });
    const fontFile = await resolveBrandFont();
    if (!fontFile) throw new HttpError(503, 'El servidor no tiene fuentes para dibujar el texto');

    const plan = buildPlan(ad, { fontFile, textDir: dir });
    await Promise.all(
      Object.entries(plan.contents).map(([name, value]) => fs.writeFile(plan.textFiles[name], value))
    );

    const outputPath = path.join(dir, 'ad.mp4');
    const inputArgs = [];
    if (ad.imageUrl) {
      const imagePath = await downloadImage(ad.imageUrl, path.join(dir, 'bg.img'));
      inputArgs.push('-loop', '1', '-i', imagePath);
    } else {
      inputArgs.push('-f', 'lavfi', '-i', `color=c=${styleFor(ad.style).bg}:s=${WIDTH}x${HEIGHT}`);
    }

    await runFfmpeg(ffmpegArgs({ plan, inputArgs, outputPath, durationSeconds: ad.durationSeconds }));

    const videoUrl = await storeRendered(outputPath);
    await AdVideo.updateOne(
      { _id: ad._id },
      { $set: { status: 'ready', videoUrl, error: '' } }
    );
  } catch (err) {
    const message = err instanceof HttpError ? err.message : `No se pudo renderizar: ${err.message}`;
    await AdVideo.updateOne({ _id: ad._id }, { $set: { status: 'failed', error: message } });
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

// Un render a la vez: el plan gratuito de Render tiene 512 MB y dos ffmpeg en
// paralelo lo tumban. La cola es una cadena de promesas, no un worker aparte.
let queue = Promise.resolve();

function enqueue(adId) {
  queue = queue.then(() => render(adId)).catch(() => {});
  return queue;
}

async function waitForIdle() {
  await queue;
}

async function assertRenderAvailable() {
  if (!(await hasFfmpeg())) {
    throw new HttpError(503, 'El render de vídeo no está disponible en este servidor');
  }
}

function cleanBusiness(input = {}) {
  const business = {
    name: String(input.name || '').trim().slice(0, 60),
    claim: String(input.claim || '').trim().slice(0, 90),
    cta: String(input.cta || 'Ver más').trim().slice(0, 40),
    url: String(input.url || '').trim().slice(0, 300),
    phone: String(input.phone || '').trim().slice(0, 30),
  };
  if (business.name.length < 2) throw new HttpError(400, 'Falta el nombre del negocio');
  if (business.url && !/^https?:\/\//i.test(business.url)) {
    throw new HttpError(400, 'El enlace debe empezar por http:// o https://');
  }
  return business;
}

async function createAd({ ownerId, apiKey, business, style, imageUrl, source, origin }) {
  await assertRenderAvailable();
  const ad = await AdVideo.create({
    owner: ownerId,
    apiKey: apiKey ? apiKey._id : null,
    business: cleanBusiness(business),
    style: STYLES[style] ? style : 'violeta',
    imageUrl: imageUrl ? String(imageUrl).slice(0, 500) : '',
    source: source === 'embed' ? 'embed' : 'api',
    origin: origin ? String(origin).slice(0, 200) : '',
  });
  enqueue(ad._id);
  return ad;
}

async function getAd(ownerId, id) {
  const ad = await AdVideo.findOne({ _id: id, owner: ownerId });
  if (!ad) throw new HttpError(404, 'Vídeo no encontrado');
  return ad;
}

async function listAds(ownerId, limit = 20) {
  return AdVideo.find({ owner: ownerId }).sort({ createdAt: -1 }).limit(Math.min(limit, 50));
}

function publicView(ad) {
  return {
    id: String(ad._id),
    status: ad.status,
    business: ad.business,
    style: ad.style,
    videoUrl: ad.videoUrl || null,
    error: ad.error || null,
    durationSeconds: ad.durationSeconds,
    createdAt: ad.createdAt,
    // Lo que se le factura: usuarios registrados desde el banner a 0,05 € cada
    // uno. Se enseña aquí para que el anunciante vea a qué está pagando.
    billing: billingView(ad),
  };
}

// Banner que ven los usuarios en la app. Se elige al azar entre los anuncios
// ya renderizados y publicados por un administrador: si se enseñaran todos en
// orden, el primero se comería todas las impresiones.
async function pickBanner() {
  const [ad] = await AdVideo.aggregate([
    { $match: { status: 'ready', videoUrl: { $ne: '' }, publishedAt: { $ne: null } } },
    { $sample: { size: 1 } },
  ]);
  if (!ad) return null;
  await AdVideo.updateOne({ _id: ad._id }, { $inc: { impressions: 1 } });
  return bannerView(ad);
}

// Los clics se cuentan sin sesión: el banner lo ve cualquiera y el clic es la
// única señal de si el anuncio funciona. Solo cuenta si sigue publicado.
async function registerClick(id) {
  const ad = await AdVideo.findOneAndUpdate(
    { _id: id, publishedAt: { $ne: null } },
    { $inc: { clicks: 1 } }
  );
  if (!ad) throw new HttpError(404, 'Anuncio no encontrado');
  return { ok: true };
}

async function setPublished(id, published) {
  const ad = await AdVideo.findByIdAndUpdate(
    id,
    { $set: { publishedAt: published ? new Date() : null } },
    { new: true }
  );
  if (!ad) throw new HttpError(404, 'Anuncio no encontrado');
  if (published && ad.status !== 'ready') {
    throw new HttpError(409, 'El vídeo aún no está listo para publicarse');
  }
  return ad;
}

async function listForAdmin(limit = 50) {
  return AdVideo.find().sort({ createdAt: -1 }).limit(limit);
}

function bannerView(ad) {
  return {
    id: String(ad._id),
    business: {
      name: ad.business.name,
      claim: ad.business.claim || '',
      cta: ad.business.cta || 'Ver más',
      url: ad.business.url || '',
    },
    style: ad.style,
    videoUrl: ad.videoUrl,
    durationSeconds: ad.durationSeconds,
  };
}

/* ------------------------------------------------------------------ */
/* Cobro por registro                                                  */
/* ------------------------------------------------------------------ */
//
// El banner no se cobra por impresión ni por clic: se cobra por usuario que se
// registra. Un clic que no acaba en cuenta no vale nada para el anunciante, así
// que cobrarlo sería vender humo.
//
// Cómo se ata el registro al anuncio: `GET /r/:id` deja una cookie con el id del
// anuncio y redirige a la web del cliente. Cuando esa persona se registra en
// TAK TAK desde el mismo navegador, `attributeSignup` mira la cookie y apunta el
// registro en el anuncio.

const SIGNUP_COOKIE = 'tt_ad';

function cookieValue(req, name) {
  const header = req.headers?.cookie;
  if (!header) return '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function adIdFromRequest(req) {
  const value = cookieValue(req, SIGNUP_COOKIE);
  return mongoose.isValidObjectId(value) ? value : null;
}

function signupCookie(id) {
  const maxAge = Math.max(1, env.ads.attributionDays) * 24 * 60 * 60;
  return [
    `${SIGNUP_COOKIE}=${id}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
    env.nodeEnv === 'production' ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

/**
 * Apunta un registro al anuncio del que vino el usuario y lo factura.
 *
 * Es idempotente por usuario (`attributedUsers`): si la misma cuenta vuelve a
 * registrarse o a tocar el banner, no se cobra dos veces. Devuelve `null` si el
 * anuncio ya no está publicado, para no facturar por algo que ya no se enseña.
 */
async function attributeSignup(adId, userId) {
  if (!adId || !userId) return null;
  const price = Math.max(0, Number(env.ads.pricePerSignupCents) || 0);
  const ad = await AdVideo.findOneAndUpdate(
    {
      _id: adId,
      publishedAt: { $ne: null },
      attributedUsers: { $ne: userId },
    },
    {
      $inc: { registrations: 1, billedCents: price },
      $addToSet: { attributedUsers: userId },
    },
    { new: true }
  );
  return ad || null;
}

function billingView(ad) {
  return {
    registrations: ad.registrations || 0,
    billedCents: ad.billedCents || 0,
    pricePerSignupCents: Math.max(0, Number(env.ads.pricePerSignupCents) || 0),
  };
}

module.exports = {
  STYLES,
  buildPlan,
  ffmpegArgs,
  createAd,
  getAd,
  listAds,
  publicView,
  wrapText,
  enqueue,
  waitForIdle,
  assertRenderAvailable,
  pickBanner,
  registerClick,
  adIdFromRequest,
  signupCookie,
  attributeSignup,
  billingView,
  setPublished,
  listForAdmin,
};
