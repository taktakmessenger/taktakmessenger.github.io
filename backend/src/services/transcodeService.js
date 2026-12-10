const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const ffmpeg = require('fluent-ffmpeg');
const env = require('../config/env');

// A system ffmpeg is an optional dependency. We resolve the binary once and
// cache the answer, so a deployment without ffmpeg can still accept uploads
// (the original file is served as-is) instead of failing every request.
let ffmpegAvailable = null;

// `fs.access('ffmpeg')` would resolve relative to the process cwd and fail for
// the default bare command name, silently disabling HLS everywhere. A bare
// name has to be looked up on PATH by actually invoking it.
function canRun(binary) {
  return new Promise((resolve) => {
    if (path.isAbsolute(binary)) {
      fs.access(binary).then(() => resolve(true)).catch(() => resolve(false));
      return;
    }
    execFile(binary, ['-version'], { timeout: 5000 }, (err) => resolve(!err));
  });
}

async function hasFfmpeg() {
  if (ffmpegAvailable !== null) return ffmpegAvailable;
  if (!env.transcodeEnabled) {
    ffmpegAvailable = false;
    return false;
  }

  ffmpegAvailable = await canRun(env.ffmpegPath);

  if (!ffmpegAvailable) {
    console.warn(
      '[transcode] ffmpeg no disponible o TRANSCODE_ENABLED!=true: los videos se servirán sin HLS'
    );
  }
  return ffmpegAvailable;
}

// Kept in one place so the size of the generated renditions cannot drift
// between the playlist and the segment filenames.
const RENDITIONS = [{ name: '480p', width: 480, height: 854, bitrate: '800k' }];

const THUMBNAIL_SIZE = { width: 480, height: 854 };

// Scales to fit inside the target box and pads the remainder. A plain
// `-s WxH` would stretch a landscape clip into the vertical frame and
// distort it; fitting and padding keeps the picture correct, letterboxed.
function scalePadFilter(width, height) {
  return (
    `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`
  );
}

// --- Marca de TAK TAK -------------------------------------------------------
//
// Un vídeo bajado de otra red llega con su marca y sus metadatos. La marca
// pegada en los píxeles no se puede quitar sin recodificar a peor calidad, pero
// sí se hacen las dos cosas que se pidieron: se borra todo rastro en los
// metadatos (nombre, autor, etiquetas, herramienta) y se deja encima la marca
// de TAK TAK con el @usuario, como hace la otra red pero con la identidad de
// aquí.
const BRAND_FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
];

let brandFont = null;

async function resolveBrandFont() {
  if (brandFont !== null) return brandFont;
  for (const candidate of BRAND_FONT_CANDIDATES) {
    try {
      await fs.access(candidate);
      brandFont = candidate;
      return brandFont;
    } catch {
      // Se prueba el siguiente candidato.
    }
  }
  console.warn('[transcode] sin fuente para la marca: los vídeos se limpiarán pero sin marca');
  brandFont = false;
  return brandFont;
}

// El texto de la marca va en un fichero porque `textfile` evita escapar el
// @usuario: dentro de una cadena de filtros, `:`, `%` o una coma lo romperían.
// Se limpian esos caracteres del nombre para que no puedan romper el filtro.
function brandLines(username) {
  const handle = String(username || '').replace(/[\s:%,'\\]/g, '').slice(0, 40);
  return [handle ? `@${handle}` : null, 'TAK TAK'].filter(Boolean);
}

function brandText(username) {
  return `${brandLines(username).join('\n')}\n`;
}

async function writeBrandText(targetDir, username) {
  const file = path.join(targetDir, 'brand.txt');
  await fs.writeFile(file, brandText(username));
  return file;
}

// Placa abajo a la izquierda con el @usuario y "TAK TAK". Va casi opaca a
// propósito: una placa translúcida deja ver a través la marca que traiga el
// vídeo, y el objetivo es taparla. El color es el fondo oscuro de la app, así
// que la placa no desentona con la identidad de TAK TAK.
//
// El tamaño de letra se calcula para que la línea más larga quepa en el 70% del
// ancho: con el nombre de usuario más largo permitido, un tamaño fijo se saldría
// del cuadro.
function watermarkFilter(fontFile, textFile, lines, width, height) {
  const longest = Math.max(...lines.map((line) => line.length), 1);
  const byHeight = Math.round(height / 24);
  const byWidth = Math.floor((width * 0.7) / (longest * 0.62));
  const size = Math.max(16, Math.min(byHeight, byWidth));
  const border = Math.round(size / 2);
  const margin = Math.round(size * 0.9);
  return (
    `drawtext=fontfile=${fontFile}:textfile=${textFile}:` +
    `fontcolor=white:fontsize=${size}:line_spacing=${Math.round(size / 4)}:` +
    `box=1:boxcolor=0x140826@0.95:boxborderw=${border}:` +
    `text_align=left:x=${margin}:y=h-th-${margin}`
  );
}

// Opciones que mantienen el pico de memoria de libx264 lo más bajo posible: el
// plan gratuito de Render tiene 512 MB y un transcode con los ajustes por
// defecto se acerca a los 200 MB, que junto al resto de la app provoca
// `oomKilled`. `veryfast`, un solo hilo y un lookahead corto sin B-frames bajan
// ese pico a ~120 MB. El lookahead y los B-frames son lo que más RAM pide.
const TRANSCODE_MEMORY_OPTIONS = [
  '-preset',
  'veryfast',
  '-threads',
  '1',
  '-x264-params',
  'rc-lookahead=10:sync-lookahead=0:bframes=0:ref=1',
];

// Opciones que borran todo rastro en los metadatos. `bitexact` evita además que
// el muxer escriba su propia firma, así que no queda ni el nombre del archivo
// original ni la herramienta con la que se procesó.
const CLEAN_METADATA_OPTIONS = [
  '-map_metadata',
  '-1',
  '-fflags',
  '+bitexact',
  '-flags:v',
  '+bitexact',
  '-flags:a',
  '+bitexact',
];

// Reescribe el contenedor sin tocar los códecs (`-c copy`) para dejar el
// archivo sin metadatos. Al no recodificar, la calidad es idéntica y es rápido.
//
// Se escribe en un temporal y se renombra: si ffmpeg falla a medias, el archivo
// bueno sigue en su sitio en lugar de quedar truncado. Un fallo aquí no debe
// tumbar el resto del proceso, así que se traga el error y se avisa.
function cleanMetadata(inputPath) {
  const tempPath = `${inputPath}.clean${path.extname(inputPath) || '.mp4'}`;
  return new Promise((resolve) => {
    ffmpeg(inputPath)
      .setFfmpegPath(env.ffmpegPath)
      .outputOptions(['-c', 'copy', ...CLEAN_METADATA_OPTIONS])
      .output(tempPath)
      .on('end', async () => {
        try {
          await fs.rename(tempPath, inputPath);
        } catch (err) {
          console.warn('[transcode] no se pudo reemplazar el original limpio:', err.message);
          await fs.rm(tempPath, { force: true }).catch(() => {});
        }
        resolve();
      })
      .on('error', async (err) => {
        console.warn('[transcode] no se pudieron limpiar los metadatos:', err.message);
        await fs.rm(tempPath, { force: true }).catch(() => {});
        resolve();
      })
      .run();
  });
}

// Descarga una pista remota a un archivo temporal para poder mezclarla.
//
// ffmpeg sabe leer URLs, pero descargar antes es más robusto: el filtro recorre
// el audio varias veces (una por rendición) y con la URL haría una petición por
// cada pasada. Además, la pista del catálogo vive en Wikimedia y no queremos
// castigar ese servidor con descargas repetidas. Si falla, se devuelve null y
// el vídeo se transcodifica sin música en vez de fallar entero.
async function fetchRemoteAudio(url, destDir) {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length === 0) return null;
    await fs.mkdir(destDir, { recursive: true });
    const ext = path.extname(new URL(url).pathname) || '.mp3';
    const target = path.join(destDir, `music${ext}`);
    await fs.writeFile(target, buffer);
    return target;
  } catch (err) {
    console.warn('[transcode] no se pudo descargar la música:', err.message);
    return null;
  }
}

function variantDir(baseDir, name) {
  return path.join(baseDir, name);
}

/**
 * Devuelve la URL del audio de la pista elegida para un vídeo, o null.
 *
 * Se resuelve aquí y no en el llamador para que `startTranscode` no tenga que
 * saber del modelo `Sound`. Acepta el vídeo con `sound` como id o ya poblado:
 * el reproceso lo tiene como id y la subida también, pero poblado evita otra
 * consulta si algún día se pasa así.
 */
async function resolveMusicUrl(video) {
  const sound = video?.sound;
  if (!sound) return null;
  if (typeof sound === 'object' && sound.audioUrl) return sound.audioUrl;
  try {
    const Sound = require('../models/Sound');
    const found = await Sound.findById(sound).select('audioUrl');
    return found?.audioUrl || null;
  } catch {
    return null;
  }
}

/**
 * Transcode an uploaded file into a multi-bitrate HLS ladder and grab a
 * thumbnail. Returns null when ffmpeg is unavailable so callers can fall back
 * to the original upload.
 *
 * `username` es el @usuario que se imprime en la marca de TAK TAK. Sin él, el
 * vídeo se limpia igual pero la marca solo dice "TAK TAK".
 */
async function processVideoToHLS(inputPath, outputDir, videoId, username, musicUrl) {
  if (!(await hasFfmpeg())) return null;

  // El archivo original es el que se sirve tal cual mientras no hay HLS, y es
  // el que se descarga: si llegó con el título, el autor o el enlace de otra
  // red, hay que limpiarlo ahí también. Se hace antes de nada para que ni el
  // probe de duración ni el HLS vean el nombre viejo.
  await cleanMetadata(inputPath);

  const targetDir = path.join(outputDir, videoId);
  await fs.mkdir(targetDir, { recursive: true });

  // La pista elegida se descarga una vez y se reutiliza en cada rendición. Un
  // fallo de red deja el vídeo sin música, nunca sin publicar.
  const musicPath = musicUrl ? await fetchRemoteAudio(musicUrl, targetDir) : null;

  const fontFile = await resolveBrandFont();
  const lines = brandLines(username);
  const brandFile = fontFile ? await writeBrandText(targetDir, username) : null;

  // Generate the poster frame first: it is cheap and useful even if the
  // transcode below fails partway.
  await generateThumbnail(inputPath, targetDir, fontFile, brandFile, lines);

  await Promise.all(
    RENDITIONS.map((rendition) =>
      transcodeVariant(
        inputPath,
        variantDir(targetDir, rendition.name),
        rendition,
        fontFile,
        brandFile,
        lines,
        musicPath
      )
    )
  );

  await writeMasterPlaylist(targetDir);

  return {
    playlistUrl: `/uploads/${videoId}/index.m3u8`,
    thumbnailUrl: `/uploads/${videoId}/thumbnail.jpg`,
    renditions: RENDITIONS.map((r) => r.name),
  };
}

function grabFrame(inputPath, targetDir, seconds, fontFile, brandFile, lines) {
  return new Promise((resolve, reject) => {
    const command = ffmpeg(inputPath).setFfmpegPath(env.ffmpegPath);
    if (seconds > 0) command.seekInput(seconds);

    // La miniatura también lleva la marca: es la carátula del vídeo en el feed,
    // y ahí es donde se ve si el vídeo es de aquí.
    const filters = [scalePadFilter(THUMBNAIL_SIZE.width, THUMBNAIL_SIZE.height)];
    if (fontFile && brandFile) {
      filters.push(
        watermarkFilter(fontFile, brandFile, lines, THUMBNAIL_SIZE.width, THUMBNAIL_SIZE.height)
      );
    }

    command
      .outputOptions([
        '-frames:v 1',
        // Same fit-and-pad filter as the renditions: a bare `-s` would stretch
        // a landscape frame into the vertical box.
        `-vf ${filters.join(',')}`,
        '-q:v 3',
        ...CLEAN_METADATA_OPTIONS,
      ])
      .output(path.join(targetDir, 'thumbnail.jpg'))
      .on('end', resolve)
      .on('error', reject)
      .run();
  });
}

function generateThumbnail(inputPath, targetDir, fontFile, brandFile, lines) {
  // A clip shorter than one second has no frame at 1s, so fall back to the
  // first one rather than leaving the video without a poster.
  return grabFrame(inputPath, targetDir, 1, fontFile, brandFile, lines).catch(() =>
    grabFrame(inputPath, targetDir, 0, fontFile, brandFile, lines)
  );
}

/**
 * Cadena de `filter_complex` que mezcla la música con el audio original.
 *
 * El volumen de la música baja a la mitad para no tapar la voz; el del vídeo se
 * deja igual. `normalize=0` es importante: sin él `amix` divide cada fuente
 * entre el número de entradas y la mezcla sale más floja que cada pista por
 * separado. `duration=first` corta la música a la duración del vídeo.
 *
 * Es una función pura a propósito: así el filtro se prueba sin ffmpeg.
 */
function musicMixFilter() {
  return (
    '[0:a]volume=1.0[orig];' +
    '[1:a]volume=0.5[mus];' +
    '[orig][mus]amix=inputs=2:duration=first:normalize=0[aout]'
  );
}

function transcodeVariant(inputPath, outDir, rendition, fontFile, brandFile, lines, musicPath) {
  const filters = [scalePadFilter(rendition.width, rendition.height)];
  if (fontFile && brandFile) {
    filters.push(watermarkFilter(fontFile, brandFile, lines, rendition.width, rendition.height));
  }

  return fs.mkdir(outDir, { recursive: true }).then(
    () =>
      new Promise((resolve, reject) => {
        const command = ffmpeg(inputPath).setFfmpegPath(env.ffmpegPath);

        // Con música, la salida lleva dos entradas y el vídeo se arma con
        // `filter_complex`: la pista se mezcla con el audio original y se corta
        // a la duración del vídeo (`-shortest`), para que un tema largo no deje
        // un vídeo de 15 s con 3 minutos de audio. Sin música, la ruta de
        // siempre (un solo `-vf`) y nada cambia.
        if (musicPath) {
          command.input(musicPath);
        }

        const outputOptions = [
          // El plan gratuito de Render da 512 MB y cada ffmpeg se lleva su
          // parte. `veryfast`, un solo hilo y un lookahead corto bajan el pico
          // de ~200 MB a ~120 MB, que es lo que deja hueco para el resto de la
          // app. El lookahead y los B-frames son lo que más RAM pide a libx264.
          ...TRANSCODE_MEMORY_OPTIONS,
          // A fixed GOP with scene-cut detection off keeps every segment
          // independently seekable, which is what makes scrubbing work.
          '-g 48',
          '-sc_threshold 0',
          '-map 0:v:0',
        ];

        if (musicPath) {
          outputOptions.push(
            // La mezcla baja la música a la mitad y corta a la duración del
            // vídeo con `-shortest`, para que un tema largo no deje un vídeo de
            // 15 s con 3 minutos de audio.
            '-filter_complex',
            musicMixFilter(),
            '-map [aout]',
            '-shortest'
          );
        } else {
          outputOptions.push('-map 0:a:0?');
        }

        outputOptions.push(
          // Sin subtítulos ni pistas de datos: algunos contenedores de móvil
          // traen pistas que rompen el muxing a MPEG-TS del HLS.
          '-sn',
          '-dn',
          `-vf ${filters.join(',')}`,
          '-c:v:0 libx264',
          `-b:v:0 ${rendition.bitrate}`,
          // Nivel y perfil compatibles con móviles antiguos y con el
          // decodificador por hardware de la mayoría de navegadores.
          '-profile:v high',
          '-pix_fmt yuv420p',
          '-c:a aac',
          '-b:a 128k',
          '-ac 2',
          ...CLEAN_METADATA_OPTIONS,
          '-f hls',
          '-hls_time 4',
          '-hls_playlist_type vod',
          `-hls_segment_filename ${path.join(outDir, 'segment_%03d.ts')}`
        );

        command
          .outputOptions(outputOptions)
          .output(path.join(outDir, 'index.m3u8'))
          .on('end', resolve)
          .on('error', reject)
          .run();
      })
  );
}

async function writeMasterPlaylist(targetDir) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (const rendition of RENDITIONS) {
    const bandwidth = Number.parseInt(rendition.bitrate, 10) * 1000;
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${rendition.width}x${rendition.height}`,
      `${rendition.name}/index.m3u8`
    );
  }
  await fs.writeFile(path.join(targetDir, 'index.m3u8'), `${lines.join('\n')}\n`);
}

// Probe duration so the retention maths in analytics has a denominator.
function probeDuration(inputPath) {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(inputPath, (err, metadata) => {
      if (err || !metadata?.format?.duration) return resolve(null);
      resolve(Number(metadata.format.duration));
    });
  });
}

module.exports = {
  processVideoToHLS,
  probeDuration,
  hasFfmpeg,
  fetchRemoteAudio,
  resolveMusicUrl,
  musicMixFilter,
  RENDITIONS,
  brandText,
  watermarkFilter,
  resolveBrandFont,
  CLEAN_METADATA_OPTIONS,
  TRANSCODE_MEMORY_OPTIONS,
};
