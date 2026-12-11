// Reglas de Dominó Tak.
//
// Dos modalidades: Clásico (doble 6, 28 fichas) y Cubano (doble 9, 55 fichas).
// La cadena se guarda ya orientada, de modo que el extremo izquierdo es
// `chain[0].a` y el derecho `chain[last].b`; así pintar la mesa y calcular los
// extremos es lo mismo.

export const DOMINO_MODES = {
  clasico: { max: 6, handSize: 7, label: 'Clásico (Doble 6)' },
  cubano: { max: 9, handSize: 7, label: 'Cubano (Doble 9)' },
};

export function buildDeck(max) {
  const deck = [];
  for (let a = 0; a <= max; a += 1) {
    for (let b = a; b <= max; b += 1) deck.push({ a, b });
  }
  return deck;
}

export function shuffle(deck, rng = Math.random) {
  const out = deck.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function endsOf(chain) {
  if (!chain.length) return null;
  return [chain[0].a, chain[chain.length - 1].b];
}

export function canPlay(tile, ends) {
  if (!tile) return false;
  if (!ends) return true;
  return [tile.a, tile.b].includes(ends[0]) || [tile.a, tile.b].includes(ends[1]);
}

export function playableIndexes(hand, ends) {
  return hand.reduce((acc, tile, index) => {
    if (canPlay(tile, ends)) acc.push(index);
    return acc;
  }, []);
}

export function pips(hand) {
  return hand.reduce((total, tile) => total + tile.a + tile.b, 0);
}

// Coloca la ficha en el extremo que le corresponde. Si encaja por los dos
// lados se pega a la derecha, que es donde mira el jugador.
function place(chain, tile) {
  if (!chain.length) return [{ a: tile.a, b: tile.b }];
  const [left, right] = endsOf(chain);
  if (tile.a === right) return [...chain, { a: tile.a, b: tile.b }];
  if (tile.b === right) return [...chain, { a: tile.b, b: tile.a }];
  if (tile.b === left) return [{ a: tile.a, b: tile.b }, ...chain];
  if (tile.a === left) return [{ a: tile.b, b: tile.a }, ...chain];
  return chain;
}

function clone(state) {
  return {
    ...state,
    you: [...state.you],
    bot: [...state.bot],
    pool: [...state.pool],
    chain: [...state.chain],
    log: [...state.log],
  };
}

function say(state, text) {
  state.log = [...state.log, text].slice(-6);
}

export function createDominoGame(mode = 'clasico', rng = Math.random) {
  const config = DOMINO_MODES[mode] || DOMINO_MODES.clasico;
  const deck = shuffle(buildDeck(config.max), rng);
  const you = deck.slice(0, config.handSize);
  const bot = deck.slice(config.handSize, config.handSize * 2);
  return {
    mode,
    you,
    bot,
    pool: deck.slice(config.handSize * 2),
    chain: [],
    winner: null,
    log: [`Mesa ${config.label}: tu mano está arriba. Empieza tú.`],
  };
}

function finish(state) {
  if (state.you.length === 0) {
    state.winner = 'you';
    say(state, 'Te quedas sin fichas: ganas la mesa.');
    return state;
  }
  if (state.bot.length === 0) {
    state.winner = 'bot';
    say(state, 'El rival se queda sin fichas: gana la mesa.');
    return state;
  }
  // Mesa cerrada: nadie puede jugar y el pozo está vacío. Gana quien sume
  // menos puntos en la mano, como en el dominó de toda la vida.
  if (state.pool.length === 0
    && playableIndexes(state.you, endsOf(state.chain)).length === 0
    && playableIndexes(state.bot, endsOf(state.chain)).length === 0) {
    const mine = pips(state.you);
    const theirs = pips(state.bot);
    state.winner = mine < theirs ? 'you' : theirs < mine ? 'bot' : 'draw';
    say(state, `Mesa cerrada: ${mine} puntos tuyos contra ${theirs} del rival.`);
  }
  return state;
}

export function playDominoTile(state, index, rng = Math.random) {
  if (state.winner) return state;
  const tile = state.you[index];
  const ends = endsOf(state.chain);
  if (!canPlay(tile, ends)) return state;

  const next = clone(state);
  next.you.splice(index, 1);
  next.chain = place(next.chain, tile);
  say(next, `Juegas el ${tile.a}|${tile.b}.`);
  if (next.you.length === 0 || next.bot.length === 0) return finish(next);
  return botTurn(next, rng);
}

// Robar del pozo. Si no queda pozo, el turno pasa al rival: es el "pasar" del
// dominó cuando la mesa está cerrada para ti.
export function drawDominoTile(state, rng = Math.random) {
  if (state.winner) return state;
  const next = clone(state);
  if (next.pool.length > 0) {
    next.you.push(next.pool.shift());
    say(next, 'Robas una ficha del pozo.');
    return next;
  }
  say(next, 'No queda pozo: pasas el turno.');
  return botTurn(next, rng);
}

export function botTurn(state, rng = Math.random) {
  const next = clone(state);
  let guard = next.pool.length + 1;

  while (guard > 0) {
    guard -= 1;
    const ends = endsOf(next.chain);
    const options = playableIndexes(next.bot, ends);
    if (options.length > 0) {
      const index = options[0];
      const tile = next.bot[index];
      next.bot.splice(index, 1);
      next.chain = place(next.chain, tile);
      say(next, `El rival juega el ${tile.a}|${tile.b}.`);
      return finish(next);
    }
    if (next.pool.length === 0) break;
    next.bot.push(next.pool.shift());
    say(next, 'El rival roba del pozo.');
  }

  say(next, 'El rival pasa el turno.');
  return finish(next);
}
