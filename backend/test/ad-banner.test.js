// Banner publicitario que ven los usuarios en el feed: solo salen anuncios
// renderizados y publicados por un administrador, y las impresiones y los
// clics se cuentan para saber si el anuncio funciona.
const test = require('node:test');
const assert = require('node:assert/strict');

const { connectTestDb, resetDb, disconnectTestDb, app, registerUser } = require('./helpers');
const AdVideo = require('../src/models/AdVideo');
const User = require('../src/models/User');
const adVideoService = require('../src/services/adVideoService');
const { signToken } = require('../src/utils/tokens');

test.before(async () => connectTestDb());
test.beforeEach(async () => resetDb());
test.after(async () => disconnectTestDb());

async function makeAd(overrides = {}) {
  const owner = await registerUser(app());
  return AdVideo.create({
    owner: owner.user.id,
    business: { name: 'Panadería Sol', claim: 'Pan caliente', cta: 'Pide ya', url: 'https://sol.example' },
    status: 'ready',
    videoUrl: '/uploads/anuncio.mp4',
    ...overrides,
  });
}

async function makeAdminToken() {
  const admin = await User.create({
    username: 'admin_ads',
    email: 'admin_ads@example.com',
    password: 'clave12345',
    role: 'admin',
  });
  return signToken(admin);
}

test('sin anuncios publicados el banner viene vacío', async () => {
  await makeAd(); // listo, pero sin publicar
  const res = await app().get('/api/ads/banner');
  assert.equal(res.status, 200);
  assert.equal(res.body.ad, null);
});

test('el banner sirve un anuncio publicado y cuenta la impresión', async () => {
  const ad = await makeAd({ publishedAt: new Date() });

  const res = await app().get('/api/ads/banner');
  assert.equal(res.status, 200);
  assert.equal(res.body.ad.id, String(ad._id));
  assert.equal(res.body.ad.business.name, 'Panadería Sol');
  assert.equal(res.body.ad.videoUrl, '/uploads/anuncio.mp4');

  const saved = await AdVideo.findById(ad._id);
  assert.equal(saved.impressions, 1);
});

test('un anuncio sin vídeo no se publica en el banner', async () => {
  await makeAd({ publishedAt: new Date(), videoUrl: '' });
  const res = await app().get('/api/ads/banner');
  assert.equal(res.body.ad, null);
});

test('el clic se cuenta y se ignora si el anuncio se despublicó', async () => {
  const ad = await makeAd({ publishedAt: new Date() });
  const agent = app();

  const first = await agent.post(`/api/ads/${ad._id}/click`);
  assert.equal(first.status, 200);
  assert.equal((await AdVideo.findById(ad._id)).clicks, 1);

  await AdVideo.updateOne({ _id: ad._id }, { $set: { publishedAt: null } });
  const second = await agent.post(`/api/ads/${ad._id}/click`);
  assert.equal(second.status, 404);
  assert.equal((await AdVideo.findById(ad._id)).clicks, 1);
});

test('solo un administrador publica anuncios, y no antes de estar listos', async () => {
  const ad = await makeAd({ status: 'rendering' });
  const token = await makeAdminToken();
  const agent = app();

  const anonymous = await agent.patch(`/api/admin/ads/${ad._id}/publish`).send({ published: true });
  assert.equal(anonymous.status, 401);

  const early = await agent
    .patch(`/api/admin/ads/${ad._id}/publish`)
    .set('Authorization', `Bearer ${token}`)
    .send({ published: true });
  assert.equal(early.status, 409);

  await AdVideo.updateOne({ _id: ad._id }, { $set: { status: 'ready' } });
  const ok = await agent
    .patch(`/api/admin/ads/${ad._id}/publish`)
    .set('Authorization', `Bearer ${token}`)
    .send({ published: true });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.ad.publishedAt);

  const list = await agent.get('/api/admin/ads').set('Authorization', `Bearer ${token}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.ads.length, 1);

  const off = await agent
    .patch(`/api/admin/ads/${ad._id}/publish`)
    .set('Authorization', `Bearer ${token}`)
    .send({ published: false });
  assert.equal(off.status, 200);
  assert.equal(off.body.ad.publishedAt, null);
});

/* ------------------------------------------------------------------ */
/* Cobro por usuario registrado                                        */
/* ------------------------------------------------------------------ */

test('el enlace del banner deja la cookie de atribución y redirige a la web', async () => {
  const ad = await makeAd({ publishedAt: new Date() });
  const res = await app().get(`/r/${ad._id}`);

  assert.equal(res.status, 302);
  assert.equal(res.headers.location, 'https://sol.example');
  assert.match(res.headers['set-cookie'].join(';'), new RegExp(`tt_ad=${ad._id}`));
  assert.equal((await AdVideo.findById(ad._id)).clicks, 1);
});

test('un anuncio despublicado no cuenta clics ni deja cookie', async () => {
  const ad = await makeAd();
  const res = await app().get(`/r/${ad._id}`);

  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/');
  assert.equal(res.headers['set-cookie'], undefined);
  assert.equal((await AdVideo.findById(ad._id)).clicks, 0);
});

test('registrarse con la cookie del banner apunta el registro y lo factura', async () => {
  const ad = await makeAd({ publishedAt: new Date() });
  const agent = app();

  await agent.post('/api/auth/register').set('Cookie', `tt_ad=${ad._id}`).send({
    username: 'nuevo_1',
    email: 'nuevo_1@example.com',
    password: 'secret123',
  });

  const saved = await AdVideo.findById(ad._id);
  assert.equal(saved.registrations, 1);
  assert.equal(saved.billedCents, 5); // 0,05 € por registro
});

test('el mismo usuario no se cobra dos veces', async () => {
  const ad = await makeAd({ publishedAt: new Date() });
  const agent = app();
  const payload = { username: 'nuevo_2', email: 'nuevo_2@example.com', password: 'secret123' };

  const first = await agent.post('/api/auth/register').set('Cookie', `tt_ad=${ad._id}`).send(payload);
  assert.equal(first.status, 201);
  const userId = first.body.user.id;

  // Se le apunta otra vez a mano, como haría un registro repetido o un reintento.
  await adVideoService.attributeSignup(String(ad._id), userId);

  const saved = await AdVideo.findById(ad._id);
  assert.equal(saved.registrations, 1);
  assert.equal(saved.billedCents, 5);
});

test('sin cookie, el registro no se factura a ningún anuncio', async () => {
  const ad = await makeAd({ publishedAt: new Date() });
  await app().post('/api/auth/register').send({
    username: 'nuevo_3',
    email: 'nuevo_3@example.com',
    password: 'secret123',
  });

  const saved = await AdVideo.findById(ad._id);
  assert.equal(saved.registrations, 0);
  assert.equal(saved.billedCents, 0);
});
