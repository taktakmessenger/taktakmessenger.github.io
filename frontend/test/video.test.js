import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCount } from '../src/lib/format.js';
import { attachVideoSource, PRELOAD_AHEAD } from '../src/lib/video.js';

test('formatCount deja los números pequeños tal cual', () => {
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(7), '7');
  assert.equal(formatCount(999), '999');
});

test('formatCount abrevia miles con una cifra decimal', () => {
  assert.equal(formatCount(1000), '1 mil');
  assert.equal(formatCount(1200), '1,2 mil');
  assert.equal(formatCount(12345), '12 mil');
  assert.equal(formatCount(1500000), '1,5 M');
  assert.equal(formatCount(2000000), '2 M');
});

test('formatCount tolera valores vacíos o basura', () => {
  assert.equal(formatCount(undefined), '0');
  assert.equal(formatCount(null), '0');
  assert.equal(formatCount('no es un número'), '0');
  assert.equal(formatCount('1500'), '1,5 mil');
});

test('attachVideoSource reproduce un fichero suelto directamente', () => {
  const el = { src: '', canPlayType: () => '' };
  const player = attachVideoSource(el, { videoUrl: '/uploads/v.mp4' });
  assert.equal(el.src, '/uploads/v.mp4');
  // Sin segmentos que gobernar, encender y apagar la descarga no hacen nada,
  // pero el mando existe para que quien llama no tenga que distinguir casos.
  assert.equal(typeof player.setLoading, 'function');
  assert.doesNotThrow(() => player.setLoading(false));
  assert.doesNotThrow(() => player.destroy());
});

test('attachVideoSource prefiere la escalera HLS al original', async () => {
  const el = { src: '/uploads/original.mp4', canPlayType: () => '' };
  const player = attachVideoSource(el, {
    videoUrl: '/uploads/original.mp4',
    hlsUrl: '/uploads/hls/master.m3u8',
  });
  // Hasta que hls.js se cargue (import dinámico), el original sigue puesto: si
  // se borrara antes, el vídeo parpadearía a negro.
  assert.equal(el.src, '/uploads/original.mp4');
  assert.equal(typeof player.destroy, 'function');
  assert.doesNotThrow(() => player.destroy());
});

test('attachVideoSource no falla sin elemento ni vídeo', () => {
  for (const player of [
    attachVideoSource(null, { videoUrl: '/x.mp4' }),
    attachVideoSource({}, null),
    attachVideoSource(null, null),
  ]) {
    assert.equal(typeof player.setLoading, 'function');
    assert.doesNotThrow(() => player.setLoading(true));
    assert.doesNotThrow(() => player.destroy());
  }
});

test('attachVideoSource apaga la descarga sin esperar a hls.js', () => {
  // En Node hls.js no puede reproducir y se cae al original, así que aquí solo
  // se comprueba el contrato: pedir que no cargue no revienta ni arranca nada.
  const el = { src: '', canPlayType: () => '' };
  const player = attachVideoSource(
    el,
    { videoUrl: '/uploads/original.mp4', hlsUrl: '/uploads/hls/index.m3u8' },
    { autoLoad: false }
  );
  assert.doesNotThrow(() => player.setLoading(false));
  assert.doesNotThrow(() => player.setLoading(true));
  player.destroy();
});

test('el feed precarga dos vídeos por delante del visible', () => {
  assert.equal(PRELOAD_AHEAD, 2);
});

test('attachVideoSource cae al original si el HLS no se puede reproducir', async () => {
  // En Node no hay MediaSource ni `canPlayType`, así que hls.js no puede
  // reproducir: el reproductor debe caer al fichero original en vez de quedarse
  // en negro. Es el mismo camino que se recorre cuando el bucket bloquea el HLS
  // por CORS.
  const el = { src: '', canPlayType: () => '' };
  attachVideoSource(el, { videoUrl: '/uploads/original.mp4', hlsUrl: '/uploads/hls/index.m3u8' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(el.src, '/uploads/original.mp4');
});
