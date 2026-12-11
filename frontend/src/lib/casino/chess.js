// Reglas de AjedrezTak.
//
// Tablero de 64 casillas en un array: el índice 0 es a8 (arriba a la izquierda)
// y el 63 es h1, que es como se pinta en la rejilla. Sin enroque ni al paso: la
// mesa es para jugar una partida rápida entre dos, no para arbitrar torneos.

const BACK_RANK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

export const PIECE_NAMES = {
  k: 'Rey',
  q: 'Reina',
  r: 'Torre',
  b: 'Alfil',
  n: 'Caballo',
  p: 'Peón',
};

export function initialBoard() {
  const board = new Array(64).fill(null);
  for (let c = 0; c < 8; c += 1) {
    board[c] = { type: BACK_RANK[c], color: 'b' };
    board[56 + c] = { type: BACK_RANK[c], color: 'w' };
    board[8 + c] = { type: 'p', color: 'b' };
    board[48 + c] = { type: 'p', color: 'w' };
  }
  return board;
}

const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

// Casillas a las que apunta una pieza. Para el peón son solo las diagonales:
// come distinto de como anda, y confundirlos deja al rey en jaque sin avisar.
export function attacks(board, index) {
  const piece = board[index];
  if (!piece) return [];
  const r = Math.floor(index / 8);
  const c = index % 8;
  const out = [];
  const push = (rr, cc) => {
    if (inside(rr, cc)) out.push(rr * 8 + cc);
  };

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    push(r + dir, c - 1);
    push(r + dir, c + 1);
    return out;
  }
  if (piece.type === 'n') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      push(r + dr, c + dc);
    }
    return out;
  }
  if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr || dc) push(r + dr, c + dc);
      }
    }
    return out;
  }

  const diagonals = piece.type === 'b' || piece.type === 'q';
  const straights = piece.type === 'r' || piece.type === 'q';
  const dirs = [];
  if (diagonals) dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  if (straights) dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

  for (const [dr, dc] of dirs) {
    let rr = r + dr;
    let cc = c + dc;
    while (inside(rr, cc)) {
      out.push(rr * 8 + cc);
      if (board[rr * 8 + cc]) break;
      rr += dr;
      cc += dc;
    }
  }
  return out;
}

export function pseudoMoves(board, index) {
  const piece = board[index];
  if (!piece) return [];
  const r = Math.floor(index / 8);

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const out = [];
    const one = (r + dir) * 8 + (index % 8);
    if (inside(r + dir, index % 8) && !board[one]) {
      out.push(one);
      const startRow = piece.color === 'w' ? 6 : 1;
      const two = (r + 2 * dir) * 8 + (index % 8);
      if (r === startRow && !board[two]) out.push(two);
    }
    for (const target of attacks(board, index)) {
      const victim = board[target];
      if (victim && victim.color !== piece.color) out.push(target);
    }
    return out;
  }

  return attacks(board, index).filter((target) => board[target]?.color !== piece.color);
}

export function findKing(board, color) {
  return board.findIndex((piece) => piece && piece.type === 'k' && piece.color === color);
}

export function isInCheck(board, color) {
  const king = findKing(board, color);
  if (king < 0) return false;
  const enemy = color === 'w' ? 'b' : 'w';
  return board.some((piece, index) => {
    if (!piece || piece.color !== enemy) return false;
    return attacks(board, index).includes(king);
  });
}

export function movePiece(board, from, to) {
  const piece = board[from];
  if (!piece) return board;
  const next = board.slice();
  next[to] = piece;
  next[from] = null;
  // Coronar siempre a reina: es lo que espera cualquiera que mueva un peón a la
  // última fila, y pedir la pieza en mitad de la partida solo estorba.
  if (piece.type === 'p') {
    const row = Math.floor(to / 8);
    if ((piece.color === 'w' && row === 0) || (piece.color === 'b' && row === 7)) {
      next[to] = { type: 'q', color: piece.color };
    }
  }
  return next;
}

// Movimientos legales de verdad: se descartan los que dejan al rey propio en
// jaque. Sin este filtro se puede "mover" una pieza clavada y perder el rey.
export function legalMoves(board, index) {
  const piece = board[index];
  if (!piece) return [];
  return pseudoMoves(board, index).filter((to) => !isInCheck(movePiece(board, index, to), piece.color));
}

export function hasLegalMove(board, color) {
  return board.some((piece, index) => piece && piece.color === color && legalMoves(board, index).length > 0);
}

export function gameStatus(board, turn) {
  const check = isInCheck(board, turn);
  if (!hasLegalMove(board, turn)) return check ? 'checkmate' : 'stalemate';
  return check ? 'check' : 'playing';
}
