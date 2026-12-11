const mongoose = require('mongoose');
const PokerEscrow = require('../models/PokerEscrow');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const wallet = require('./walletService');
const db = require('../config/db');

// Respaldo en disco de las mesas de POKERTAK. Ver `models/PokerEscrow.js` para
// el porqué; aquí solo está el guardado y la devolución.

const OPEN = 'open';
const CLOSED = 'closed';

function round2(value) {
  return wallet.round2(value);
}

/**
 * Guarda la foto de la mesa. Se llama al sentarse, al levantarse y al terminar
 * cada mano. Es un upsert completo: la memoria manda y Mongo solo la copia, así
 * que no hay que fusionar asientos sueltos.
 */
async function save(tableId, { hostId = null, seats = [], rake = null } = {}) {
  const snapshot = {
    hostId: hostId || null,
    seats: seats.map((s) => ({
      userId: s.userId,
      username: s.username || '',
      stack: round2(s.stack),
      paidStack: round2(s.paidStack),
      refunded: false,
    })),
    rake: {
      paid: round2(rake?.paid || 0),
      bonus: round2(rake?.bonus || 0),
      hands: rake?.hands || 0,
    },
    status: OPEN,
  };

  return PokerEscrow.findOneAndUpdate(
    { tableId },
    { $set: snapshot, $unset: { closedAt: '', closeReason: '' } },
    { upsert: true, new: true }
  );
}

/**
 * Marca la mesa como cerrada. Se hace después de devolver las fichas, para que
 * un fallo a mitad de la devolución deje la mesa abierta y el siguiente arranque
 * la recupere.
 */
async function close(tableId, reason = 'mesa cerrada') {
  return PokerEscrow.findOneAndUpdate(
    { tableId },
    { $set: { status: CLOSED, closedAt: new Date(), closeReason: reason, seats: [], rake: { paid: 0, bonus: 0, hands: 0 } } },
    { new: true }
  );
}

// Abona las fichas de un asiento y lo marca como devuelto en el mismo paso. En
// un replica set va en una transacción; en un standalone se marca antes de
// abonar, para que un corte deje como mucho un asiento sin devolver (dinero que
// se queda la casa) en vez de uno devuelto dos veces (dinero creado de la nada).
async function refundSeat(doc, seat) {
  const stack = round2(seat.stack);
  if (!(stack > 0)) return 0;
  const paid = round2(Math.min(stack, seat.paidStack || 0));
  const bonus = round2(stack - paid);

  const claim = { _id: doc._id, seats: { $elemMatch: { userId: seat.userId, refunded: false } } };
  const mark = { $set: { 'seats.$.refunded': true } };

  if (await db.supportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const claimed = await PokerEscrow.findOneAndUpdate(claim, mark, { new: true, session });
        if (!claimed) throw new Error('asiento ya devuelto');
        await wallet.creditSpendable(seat.userId, { ttcC: paid, bonusC: bonus }, session);
      });
      return stack;
    } catch {
      return 0;
    } finally {
      await session.endSession();
    }
  }

  const claimed = await PokerEscrow.findOneAndUpdate(claim, mark, { new: true });
  if (!claimed) return 0;
  await wallet.creditSpendable(seat.userId, { ttcC: paid, bonusC: bonus });
  return stack;
}

// La comisión que quedó sin liquidar vuelve al administrador, con su asiento en
// el libro. Si no hay administrador se deja constancia y no se inventa un
// destino: son monedas de la casa, no de nadie.
async function refundRake(doc) {
  const paid = round2(doc.rake?.paid || 0);
  const bonus = round2(doc.rake?.bonus || 0);
  if (paid <= 0 && bonus <= 0) return 0;

  const admin = await User.findOne({ role: 'admin' }).select('_id');
  if (!admin) return 0;

  await wallet.creditSpendable(admin._id, { ttcC: paid, bonusC: bonus });
  await Transaction.create({
    from: admin._id,
    to: admin._id,
    amount: round2(paid + bonus),
    type: 'poker_rake',
    ttcType: 'ttcC',
    method: 'poker',
    details: `Comisión POKERTAK recuperada tras un reinicio (${doc.rake?.hands || 0} manos)`,
  });
  return round2(paid + bonus);
}

/**
 * Devuelve todo lo que quedó dentro de una mesa cuando el proceso murió. Se
 * llama al arrancar, después de conectar a Mongo.
 *
 * Cada asiento se devuelve por separado y marcado: si el proceso se cae otra vez
 * a mitad, el siguiente arranque termina el trabajo sin pagar dos veces.
 */
async function recoverOrphanTables() {
  const open = await PokerEscrow.find({ status: OPEN }).lean();
  if (open.length === 0) return { tables: 0, seats: 0, coins: 0, rake: 0 };

  let seats = 0;
  let coins = 0;
  let rake = 0;

  for (const doc of open) {
    for (const seat of doc.seats || []) {
      if (seat.refunded) continue;
      const refunded = await refundSeat(doc, seat).catch(() => 0);
      if (refunded > 0) {
        seats += 1;
        coins = round2(coins + refunded);
      }
    }
    rake = round2(rake + (await refundRake(doc).catch(() => 0)));
    await PokerEscrow.updateOne(
      { _id: doc._id },
      {
        $set: {
          status: CLOSED,
          closedAt: new Date(),
          closeReason: 'reinicio del servidor',
          seats: [],
          rake: { paid: 0, bonus: 0, hands: 0 },
        },
      }
    );
  }

  if (seats > 0 || rake > 0) {
    console.log(
      `♠️ POKERTAK: devueltas ${coins} monedas de ${seats} asientos y ${rake} de comisión que quedaron en mesas abiertas`
    );
  }
  return { tables: open.length, seats, coins, rake };
}

module.exports = { save, close, recoverOrphanTables, OPEN, CLOSED };
