import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMonopolyGame,
  rollAndAdvance,
  buyPending,
  canBuy,
  MONOPOLY_BOARD,
  PASS_START_BONUS,
} from '../src/lib/casino/monopoly.js';
import {
  createParchis,
  canMove,
  rollParchis,
  moveParchisPiece,
  GOAL,
  HOME,
} from '../src/lib/casino/parchis.js';
import {
  initialBoard,
  legalMoves,
  movePiece,
  gameStatus,
  isInCheck,
} from '../src/lib/casino/chess.js';
import {
  buildDeck,
  canPlay,
  createDominoGame,
  endsOf,
  playDominoTile,
  botTurn,
} from '../src/lib/casino/domino.js';

// Los cuatro juegos de Casino Tak tienen la lógica aparte del componente para
// poder probarla de verdad, sin navegador.

// Un dado que siempre saca 1: `Math.floor(0 * 6) + 1`.
const ones = () => 0;
// Un dado que siempre saca 5: `Math.floor(0.7 * 6) + 1`.
const fives = () => 0.7;

test('Monopolygon: caer en un distrito libre abre la compra', () => {
  const game = rollAndAdvance(createMonopolyGame(), ones);
  assert.deepEqual(game.lastRoll, [1, 1]);
  assert.equal(game.you.pos, 2);
  assert.equal(MONOPOLY_BOARD[2].kind, 'district');
  assert.equal(game.pendingBuy, 2);
  assert.equal(canBuy(game), true);
});

test('Monopolygon: comprar cobra el precio y la renta vuelve al dueño', () => {
  const bought = buyPending(rollAndAdvance(createMonopolyGame(), ones), ones);
  assert.equal(bought.owner[2], 'you');
  assert.equal(bought.pendingBuy, null);
  // 1500 - 140 de precio + 24 de renta del bot (que también saca 1 y cae ahí).
  assert.equal(bought.you.chips, 1500 - 140 + 24);
  assert.equal(bought.bot.chips, 1500 - 24);
  assert.equal(bought.turn, 'you');
});

test('Monopolygon: pasar por la salida paga el bono', () => {
  const state = { ...createMonopolyGame(), you: { chips: 1500, pos: 15 } };
  const game = rollAndAdvance(state, ones);
  assert.equal(game.you.chips, 1500 + PASS_START_BONUS);
  assert.equal(game.you.pos, 1);
});

test('Monopolygon: pisar una propiedad ajena paga la renta', () => {
  const base = createMonopolyGame();
  base.owner[2] = 'bot';
  const game = rollAndAdvance(base, ones);
  assert.equal(game.you.chips, 1500 - MONOPOLY_BOARD[2].rent);
  assert.equal(game.bot.chips, 1500 + MONOPOLY_BOARD[2].rent);
});

test('ParchisTak: solo se sale de casa con 5 o 6 y no se puede rebasar la meta', () => {
  assert.equal(canMove(HOME, 4), false);
  assert.equal(canMove(HOME, 5), true);
  assert.equal(canMove(HOME, 6), true);
  assert.equal(canMove(18, 2), true);
  assert.equal(canMove(19, 2), false);
  assert.equal(canMove(GOAL, 1), false);
});

test('ParchisTak: un turno sin movimiento deja jugar al rival', () => {
  const game = rollParchis(createParchis(), fives);
  assert.equal(game.dice, 5);
  assert.equal(game.you[0], HOME);

  const moved = moveParchisPiece(game, 0, fives);
  assert.equal(moved.you[0], 0);
  assert.equal(moved.dice, null);
  assert.equal(moved.rival[0], 0, 'el rival también saca 5 y sale de casa');
});

test('ParchisTak: llegar a la meta con las cuatro fichas gana', () => {
  const state = createParchis();
  state.you = [GOAL, GOAL, GOAL, 19];
  state.dice = 1;
  const game = moveParchisPiece(state, 3, ones);
  assert.equal(game.you[3], GOAL);
  assert.equal(game.winner, 'you');
});

test('AjedrezTak: el caballo y el peón abren con sus movimientos de siempre', () => {
  const board = initialBoard();
  assert.equal(legalMoves(board, 57).length, 2, 'caballo de b1: a3 y c3');
  assert.deepEqual(legalMoves(board, 52).sort(), [36, 44], 'peón de e2: e3 y e4');
  assert.equal(legalMoves(board, 0).length, 0, 'la torre está tapada al empezar');
});

test('AjedrezTak: una pieza clavada no puede dejar al rey en jaque', () => {
  const board = new Array(64).fill(null);
  board[60] = { type: 'k', color: 'w' };
  board[52] = { type: 'r', color: 'w' };
  board[4] = { type: 'r', color: 'b' };
  const moves = legalMoves(board, 52);
  assert.ok(moves.length > 0);
  for (const to of moves) assert.equal(to % 8, 4, 'solo puede moverse por la columna e');
});

test('AjedrezTak: el mate del loco se detecta como jaque mate', () => {
  let board = initialBoard();
  board = movePiece(board, 53, 45); // f3
  board = movePiece(board, 12, 28); // e5
  board = movePiece(board, 54, 38); // g4
  board = movePiece(board, 3, 39); // Dh4
  assert.equal(isInCheck(board, 'w'), true);
  assert.equal(gameStatus(board, 'w'), 'checkmate');
});

test('Dominó Tak: el doble 6 tiene 28 fichas y el doble 9 tiene 55', () => {
  assert.equal(buildDeck(6).length, 28);
  assert.equal(buildDeck(9).length, 55);
});

test('Dominó Tak: una ficha solo encaja por los extremos de la mesa', () => {
  assert.equal(canPlay({ a: 3, b: 3 }, null), true);
  assert.equal(canPlay({ a: 1, b: 2 }, [1, 4]), true);
  assert.equal(canPlay({ a: 4, b: 6 }, [1, 4]), true);
  assert.equal(canPlay({ a: 3, b: 3 }, [1, 4]), false);
  assert.deepEqual(endsOf([{ a: 3, b: 5 }, { a: 5, b: 1 }]), [3, 1]);
});

test('Dominó Tak: el reparto y la cadena respetan la orientación', () => {
  const game = createDominoGame('clasico', ones);
  assert.equal(game.you.length, 7);
  assert.equal(game.bot.length, 7);
  assert.equal(game.pool.length, 14);

  const state = {
    ...game,
    chain: [{ a: 3, b: 5 }],
    you: [{ a: 2, b: 3 }],
    bot: [{ a: 6, b: 6 }],
    pool: [],
    log: [],
  };
  const played = playDominoTile(state, 0, ones);
  assert.deepEqual(played.chain, [{ a: 2, b: 3 }, { a: 3, b: 5 }]);
  assert.deepEqual(endsOf(played.chain), [2, 5]);
});

test('Dominó Tak: el rival juega si puede y gana al quedarse sin fichas', () => {
  const state = {
    ...createDominoGame('clasico', ones),
    chain: [{ a: 4, b: 4 }],
    you: [{ a: 1, b: 1 }],
    bot: [{ a: 4, b: 6 }],
    pool: [],
    log: [],
  };
  const played = botTurn(state, ones);
  assert.equal(played.bot.length, 0);
  assert.equal(played.winner, 'bot');
  assert.deepEqual(played.chain, [{ a: 4, b: 4 }, { a: 4, b: 6 }]);
});
