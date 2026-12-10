const test = require('node:test');
const assert = require('node:assert/strict');
const {
  connectTestDb,
  resetDb,
  disconnectTestDb,
  registerUser,
  setWallet,
  app,
} = require('./helpers');
const User = require('../src/models/User');
const Transaction = require('../src/models/Transaction');
const PokerEscrow = require('../src/models/PokerEscrow');
const poker = require('../src/services/pokerService');
const escrow = require('../src/services/pokerEscrow');

// Las fichas de POKERTAK son dinero ya cobrado del monedero. Estos tests
// comprueban que un reinicio devuelve lo que quedó en el tapete y que la
// devolución no se paga dos veces.

test.before(async () => connectTestDb());
test.beforeEach(async () => {
  await resetDb();
  poker._reset();
});
test.after(async () => disconnectTestDb());

async function makeUser(name, walletPins) {
  const { user } = await registerUser(app(), { username: name });
  await setWallet(user.id, walletPins);
  return user;
}

async function makeAdmin(name) {
  const user = await makeUser(name, { ttcC: 0, bonusC: 0, ttcR: 0 });
  await User.updateOne({ _id: user.id }, { $set: { role: 'admin' } });
  return user;
}

async function walletOf(userId) {
  const doc = await User.findById(userId).select('wallet');
  return doc.wallet;
}

test('sentarse deja la mesa apuntada en disco', async () => {
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);

  const doc = await PokerEscrow.findOne({ tableId: 'poker:host-1' }).lean();
  assert.ok(doc, 'la mesa se guarda al sentarse');
  assert.equal(doc.status, 'open');
  assert.equal(doc.seats.length, 1);
  assert.equal(doc.seats[0].stack, 500);
  assert.equal(doc.seats[0].paidStack, 500, 'las monedas pagadas respaldan la pila');
});

test('la foto sigue a las fichas cuando termina la mano', async () => {
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  const luis = await makeUser('luis', { ttcC: 1000, bonusC: 0 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);
  await poker.sitDown('host-1', luis.id, 'luis', 500);

  // Ana gana 200 a Luis y la casa cobra 5 de comisión.
  const table = poker.getTable('host-1');
  table.seats[table.seatOf(ana.id)].stack = 695;
  table.seats[table.seatOf(luis.id)].stack = 300;
  poker.accrueRake('host-1', { paid: 5, bonus: 0 });
  await poker.persist('host-1');

  const doc = await PokerEscrow.findOne({ tableId: 'poker:host-1' }).lean();
  const byUser = Object.fromEntries(doc.seats.map((s) => [String(s.userId), s.stack]));
  assert.equal(byUser[ana.id], 695);
  assert.equal(byUser[luis.id], 300);
  assert.equal(doc.rake.paid, 5);
  assert.equal(doc.rake.hands, 1);
});

test('un reinicio devuelve las fichas al cubo de donde salieron', async () => {
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  const luis = await makeUser('luis', { ttcC: 0, bonusC: 800 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);
  await poker.sitDown('host-1', luis.id, 'luis', 400);

  const table = poker.getTable('host-1');
  table.seats[table.seatOf(ana.id)].stack = 300;
  table.seats[table.seatOf(luis.id)].stack = 600;
  await poker.persist('host-1');

  // Reinicio: la memoria se va, el disco queda.
  poker._reset();
  const result = await escrow.recoverOrphanTables();

  assert.equal(result.seats, 2);
  assert.equal(result.coins, 900);
  const anaWallet = await walletOf(ana.id);
  assert.equal(anaWallet.ttcC, 800, '500 del monedero + 300 que le quedaban');
  assert.equal(anaWallet.bonusC, 0);
  const luisWallet = await walletOf(luis.id);
  // Entró con 800 de regalo, puso 400 y se lleva 600 de la mesa: 400 + 600.
  assert.equal(luisWallet.bonusC, 1000, 'las de regalo vuelven como regalo');
  assert.equal(luisWallet.ttcC, 0, 'no se convierten en retirables');
});

test('el reinicio también paga la comisión que quedó sin liquidar', async () => {
  const admin = await makeAdmin('jefe');
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);

  const table = poker.getTable('host-1');
  table.seats[table.seatOf(ana.id)].stack = 490;
  poker.accrueRake('host-1', { paid: 10, bonus: 0 });
  await poker.persist('host-1');

  poker._reset();
  await escrow.recoverOrphanTables();

  const adminWallet = await walletOf(admin.id);
  assert.equal(adminWallet.ttcC, 10, 'la comisión llega al administrador');
  const entry = await Transaction.findOne({ type: 'poker_rake' });
  assert.ok(entry, 'la comisión recuperada deja asiento en el libro');
  assert.equal(entry.amount, 10);
});

test('recuperar dos veces no paga dos veces', async () => {
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);
  poker._reset();

  await escrow.recoverOrphanTables();
  const first = await walletOf(ana.id);
  await escrow.recoverOrphanTables();
  const second = await walletOf(ana.id);

  assert.equal(first.ttcC, 1000);
  assert.equal(second.ttcC, 1000, 'la segunda pasada no encuentra nada abierto');
});

test('cerrar la mesa no deja nada que recuperar', async () => {
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);
  await poker.closeTable('host-1');

  const doc = await PokerEscrow.findOne({ tableId: 'poker:host-1' }).lean();
  assert.equal(doc.status, 'closed');
  assert.equal(doc.seats.length, 0);

  poker._reset();
  const result = await escrow.recoverOrphanTables();
  assert.equal(result.tables, 0, 'una mesa cerrada no se vuelve a devolver');
  assert.equal((await walletOf(ana.id)).ttcC, 1000, 'el monedero no se toca otra vez');
});

test('la mesa de prácticas no se guarda: no hay dinero dentro', async () => {
  const ana = await makeUser('ana', { ttcC: 0, bonusC: 0 });
  poker.sitDownPractice(ana.id, 'ana');
  await poker.persist(poker.PRACTICE_HOST);

  const doc = await PokerEscrow.findOne({ tableId: poker.tableIdFor(poker.PRACTICE_HOST) });
  assert.equal(doc, null);
});

test('levantarse borra el asiento del disco', async () => {
  const ana = await makeUser('ana', { ttcC: 1000, bonusC: 0 });
  const luis = await makeUser('luis', { ttcC: 1000, bonusC: 0 });
  await poker.sitDown('host-1', ana.id, 'ana', 500);
  await poker.sitDown('host-1', luis.id, 'luis', 500);
  await poker.standUp('host-1', luis.id);

  const doc = await PokerEscrow.findOne({ tableId: 'poker:host-1' }).lean();
  assert.equal(doc.seats.length, 1);
  assert.equal(String(doc.seats[0].userId), ana.id);
});
