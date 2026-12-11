const test = require('node:test');
const assert = require('node:assert/strict');
const {
  connectTestDb,
  resetDb,
  disconnectTestDb,
  app,
  registerUser,
  setWallet,
} = require('./helpers');
const env = require('../src/config/env');
const Transaction = require('../src/models/Transaction');
const User = require('../src/models/User');

test.before(async () => connectTestDb());
test.beforeEach(async () => resetDb());
test.after(async () => disconnectTestDb());

test('el reparto es 60 % usuarios / 20 % incentivos / 20 % administracion', () => {
  assert.equal(env.userShare, 0.6);
  assert.equal(env.incentiveShare, 0.2);
  assert.equal(env.adminShare, 0.2);
  // Los nombres antiguos siguen valiendo: "plataforma" es incentivos + admin.
  assert.equal(env.creatorShare, 0.6);
  assert.equal(env.platformShare, 0.4);
});

test('un regalo acredita el 60 % al creador y aparta el 20 % de incentivos', async () => {
  const agent = app();
  const sender = await registerUser(agent);
  const creator = await registerUser(agent);
  // El bono de bienvenida es promocional y se gasta despues de lo comprado, asi
  // que aqui se fija el saldo comprado para probar la via retirable.
  await setWallet(sender.user.id, { ttcC: 100, bonusC: 0 });

  const res = await agent
    .post('/api/wallet/gift')
    .set('Authorization', `Bearer ${sender.token}`)
    .send({ recipientId: creator.user.id, amount: 100, giftName: 'Rosa' });

  assert.equal(res.status, 200);
  assert.equal(res.body.transaction.creatorAmount, 60);
  assert.equal(res.body.transaction.incentiveAmount, 20);
  assert.equal(res.body.transaction.platformAmount, 20);
  assert.equal(res.body.remainingCoins, 0); // started at 100

  // The creator keeps the 60% as withdrawable Diamonds.
  const wallet = await agent
    .get('/api/wallet')
    .set('Authorization', `Bearer ${creator.token}`);
  assert.equal(wallet.body.diamonds, 60);

  // El corte de administración y el fondo de incentivos van cada uno a su
  // asiento: no se pierden ni se confunden con la ganancia.
  const platform = await Transaction.findOne({ type: 'platform' });
  assert.equal(platform.amount, 20);
  const incentive = await Transaction.findOne({ type: 'incentive' });
  assert.equal(incentive.amount, 20);
});

test('creator share is floored and the remainder goes to the platform', async () => {
  const agent = app();
  const sender = await registerUser(agent);
  const creator = await registerUser(agent);
  await setWallet(sender.user.id, { ttcC: 100, bonusC: 0 });

  const res = await agent
    .post('/api/wallet/gift')
    .set('Authorization', `Bearer ${sender.token}`)
    .send({ recipientId: creator.user.id, amount: 33 });

  assert.equal(res.status, 200);
  assert.equal(res.body.transaction.creatorAmount, 19); // floor(33 * 0.6)
  assert.equal(res.body.transaction.incentiveAmount, 6); // floor(33 * 0.2)
  assert.equal(res.body.transaction.platformAmount, 8); // resto
  // Las tres partes deben reconstruir siempre lo debitado.
  assert.equal(
    res.body.transaction.creatorAmount +
      res.body.transaction.incentiveAmount +
      res.body.transaction.platformAmount,
    33
  );
});

test('giftCost and giftName are accepted as an alias for amount', async () => {
  const agent = app();
  const sender = await registerUser(agent);
  const creator = await registerUser(agent);
  await setWallet(sender.user.id, { ttcC: 100, bonusC: 0 });

  const res = await agent
    .post('/api/wallet/gift')
    .set('Authorization', `Bearer ${sender.token}`)
    .send({ recipientId: creator.user.id, giftCost: 20, giftName: 'Corazón' });

  assert.equal(res.status, 200);
  assert.equal(res.body.transaction.amount, 20);
  assert.equal(res.body.transaction.creatorAmount, 12);
  assert.match(res.body.message, /Corazón/);

  const tx = await Transaction.findOne({ type: 'gift' });
  assert.equal(tx.giftName, 'Corazón');
});

test('sending both amount and giftCost is rejected', async () => {
  const agent = app();
  const sender = await registerUser(agent);
  const creator = await registerUser(agent);

  const res = await agent
    .post('/api/wallet/gift')
    .set('Authorization', `Bearer ${sender.token}`)
    .send({ recipientId: creator.user.id, amount: 10, giftCost: 10 });

  assert.equal(res.status, 400);
});

test('the wallet exposes both branded and internal bucket names', async () => {
  const agent = app();
  const user = await registerUser(agent);

  const res = await agent.get('/api/wallet').set('Authorization', `Bearer ${user.token}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.coins, res.body.ttcC);
  assert.equal(res.body.diamonds, res.body.ttcR);
});

test('monetization is open from day one, with no thresholds', async () => {
  const agent = app();
  const user = await registerUser(agent);

  const res = await agent
    .get('/api/wallet/monetization')
    .set('Authorization', `Bearer ${user.token}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.eligible, true);
  assert.deepEqual(res.body.requirements, { minFollowers: 0, minViews: 0, minVideos: 0 });
  assert.equal(res.body.creatorShare, 0.6);
  // A brand new account can already be paid.
  assert.equal(res.body.withdrawable, false);
});

test('las ganancias suman el 20 % de administracion de cada regalo', async () => {
  const agent = app();
  const sender = await registerUser(agent);
  const creator = await registerUser(agent);
  await setWallet(sender.user.id, { ttcC: 100, bonusC: 0 });

  await agent
    .post('/api/wallet/gift')
    .set('Authorization', `Bearer ${sender.token}`)
    .send({ recipientId: creator.user.id, amount: 40 });

  const admin = await User.create({
    username: 'boss',
    email: 'boss@example.com',
    password: 'secret123',
    role: 'admin',
  });
  const { signToken } = require('../src/utils/tokens');

  const res = await agent
    .get('/api/admin/stats')
    .set('Authorization', `Bearer ${signToken(admin)}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.platformEarnings, 8); // 20 % de 40
  assert.equal(res.body.incentiveCoins, 8); // el otro 20 %
  assert.equal(res.body.giftsProcessed, 1);
});

// El panel mezclaba tres fuentes distintas en una sola cifra: el corte de los
// regalos (monedas), las ventas (dólares) y las transferencias a la app madre
// (dólares que salen). Sumadas, "ganar" y "sacar" se anulaban. Cada fuente va
// ahora por su lado.
test('las ganancias separan regalos, póker, ventas y lo ya transferido', async () => {
  const agent = app();
  const sender = await registerUser(agent);
  const creator = await registerUser(agent);
  await setWallet(sender.user.id, { ttcC: 100, bonusC: 0 });

  await agent
    .post('/api/wallet/gift')
    .set('Authorization', `Bearer ${sender.token}`)
    .send({ recipientId: creator.user.id, amount: 40 });

  const Transaction = require('../src/models/Transaction');
  await Transaction.create([
    { from: creator.user.id, type: 'poker_rake', amount: 12, ttcType: 'ttcC', method: 'poker' },
    { from: creator.user.id, type: 'sale_revenue', amount: 100, ttcType: 'ttcC', currency: 'USD', method: 'crypto' },
    { from: creator.user.id, type: 'platform_transfer', amount: 25, ttcType: 'ttcC', method: 'crypto' },
  ]);

  const admin = await User.create({
    username: 'boss2',
    email: 'boss2@example.com',
    password: 'secret123',
    role: 'admin',
  });
  const { signToken } = require('../src/utils/tokens');

  const res = await agent
    .get('/api/admin/stats')
    .set('Authorization', `Bearer ${signToken(admin)}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.giftEarnings, 8, '20 % de 40 en regalos');
  assert.equal(res.body.pokerEarnings, 12, 'la comisión de póker entra aparte');
  assert.equal(res.body.platformEarnings, 20, 'monedas: regalos + póker');
  assert.equal(res.body.pokerHands, 1);
  assert.equal(res.body.salesGrossUsd, 100);
  assert.equal(res.body.salesAdminUsd, 20, 'el 20 % de la venta es de la plataforma');
  assert.equal(res.body.salesVaultUsd, 60, 'el 60 % respalda a los usuarios');
  assert.equal(res.body.salesIncentiveUsd, 20, 'el 20 % va al fondo de incentivos');
  assert.equal(res.body.salesCount, 1);
  assert.equal(res.body.movedOutUsd, 25, 'sacar dinero no resta del ingreso');
  assert.equal(res.body.netUsd, -5, 'neto en dólares: 20 cobrados - 25 movidos');
});
