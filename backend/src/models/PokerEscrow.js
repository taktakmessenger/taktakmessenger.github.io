const mongoose = require('mongoose');

// Foto en disco de una mesa de POKERTAK con dinero dentro.
//
// Las fichas viven en memoria porque una mano se resuelve en microsegundos y
// guardar cada apuesta en Mongo sería absurdo. El problema es el reinicio: la
// entrada ya se cobró del monedero, así que si el proceso muere con la mesa
// abierta las fichas se esfuman. Este documento es el respaldo: se actualiza al
// sentarse, al levantarse y al terminar cada mano, y al arrancar se devuelve lo
// que quedó a medias.

const seatSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, default: '' },
    // Fichas que le quedan, y cuántas de ellas están respaldadas por monedas
    // pagadas. Se guardan juntas porque al devolver hay que separar los cubos:
    // mandar monedas de regalo al cubo retirable sería fabricar dinero.
    stack: { type: Number, required: true, min: 0 },
    paidStack: { type: Number, default: 0, min: 0 },
    // Se marca antes de abonar, para que un segundo arranque no pague dos veces.
    refunded: { type: Boolean, default: false },
  },
  { _id: false }
);

const pokerEscrowSchema = new mongoose.Schema(
  {
    tableId: { type: String, required: true, unique: true },
    hostId: { type: String, default: '' },
    seats: { type: [seatSchema], default: [] },
    rake: {
      paid: { type: Number, default: 0 },
      bonus: { type: Number, default: 0 },
      hands: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
      index: true,
    },
    closeReason: String,
    closedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('PokerEscrow', pokerEscrowSchema);
