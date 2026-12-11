import test from 'node:test';
import assert from 'node:assert/strict';
import { isRoomView } from '../src/lib/rooms.js';

// La barra inferior se pliega en las salas y se queda en el panel principal.
// Si alguien añade una pantalla nueva y no la clasifica, se ve aquí.

test('el panel principal no es una sala', () => {
  assert.equal(isRoomView('feed'), false);
});

test('la pantalla de acceso no es una sala', () => {
  assert.equal(isRoomView('acceso'), false);
});

const SALAS = [
  'poker',
  'profile',
  'messages',
  'upload',
  'wallet',
  'tienda',
  'settings',
  'squads',
  'health',
  'blocked',
  'apikeys',
  'explore',
  'public-profile',
  'verification',
  'activity',
  'admin',
];

for (const view of SALAS) {
  test(`${view} es una sala: la barra se aparta`, () => {
    assert.equal(isRoomView(view), true);
  });
}
