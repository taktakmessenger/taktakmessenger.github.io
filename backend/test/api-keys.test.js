// Claves de API y widget embebible: la cadena que permite a una web de
// terceros crear vídeos publicitarios con TAK TAK.
//
// El render con ffmpeg no se ejecuta aquí (la suite corre sin ffmpeg, igual que
// el resto de tests de vídeo): se comprueba el plan de composición, que es
// donde están las decisiones de qué se dibuja, y el camino de error honesto
// cuando el servidor no puede renderizar.
const test = require('node:test');
const assert = require('node:assert/strict');

const { connectTestDb, resetDb, disconnectTestDb, app, registerUser } = require('./helpers');
const ApiKey = require('../src/models/ApiKey');
const apiKeyService = require('../src/services/apiKeyService');
const adVideoService = require('../src/services/adVideoService');

test.before(async () => connectTestDb());
test.beforeEach(async () => {
  await resetDb();
  apiKeyService.resetRateLimiter();
});
test.after(async () => disconnectTestDb());

async function createKey(agent, token, overrides = {}) {
  const res = await agent
    .post('/api/api-keys')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Web de anuncios', ...overrides });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

test('crear una clave devuelve el secreto una sola vez', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const created = await createKey(agent, user.token, { allowedOrigins: 'tienda.example' });

  assert.match(created.key, /^tkt_live_[0-9a-f]{40}$/);
  assert.equal(created.record.name, 'Web de anuncios');
  assert.deepEqual(created.record.allowedOrigins, ['https://tienda.example']);
  assert.equal(created.record.dailyQuota, 20);
  // La lista no puede devolver el secreto: solo el prefijo.
  const list = await agent.get('/api/api-keys').set('Authorization', `Bearer ${user.token}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.keys.length, 1);
  assert.equal(list.body.keys[0].prefix, `${created.key.slice(0, 17)}…`);
  assert.equal(list.body.keys[0].hash, undefined);
});

test('las claves exigen sesión y la lista es por usuario', async () => {
  const agent = app();
  const owner = await registerUser(agent);
  const other = await registerUser(agent);
  await createKey(agent, owner.token);

  const anonymous = await agent.get('/api/api-keys');
  assert.equal(anonymous.status, 401);

  const otherList = await agent.get('/api/api-keys').set('Authorization', `Bearer ${other.token}`);
  assert.equal(otherList.status, 200);
  assert.deepEqual(otherList.body.keys, []);
});

test('la clave pública identifica al dueño y no admite orígenes ajenos', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { key } = await createKey(agent, user.token, { allowedOrigins: 'tienda.example' });

  const ok = await agent.get('/api/public/me').set('x-api-key', key);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.name, 'Web de anuncios');
  assert.equal(ok.body.dailyQuota, 20);

  const allowed = await agent
    .get('/api/public/me')
    .set('x-api-key', key)
    .set('Origin', 'https://tienda.example');
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers['access-control-allow-origin'], 'https://tienda.example');

  const foreign = await agent
    .get('/api/public/me')
    .set('x-api-key', key)
    .set('Origin', 'https://competencia.example');
  assert.equal(foreign.status, 403);
});

test('el widget puede llamar desde su propio iframe aunque la clave tenga dominios', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { key } = await createKey(agent, user.token, { allowedOrigins: 'tienda.example' });

  // El iframe del widget vive en nuestro dominio: su `Origin` es el nuestro,
  // no el de la web que lo incrusta. Quién puede incrustarlo lo decide
  // `frame-ancestors`, no esta comprobación.
  const res = await agent
    .get('/api/public/me')
    .set('x-api-key', key)
    .set('Host', 'taktak.test')
    .set('Origin', 'https://taktak.test');
  assert.equal(res.status, 200);
});

test('sin clave, con clave inventada o revocada responde 401', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { key, record } = await createKey(agent, user.token);

  assert.equal((await agent.get('/api/public/me')).status, 401);
  assert.equal((await agent.get('/api/public/me').set('x-api-key', 'tkt_live_nada')).status, 401);

  const revoked = await agent
    .delete(`/api/api-keys/${record.id}`)
    .set('Authorization', `Bearer ${user.token}`);
  assert.equal(revoked.status, 200);
  assert.ok(revoked.body.key.revokedAt);

  const after = await agent.get('/api/public/me').set('x-api-key', key);
  assert.equal(after.status, 401);
  assert.match(after.body.error, /revocada/);
});

test('sin ffmpeg la creación de anuncios responde 503 y no gasta cuota', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { key, record } = await createKey(agent, user.token, { dailyQuota: 3 });

  const res = await agent
    .post('/api/public/ads')
    .set('x-api-key', key)
    .send({ business: { name: 'Panadería Sol', claim: 'Pan caliente cada mañana' } });
  assert.equal(res.status, 503);

  const stored = await ApiKey.findById(record.id);
  assert.equal(stored.usageCount, 0);
});

test('la cuota diaria se agota en el número de vídeos configurado', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { record } = await createKey(agent, user.token, { dailyQuota: 1 });

  const stored = await ApiKey.findById(record.id);
  await apiKeyService.consumeQuota(stored);
  await assert.rejects(() => apiKeyService.consumeQuota(stored), /Cuota diaria agotada/);

  const reloaded = await ApiKey.findById(record.id);
  assert.equal(reloaded.usageCount, 2);
  assert.equal(reloaded.usageDay, new Date().toISOString().slice(0, 10));
});

test('el widget se sirve con los dominios autorizados en frame-ancestors', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { key } = await createKey(agent, user.token, { allowedOrigins: 'tienda.example' });

  const frame = await agent.get('/embed/frame').query({ key });
  assert.equal(frame.status, 200);
  assert.match(frame.text, /Crear anuncio con TAK TAK/);
  assert.match(frame.headers['content-security-policy'], /frame-ancestors https:\/\/tienda\.example/);
  assert.equal(frame.headers['x-frame-options'], undefined);

  const script = await agent.get('/embed/widget.js');
  assert.equal(script.status, 200);
  assert.match(script.headers['content-type'], /javascript/);
  assert.match(script.text, /taktak-ad-height/);
});

test('el widget rechaza una clave inválida en vez de pintar un formulario muerto', async () => {
  const agent = app();
  const res = await agent.get('/embed/frame').query({ key: 'tkt_live_noexiste' });
  assert.equal(res.status, 403);
  assert.match(res.text, /no es válida/);
});

test('una clave sin dominios se puede enmarcar desde cualquiera', async () => {
  const agent = app();
  const user = await registerUser(agent);
  const { key } = await createKey(agent, user.token);

  const frame = await agent.get('/embed/frame').query({ key });
  assert.equal(frame.status, 200);
  assert.match(frame.headers['content-security-policy'], /frame-ancestors \*/);
});

test('el plan del anuncio dibuja titular, reclamo, botón y marca', () => {
  const plan = adVideoService.buildPlan(
    {
      business: { name: 'Panadería Sol de Medianoche', claim: 'Pan caliente', cta: 'Pide ya' },
      style: 'cian',
      durationSeconds: 10,
      imageUrl: '',
    },
    { fontFile: '/fuente.ttf', textDir: '/tmp/ad' }
  );

  assert.equal(plan.contents.headline, 'Panadería Sol de\nMedianoche');
  assert.match(plan.filter, /drawtext=fontfile=\/fuente\.ttf/);
  assert.match(plan.filter, /color=0x06333a/);
  assert.match(plan.filter, /fade=t=out:st=9\.2/);
  assert.equal(plan.textFiles.cta, '/tmp/ad/cta.txt');
});

test('con imagen de fondo el plan recorta a 9:16 antes de dibujar', () => {
  const plan = adVideoService.buildPlan(
    {
      business: { name: 'Tienda', claim: '', cta: 'Ver más' },
      style: 'dorado',
      durationSeconds: 10,
      imageUrl: 'https://cdn.example/foto.jpg',
    },
    { fontFile: '/fuente.ttf', textDir: '/tmp/ad' }
  );
  assert.match(plan.filter, /^scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280/);
  assert.match(plan.filter, /color=0x3a2a06/);
});

test('el comando de ffmpeg produce un mp4 vertical sin audio', () => {
  const plan = { filter: 'null' };
  const args = adVideoService.ffmpegArgs({
    plan,
    inputArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=720x1280'],
    outputPath: '/tmp/out.mp4',
    durationSeconds: 10,
  });
  assert.deepEqual(args.slice(0, 2), ['-y', '-f']);
  assert.ok(args.includes('yuv420p'));
  assert.ok(args.includes('-an'));
  assert.equal(args[args.length - 1], '/tmp/out.mp4');
});

test('el texto largo se parte en líneas en vez de salirse del cuadro', () => {
  assert.equal(adVideoService.wrapText('uno dos tres cuatro cinco', 8), 'uno dos\ntres\ncuatro\ncinco');
  assert.equal(adVideoService.wrapText('', 10), '');
});
