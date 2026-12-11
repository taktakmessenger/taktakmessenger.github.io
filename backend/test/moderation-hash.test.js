const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { connectTestDb, resetDb, disconnectTestDb, app, registerUser } = require('./helpers');
const User = require('../src/models/User');
const Video = require('../src/models/Video');
const BlockedHash = require('../src/models/BlockedHash');
const moderationHashService = require('../src/services/moderationHashService');
const { signToken } = require('../src/utils/tokens');

test.before(async () => connectTestDb());
test.beforeEach(async () => resetDb());
test.after(async () => disconnectTestDb());

// El rol viaja dentro del token, así que se crea la cuenta ya como admin: subir
// el rol en la base después no cambia el token que ya se emitió.
async function makeAdmin() {
  const suffix = Math.random().toString(36).slice(2, 8);
  const admin = await User.create({
    username: `admin_${suffix}`,
    email: `admin_${suffix}@example.com`,
    password: 'clave12345',
    role: 'admin',
  });
  return { token: signToken(admin), user: admin };
}

// Cada subida usa bytes distintos por defecto: dos pruebas seguidas con el mismo
// contenido se bloquearían entre ellas al compartir huella.
function upload(agent, token, body = `contenido-${crypto.randomUUID()}`) {
  return agent
    .post('/api/videos/upload')
    .set('Authorization', `Bearer ${token}`)
    .field('title', 'Clip')
    .attach('video', Buffer.from(body), 'clip.mp4');
}

test('hashFile devuelve el SHA-256 del archivo', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'taktak-hash-'));
  const file = path.join(dir, 'clip.bin');
  await fs.promises.writeFile(file, 'taktak');
  const expected = crypto.createHash('sha256').update('taktak').digest('hex');
  assert.equal(await moderationHashService.hashFile(file), expected);
  await fs.promises.rm(dir, { recursive: true, force: true });
});

test('hashFile falla si el archivo no existe', async () => {
  await assert.rejects(() => moderationHashService.hashFile('/no/existe/clip.mp4'));
});

test('bloquear dos veces la misma huella no duplica ni falla', async () => {
  const hash = 'a'.repeat(64);
  await moderationHashService.blockHash({ hash, reason: 'primera' });
  await moderationHashService.blockHash({ hash: hash.toUpperCase(), reason: 'segunda' });
  assert.equal(await BlockedHash.countDocuments(), 1);
  assert.equal(await moderationHashService.isBlocked(hash), true);
  assert.equal((await BlockedHash.findOne()).reason, 'segunda');
});

test('una huella sin bloquear no lo está, y se puede quitar de la lista', async () => {
  const hash = 'b'.repeat(64);
  assert.equal(await moderationHashService.isBlocked(hash), false);
  await moderationHashService.blockHash({ hash });
  assert.equal((await moderationHashService.unblockHash(hash)).removed, true);
  assert.equal(await moderationHashService.isBlocked(hash), false);
});

test('una subida guarda la huella pero no la expone en la API', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const res = await upload(agent, user.token, 'clip-unico');

  assert.equal(res.status, 201);
  assert.equal(res.body.video.contentHash, undefined);

  const stored = await Video.findById(res.body.video._id);
  assert.equal(
    stored.contentHash,
    crypto.createHash('sha256').update('clip-unico').digest('hex')
  );
});

test('un archivo bloqueado no se puede volver a subir', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const first = await upload(agent, user.token, 'mismo-archivo');
  assert.equal(first.status, 201);

  const stored = await Video.findById(first.body.video._id);
  await moderationHashService.blockHash({ hash: stored.contentHash, reason: 'prueba' });

  const second = await upload(agent, user.token, 'mismo-archivo');
  assert.equal(second.status, 403);
  assert.match(second.body.error, /bloqueado por moderación/i);
  // El rechazo no deja un vídeo a medias.
  assert.equal(await Video.countDocuments(), 1);
});

test('rechazar un vídeo bloquea su archivo para futuras subidas', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const admin = await makeAdmin();
  const res = await upload(agent, user.token, 'contenido-rechazado');

  const decision = await agent
    .patch(`/api/admin/videos/${res.body.video._id}/moderate`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'rejected' });
  assert.equal(decision.status, 200);

  const stored = await Video.findById(res.body.video._id);
  assert.equal(await moderationHashService.isBlocked(stored.contentHash), true);

  const retry = await upload(agent, user.token, 'contenido-rechazado');
  assert.equal(retry.status, 403);
});

test('aprobar un vídeo no bloquea nada', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const admin = await makeAdmin();
  const res = await upload(agent, user.token, 'contenido-aprobado');

  await agent
    .patch(`/api/admin/videos/${res.body.video._id}/moderate`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'approved' });

  assert.equal(await BlockedHash.countDocuments(), 0);
});

test('el administrador puede listar, añadir y quitar huellas', async () => {
  const agent = app();
  const admin = await makeAdmin();
  const hash = 'c'.repeat(64);

  const added = await agent
    .post('/api/admin/blocked-hashes')
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ hash, reason: 'lista externa' });
  assert.equal(added.status, 201);
  assert.equal(added.body.hash.hash, hash);

  const listed = await agent
    .get('/api/admin/blocked-hashes')
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.hashes.length, 1);

  const removed = await agent
    .delete(`/api/admin/blocked-hashes/${hash}`)
    .set('Authorization', `Bearer ${admin.token}`);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.removed, true);
  assert.equal(await BlockedHash.countDocuments(), 0);
});

test('una huella con formato raro se rechaza', async () => {
  const agent = app();
  const admin = await makeAdmin();
  const res = await agent
    .post('/api/admin/blocked-hashes')
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ hash: 'no-es-una-huella' });
  assert.equal(res.status, 400);
});

test('la lista de huellas es solo para administradores', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const res = await agent
    .get('/api/admin/blocked-hashes')
    .set('Authorization', `Bearer ${user.token}`);
  assert.equal(res.status, 403);
});
