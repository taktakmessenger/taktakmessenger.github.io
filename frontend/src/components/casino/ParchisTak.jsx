import { useEffect, useRef, useState } from 'react';
import {
  GOAL,
  HOME,
  TRACK_CELLS,
  canMove,
  createParchis,
  moveParchisPiece,
  rollParchis,
} from '../../lib/casino/parchis';
import { IconDice } from '../icons';
import { FARM_TEAMS, ParchisPawn } from './figures';
import { useHop } from './useHop';

// Las 20 casillas van en el anillo de una rejilla de 6x6 y la meta ocupa el
// centro. Así el tablero es cuadrado y cada casilla mide exactamente una sexta
// parte: el granjero se dimensiona contra su casilla, no contra la pantalla.
function ringArea(index) {
  if (index < 6) return `6 / ${6 - index} / 7 / ${7 - index}`;
  if (index < 10) return `${5 - (index - 6)} / 1 / ${6 - (index - 6)} / 2`;
  if (index < 16) return `1 / ${index - 9} / 2 / ${index - 8}`;
  return `${index - 14} / 6 / ${index - 13} / 7`;
}

// Un paso por casilla, no un salto al destino: se ve al granjero caminar por
// la pista igual que la pieza del ajedrez.
const FARM_COLORS = FARM_TEAMS.you.colors;
const STEP_MS = 300;
const LAST_MS = 700;

function posLabel(pos) {
  if (pos === HOME) return 'En casa';
  if (pos === GOAL) return 'En meta';
  return `Casilla ${pos + 1}`;
}

// ParchisTak: una pista de 20 casillas, tus cuatro fichas y un rival que tira
// solo. Se sale de casa con 5 o 6 y no se puede rebasar la meta. Las fichas son
// granjeros: los tuyos con los cuatro colores del parchís (rojo, amarillo, azul
// y verde) y los del Rival Tak de ámbar, cada uno con su herramienta.
export default function ParchisTak() {
  const [game, setGame] = useState(createParchis);
  // Casilla en la que se pinta una ficha mientras camina; el estado de la
  // partida solo se actualiza cuando termina el último paso.
  const [view, setView] = useState({});
  const timers = useRef([]);
  const { rootRef, hopFromTo, clear, forPiece } = useHop();
  const cells = Array.from({ length: TRACK_CELLS }, (_, i) => i);
  const walking = Object.keys(view).length > 0;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const shown = (team, index) => view[`${team}-${index}`] ?? game[team][index];

  function pathFor(from, to) {
    if (from === HOME) return [0];
    const path = [];
    for (let cell = from + 1; cell <= to; cell += 1) path.push(cell);
    return path;
  }

  function walk(moves, done) {
    const steps = [];
    moves.forEach((move) => {
      let prev = move.from;
      pathFor(move.from, move.to).forEach((cell) => {
        steps.push({ id: move.id, from: prev, to: cell });
        prev = cell;
      });
    });
    if (steps.length === 0) {
      done();
      return;
    }

    let at = 0;
    steps.forEach((step, k) => {
      const last = k === steps.length - 1;
      timers.current.push(
        setTimeout(() => {
          setView((prev) => ({ ...prev, [step.id]: step.to }));
          hopFromTo(step.id, step.from, step.to, { quick: !last });
          if (last) timers.current.push(setTimeout(done, LAST_MS));
        }, at),
      );
      at += last ? 0 : STEP_MS;
    });
  }

  function play(index) {
    if (walking) return;
    const before = game;
    const after = moveParchisPiece(before, index);
    if (after === before) return;

    const moves = [];
    if (after.you[index] !== before.you[index]) {
      moves.push({ id: `you-${index}`, from: before.you[index], to: after.you[index] });
    }
    after.rival.forEach((pos, i) => {
      if (pos !== before.rival[i]) moves.push({ id: `rival-${i}`, from: before.rival[i], to: pos });
    });

    walk(moves, () => {
      setView({});
      setGame(after);
    });
  }

  function pawn(team, index, cell) {
    const id = `${team}-${index}`;
    const hop = forPiece(id, cell);
    return (
      <span
        key={id}
        className={`parchis-piece ${team}${hop ? ` fig-hop${hop.quick ? ' fig-hop--quick' : ''}` : ''}`}
        style={hop ? { '--hop-x': `${hop.dx}px`, '--hop-y': `${hop.dy}px` } : undefined}
        onAnimationEnd={() => hop && clear(id)}
        title={`${team === 'you' ? 'Tu ficha' : 'Rival'} ${index + 1}`}
      >
        <span className="fig-3d fig-3d--small">
          <ParchisPawn team={team} index={index} />
        </span>
      </span>
    );
  }

  return (
    <section className="ct-game" aria-label="ParchisTak">
      <header className="ct-head">
        <div>
          <h2 className="ct-title">ParchisTak</h2>
          <p className="ct-sub">
            Tira el dado y toca una ficha para avanzar. Un 5 o un 6 la saca de casa.
          </p>
        </div>
      </header>

      {/* Las pantallas de los equipos van arriba; la pista, debajo. */}
      <div className="ct-grid-2">
        <div className="ct-panel column">
          <span className="ct-label">Tus 4 granjeros (rojo, amarillo, azul y verde)</span>
          <ul className="parchis-hand">
            {game.you.map((pos, index) => {
              const movable = game.dice !== null && canMove(pos, game.dice);
              return (
                <li key={index}>
                  <button
                    type="button"
                    className={`parchis-piece-btn${movable ? ' movable' : ''}`}
                    onClick={() => play(index)}
                    disabled={!movable || walking}
                  >
                    <span className="parchis-fig">
                      <ParchisPawn team="you" index={index} />
                    </span>
                    <span>{posLabel(pos)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="ct-panel column">
          <span className="ct-label">Granjeros del Rival Tak (ámbar)</span>
          <ul className="parchis-hand">
            {game.rival.map((pos, index) => (
              <li key={index} className="parchis-rival-row">
                <span className="parchis-fig">
                  <ParchisPawn team="rival" index={index} />
                </span>
                <span>{posLabel(pos)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="ct-board">
        <div className="parchis-track" aria-label="Pista de 20 casillas" ref={rootRef}>
          {cells.map((cell) => {
            const mine = game.you.map((_, i) => i).filter((i) => shown('you', i) === cell);
            const rivals = game.rival.map((_, i) => i).filter((i) => shown('rival', i) === cell);
            return (
              <div
                key={cell}
                data-cell={cell}
                style={{ gridArea: ringArea(cell) }}
                className={`parchis-cell tone-${cell % 4}${cell === TRACK_CELLS - 1 ? ' last' : ''}`}
              >
                <span className="parchis-cell-n">{cell + 1}</span>
                <span className="parchis-cell-pieces">
                  {mine.map((i) => pawn('you', i, cell))}
                  {rivals.map((i) => pawn('rival', i, cell))}
                </span>
              </div>
            );
          })}
          {/* El centro es la casa: de ahí saltan las fichas a la casilla 1. La
              meta va dentro, con las que ya han llegado. */}
          <div className="parchis-center" data-cell={HOME}>
            <p className="parchis-center-title">Casa</p>
            <span className="parchis-center-chips" aria-hidden="true">
              {game.you.map((_, i) => (
                <span key={i} style={{ background: FARM_COLORS[i % FARM_COLORS.length] }} />
              ))}
            </span>
            <div className="parchis-goal" data-cell={GOAL}>
              <span className="parchis-goal-label">Meta</span>
              <span className="parchis-cell-pieces">
                {game.you.map((_, i) => (shown('you', i) === GOAL ? pawn('you', i, GOAL) : null))}
                {game.rival.map((_, i) => (shown('rival', i) === GOAL ? pawn('rival', i, GOAL) : null))}
              </span>
            </div>
            <span className="parchis-center-note">
              {game.you.filter((pos) => pos === HOME).length} tuyas sin salir
            </span>
          </div>
        </div>

        <div className="ct-under">
          <span className="ct-badge" aria-live="polite">
            <IconDice size={16} />
            Dado: {game.dice ?? '—'}
          </span>
          <button
            type="button"
            className="ct-btn primary"
            onClick={() => setGame((prev) => rollParchis(prev))}
            disabled={game.dice !== null || Boolean(game.winner) || walking}
          >
            <IconDice size={18} />
            Lanzar dado
          </button>
        </div>
      </div>

      <ul className="ct-log" aria-label="Estado de la mesa">
        {game.log.slice(-2).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>

      {game.winner && (
        <div className="ct-result" role="status">
          {game.winner === 'you' ? '¡Las cuatro fichas en meta! Ganas.' : 'El Rival Tak llega antes a la meta.'}
          <button type="button" className="ct-btn ghost" onClick={() => setGame(createParchis())}>
            Nueva partida
          </button>
        </div>
      )}
    </section>
  );
}
