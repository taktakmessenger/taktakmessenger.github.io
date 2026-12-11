// Reglas de ParchisTak.
//
// La pista tiene 20 casillas y la meta está justo después. Cada jugador lleva
// cuatro fichas: -1 es "en casa", 0..19 la pista y 20 la meta. Se sale de casa
// con un 5 o un 6, como en el parchís de siempre.

export const TRACK_CELLS = 20;
export const GOAL = TRACK_CELLS;
export const HOME = -1;

function clone(state) {
  return {
    ...state,
    you: [...state.you],
    rival: [...state.rival],
    log: [...state.log],
  };
}

function say(state, text) {
  state.log = [...state.log, text].slice(-6);
}

export function createParchis() {
  return {
    you: [HOME, HOME, HOME, HOME],
    rival: [HOME, HOME, HOME, HOME],
    dice: null,
    winner: null,
    log: ['Lanza el dado: un 5 o un 6 saca ficha de casa.'],
  };
}

export function rollDie(rng = Math.random) {
  return 1 + Math.floor(rng() * 6);
}

// Una ficha en casa solo entra con 5 o 6; una ficha en la pista no puede
// pasarse de la meta. La que ya está en la meta no se mueve.
export function canMove(pos, roll) {
  if (pos === GOAL) return false;
  if (pos === HOME) return roll === 5 || roll === 6;
  return pos + roll <= GOAL;
}

export function legalPieces(pieces, roll) {
  return pieces.reduce((acc, pos, index) => {
    if (canMove(pos, roll)) acc.push(index);
    return acc;
  }, []);
}

function finished(pieces) {
  return pieces.every((pos) => pos === GOAL);
}

// Turno del rival: tira y mueve la ficha que más le acerque a la meta. Si no
// puede mover, lo deja dicho en el registro. Es lo que hace que la pista no se
// sienta vacía en una partida de un solo jugador.
export function rivalTurn(state, rng = Math.random) {
  const next = clone(state);
  const roll = rollDie(rng);
  const options = legalPieces(next.rival, roll);
  if (options.length === 0) {
    say(next, `Rival Tak saca ${roll} y no puede mover.`);
    return next;
  }
  // La que llega más lejos es la que gana la carrera; en empate, la primera.
  let pick = options[0];
  for (const index of options) {
    const target = next.rival[index] === HOME ? 0 : next.rival[index] + roll;
    const best = next.rival[pick] === HOME ? 0 : next.rival[pick] + roll;
    if (target > best) pick = index;
  }
  next.rival[pick] = next.rival[pick] === HOME ? 0 : next.rival[pick] + roll;
  say(next, `Rival Tak saca ${roll} y avanza la ficha ${pick + 1}.`);
  if (finished(next.rival)) next.winner = 'rival';
  return next;
}

export function rollParchis(state, rng = Math.random) {
  if (state.winner || state.dice !== null) return state;
  const next = clone(state);
  const roll = rollDie(rng);
  next.dice = roll;
  if (legalPieces(next.you, roll).length === 0) {
    say(next, `Sacas ${roll} y no puedes mover ninguna ficha.`);
    next.dice = null;
    return rivalTurn(next, rng);
  }
  say(next, `Sacas ${roll}. Elige una ficha.`);
  return next;
}

export function moveParchisPiece(state, index, rng = Math.random) {
  if (state.winner || state.dice === null) return state;
  if (!canMove(state.you[index], state.dice)) return state;
  const next = clone(state);
  const roll = next.dice;
  next.you[index] = next.you[index] === HOME ? 0 : next.you[index] + roll;
  next.dice = null;
  say(next, `Tu ficha ${index + 1} avanza a la casilla ${next.you[index] + 1}.`);
  if (finished(next.you)) {
    next.winner = 'you';
    return next;
  }
  return rivalTurn(next, rng);
}
