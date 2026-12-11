// Reglas de Monopolygon, el tablero de Casino Tak.
//
// Todo es local: las fichas son de mentira y no tocan el monedero TTC. La mesa
// se juega contra un bot para que el tablero no sea un solitario: si el bot cae
// en una casilla tuya te paga renta, y al revés.

export const START_CHIPS = 1500;
export const PASS_START_BONUS = 100;

// 16 casillas: los cuatro lados de un tablero de 4x4. Los distritos llevan
// precio y renta; el resto son casillas de suerte o de castigo.
export const MONOPOLY_BOARD = [
  { id: 0, name: 'Salida TakTak', kind: 'start' },
  { id: 1, name: 'Barrio Neón', price: 120, rent: 20, kind: 'district' },
  { id: 2, name: 'Calle Violeta', price: 140, rent: 24, kind: 'district' },
  { id: 3, name: 'Bono TTC', kind: 'bonus' },
  { id: 4, name: 'Distrito Turquesa', price: 180, rent: 30, kind: 'district' },
  { id: 5, name: 'Plaza Tak', price: 200, rent: 34, kind: 'district' },
  { id: 6, name: 'Impuesto Tak', kind: 'tax' },
  { id: 7, name: 'Avenida del Directo', price: 220, rent: 38, kind: 'district' },
  { id: 8, name: 'Cárcel de Bots', kind: 'jail' },
  { id: 9, name: 'Mercado Violeta', price: 240, rent: 42, kind: 'district' },
  { id: 10, name: 'Bono TTC', kind: 'bonus' },
  { id: 11, name: 'Muelle Tak', price: 260, rent: 46, kind: 'district' },
  { id: 12, name: 'Ronda Turquesa', price: 280, rent: 50, kind: 'district' },
  { id: 13, name: 'Impuesto Tak', kind: 'tax' },
  { id: 14, name: 'Plaza Central', price: 320, rent: 60, kind: 'district' },
  { id: 15, name: 'Torre TakTak', price: 350, rent: 70, kind: 'district' },
];

export const BONUS_AMOUNT = 150;
export const TAX_AMOUNT = 120;

function clone(state) {
  return {
    ...state,
    you: { ...state.you },
    bot: { ...state.bot },
    owner: { ...state.owner },
    log: [...state.log],
  };
}

function say(state, text) {
  state.log = [...state.log, text].slice(-8);
}

function nameOf(who) {
  return who === 'you' ? 'Tú' : 'Bot Tak';
}

export function createMonopolyGame() {
  return {
    you: { chips: START_CHIPS, pos: 0 },
    bot: { chips: START_CHIPS, pos: 0 },
    owner: {},
    pendingBuy: null,
    turn: 'you',
    lastRoll: null,
    botRoll: null,
    winner: null,
    log: ['Tira los dados para empezar. Los distritos se compran al caer.'],
  };
}

export function rollTwoDice(rng = Math.random) {
  return [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
}

// Mueve una ficha y resuelve la casilla. Devuelve el id del distrito que se
// puede comprar, o null si no hay nada que comprar.
function advance(state, who, roll) {
  const player = state[who];
  const board = MONOPOLY_BOARD;
  const raw = player.pos + roll;
  if (raw >= board.length) {
    player.chips += PASS_START_BONUS;
    say(state, `${nameOf(who)} pasa por la salida y cobra ${PASS_START_BONUS}.`);
  }
  player.pos = raw % board.length;

  const tile = board[player.pos];
  if (tile.kind === 'district') {
    const holder = state.owner[tile.id];
    if (!holder) return tile.id;
    if (holder !== who) {
      // La renta nunca puede dejar el saldo en negativo: se paga lo que hay.
      const rent = Math.min(tile.rent, player.chips);
      player.chips -= rent;
      state[holder].chips += rent;
      say(state, `${nameOf(who)} paga ${rent} de renta en ${tile.name}.`);
    }
    return null;
  }
  if (tile.kind === 'bonus') {
    player.chips += BONUS_AMOUNT;
    say(state, `${nameOf(who)} cobra ${BONUS_AMOUNT} del bono en ${tile.name}.`);
  } else if (tile.kind === 'tax') {
    const tax = Math.min(TAX_AMOUNT, player.chips);
    player.chips -= tax;
    say(state, `${nameOf(who)} paga ${tax} de impuesto en ${tile.name}.`);
  } else if (tile.kind === 'jail') {
    say(state, `${nameOf(who)} visita la cárcel de bots, sin consecuencias.`);
  }
  return null;
}

function settle(state) {
  if (state.you.chips <= 0 && state.bot.chips <= 0) {
    state.winner = 'draw';
  } else if (state.you.chips <= 0) {
    state.winner = 'bot';
  } else if (state.bot.chips <= 0) {
    state.winner = 'you';
  }
  return state;
}

// Turno del bot: tira, se mueve y compra si le llega el saldo. Se llama después
// del turno del jugador para que la mesa vuelva a quedar en sus manos.
export function botTurn(state, rng = Math.random) {
  const next = clone(state);
  next.turn = 'bot';
  const dice = rollTwoDice(rng);
  next.botRoll = dice;
  const tileId = advance(next, 'bot', dice[0] + dice[1]);

  if (tileId !== null) {
    const tile = MONOPOLY_BOARD[tileId];
    if (next.bot.chips >= tile.price) {
      next.bot.chips -= tile.price;
      next.owner[tileId] = 'bot';
      say(next, `Bot Tak compra ${tile.name} por ${tile.price}.`);
    } else {
      say(next, `Bot Tak no puede pagar ${tile.name}.`);
    }
  }

  next.turn = 'you';
  return settle(next);
}

export function rollAndAdvance(state, rng = Math.random) {
  if (state.pendingBuy !== null || state.winner) return state;
  const next = clone(state);
  const dice = rollTwoDice(rng);
  next.lastRoll = dice;
  const tileId = advance(next, 'you', dice[0] + dice[1]);

  if (tileId !== null) {
    next.pendingBuy = tileId;
    const tile = MONOPOLY_BOARD[tileId];
    say(next, `Caes en ${tile.name}: puedes comprarlo por ${tile.price}.`);
    return settle(next);
  }
  return botTurn(next, rng);
}

export function canBuy(state) {
  if (state.pendingBuy === null) return false;
  const tile = MONOPOLY_BOARD[state.pendingBuy];
  return Boolean(tile && state.you.chips >= tile.price);
}

export function buyPending(state, rng = Math.random) {
  if (state.pendingBuy === null || state.winner) return state;
  const next = clone(state);
  const tile = MONOPOLY_BOARD[next.pendingBuy];
  if (next.you.chips >= tile.price) {
    next.you.chips -= tile.price;
    next.owner[tile.id] = 'you';
    say(next, `Compras ${tile.name} por ${tile.price}.`);
  } else {
    say(next, `No te llega para ${tile.name}.`);
  }
  next.pendingBuy = null;
  return botTurn(next, rng);
}

export function skipPending(state, rng = Math.random) {
  if (state.pendingBuy === null || state.winner) return state;
  const next = clone(state);
  const tile = MONOPOLY_BOARD[next.pendingBuy];
  say(next, `Dejas pasar ${tile.name}.`);
  next.pendingBuy = null;
  return botTurn(next, rng);
}
