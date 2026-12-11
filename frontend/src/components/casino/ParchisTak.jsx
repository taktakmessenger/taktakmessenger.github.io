import { useState } from 'react';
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
import { ParchisPawn } from './figures';
import { useHop } from './useHop';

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
  const { rootRef, hopFromTo, clear, forPiece } = useHop();
  const cells = Array.from({ length: TRACK_CELLS }, (_, i) => i);

  function play(index) {
    const from = game.you[index];
    const next = moveParchisPiece(game, index);
    hopFromTo(`you-${index}`, from, next.you[index]);
    setGame(next);
  }

  function pawn(team, index, cell) {
    const id = `${team}-${index}`;
    const hop = forPiece(id, cell);
    return (
      <span
        key={id}
        className={`parchis-piece ${team}${hop ? ' fig-hop' : ''}`}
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
        <div className="ct-actions">
          <span className="ct-badge" aria-live="polite">
            <IconDice size={16} />
            Dado: {game.dice ?? '—'}
          </span>
          <button
            type="button"
            className="ct-btn primary"
            onClick={() => setGame((prev) => rollParchis(prev))}
            disabled={game.dice !== null || Boolean(game.winner)}
          >
            <IconDice size={18} />
            Lanzar dado
          </button>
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
                    disabled={!movable}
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

      <ul className="ct-log" aria-label="Estado de la mesa">
        {game.log.slice(-2).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>

      <div className="parchis-track" aria-label="Pista de 20 casillas" ref={rootRef}>
        {cells.map((cell) => {
          const mine = game.you.reduce((acc, pos, i) => (pos === cell ? [...acc, i] : acc), []);
          const rivals = game.rival.reduce((acc, pos, i) => (pos === cell ? [...acc, i] : acc), []);
          return (
            <div
              key={cell}
              data-cell={cell}
              className={`parchis-cell${cell === TRACK_CELLS - 1 ? ' last' : ''}`}
            >
              <span className="parchis-cell-n">{cell + 1}</span>
              <span className="parchis-cell-pieces">
                {mine.map((i) => pawn('you', i, cell))}
                {rivals.map((i) => pawn('rival', i, cell))}
              </span>
            </div>
          );
        })}
        <div className="parchis-cell goal" data-cell={GOAL}>
          <span className="parchis-cell-n">Meta</span>
          <span className="parchis-cell-pieces">
            {game.you.map((pos, i) => (pos === GOAL ? pawn('you', i, GOAL) : null))}
            {game.rival.map((pos, i) => (pos === GOAL ? pawn('rival', i, GOAL) : null))}
          </span>
        </div>
      </div>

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
