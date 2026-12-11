// Política de descarga del feed: qué vídeos bajan segmentos y cuáles se quedan
// con su miniatura. Se sustituye hls.js por un doble que apunta las llamadas,
// porque lo que se comprueba aquí es la decisión, no la reproducción.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./fixtures/hls-stub-loader.mjs', import.meta.url);

const { attachVideoSource, isWarm, PRELOAD_AHEAD } = await import('../src/lib/video.js');
const { calls } = await import('./fixtures/hls-stub.mjs');

const settle = () => new Promise((resolve) => setTimeout(resolve, 25));
const created = () => calls.find((entry) => entry.call === 'new');
const called = (name) => calls.some((entry) => entry.call === name);

const HLS_VIDEO = {
  videoUrl: '/uploads/original.mp4',
  hlsUrl: '/uploads/hls/index.m3u8',
};

test('un vídeo fuera de la ventana crea el reproductor sin pedir nada', async () => {
  calls.length = 0;
  const player = attachVideoSource({ src: '' }, HLS_VIDEO, { autoLoad: false });
  await settle();
  assert.equal(created().config.autoStartLoad, false);
  // Ni manifiesto ni segmentos: la tarjeta lejana se queda con su miniatura.
  assert.equal(called('loadSource'), false);
  assert.equal(called('attachMedia'), false);
  assert.equal(called('startLoad'), false);
  player.destroy();
});

test('setLoading pide el manifiesto una vez y luego para y reanuda', async () => {
  calls.length = 0;
  const player = attachVideoSource({ src: '' }, HLS_VIDEO, { autoLoad: false });
  await settle();

  player.setLoading(true);
  assert.equal(calls.filter((entry) => entry.call === 'loadSource').length, 1);
  assert.equal(called('attachMedia'), true);

  player.setLoading(false);
  assert.equal(called('stopLoad'), true);

  // Reanudar no vuelve a pedir el manifiesto: solo da la orden de seguir.
  player.setLoading(true);
  assert.equal(calls.filter((entry) => entry.call === 'loadSource').length, 1);
  assert.equal(called('startLoad'), true);

  // Un solo reproductor: encender y apagar no tira lo ya descargado.
  assert.equal(calls.filter((entry) => entry.call === 'new').length, 1);
  player.destroy();
});

test('por defecto el reproductor carga en cuanto se crea', async () => {
  calls.length = 0;
  const player = attachVideoSource({ src: '' }, HLS_VIDEO);
  await settle();
  assert.equal(called('loadSource'), true);
  player.destroy();
});

test('destroy suelta el reproductor', async () => {
  calls.length = 0;
  const player = attachVideoSource({ src: '' }, HLS_VIDEO);
  await settle();
  player.destroy();
  assert.equal(called('destroy'), true);
});

test('la ventana caliente es la visible, la de atrás y las de delante', () => {
  assert.equal(isWarm(0, 0), true);
  assert.equal(isWarm(PRELOAD_AHEAD, 0), true);
  assert.equal(isWarm(PRELOAD_AHEAD + 1, 0), false);
  assert.equal(isWarm(-1, 0), false);
  assert.equal(isWarm(4, 5), true);
  assert.equal(isWarm(3, 5), false);
  assert.equal(isWarm(8, 5), false);
});
