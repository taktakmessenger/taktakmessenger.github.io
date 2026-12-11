import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAX_VIDEO_BYTES,
  checkUploadSize,
  formatBytes,
  uploadFailureMessage,
} from '../src/lib/uploadLimits.js';
import { NO_RESPONSE_MESSAGE } from '../src/api/response.js';

// Los tres casos que producían el "no hay conexión" al publicar: el archivo no
// cabe, la subida se corta a mitad y la respuesta se pierde al final.

test('formatBytes usa unidades legibles', () => {
  assert.equal(formatBytes(900), '900 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5 MB');
  assert.equal(formatBytes(1.5 * 1024 ** 3), '1,5 GB');
});

test('un vídeo por debajo del tope pasa', () => {
  assert.equal(checkUploadSize({ name: 'a.mp4', size: 10 * 1024 * 1024 }, DEFAULT_MAX_VIDEO_BYTES), null);
});

test('un vídeo por encima del tope se explica con cifras', () => {
  const mensaje = checkUploadSize({ name: '1000102099.mp4', size: 300 * 1024 * 1024 });
  assert.match(mensaje, /1000102099\.mp4/);
  assert.match(mensaje, /300 MB/);
  assert.match(mensaje, /200 MB/);
});

test('el tope se puede bajar sin tocar el código', () => {
  const mensaje = checkUploadSize({ name: 'b.mp4', size: 60 * 1024 * 1024 }, 50 * 1024 * 1024);
  assert.match(mensaje, /60 MB/);
  assert.match(mensaje, /50 MB/);
});

test('sin archivo no hay nada que comprobar', () => {
  assert.equal(checkUploadSize(null), null);
});

test('si la subida se corta a mitad, el mensaje dice por dónde iba', () => {
  const mensaje = uploadFailureMessage({ loaded: 42, total: 100 });
  assert.match(mensaje, /42 %/);
  assert.match(mensaje, /200 MB/);
});

test('si llegó casi todo, avisa de que puede estar publicado', () => {
  assert.match(uploadFailureMessage({ loaded: 99, total: 100 }), /se publicó/);
});

test('sin datos de progreso se usa el mensaje de red de siempre', () => {
  assert.equal(uploadFailureMessage({}), NO_RESPONSE_MESSAGE);
});
