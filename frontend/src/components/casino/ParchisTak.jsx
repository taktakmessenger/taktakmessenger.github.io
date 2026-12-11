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

function posLabel(pos) {
  if (pos === HOME) return 'En casa';
  if (pos === GOAL) return 'En meta';
  return `Casilla ${pos + 1}`;
}

// ParchisTak: una pista de 20 casillas, tus cuatro fichas y un rival que tira
// solo. Se sale de casa con 5 o 6 y no se puede rebasar la meta.
export default function ParchisTak() {
  const [game, setGame] = useState(createParchis);
  const cells = Array.from({ length: TRACK_CELLS }, (_, i) => i);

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

      <div className="parchis-track" aria-label="Pista de 20 casillas">
        {cells.map((cell) => {
          const mine = game.you.reduce((acc, pos, i) => (pos === cell ? [...acc, i] : acc), []);
          const rivals = game.rival.reduce((acc, pos, i) => (pos === cell ? [...acc, i] : acc), []);
          return (
            <div
              key={cell}
              className={`parchis-cell${cell === TRACK_CELLS - 1 ? ' last' : ''}`}
            >
              <span className="parchis-cell-n">{cell + 1}</span>
              <span className="parchis-cell-pieces">
                {mine.map((i) => (
                  <span key={`y${i}`} className="parchis-piece you" title={`Tu ficha ${i + 1}`}>
                    {i + 1}
                  </span>
                ))}
                {rivals.map((i) => (
                  <span key={`r${i}`} className="parchis-piece rival" title={`Rival ${i + 1}`}>
                    {i + 1}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
        <div className="parchis-cell goal">
          <span className="parchis-cell-n">Meta</span>
        </div>
      </div>

      <div className="ct-grid-2">
        <div className="ct-panel column">
          <span className="ct-label">Tus 4 fichas (equipo violeta)</span>
          <ul className="parchis-hand">
            {game.you.map((pos, index) => {
              const movable = game.dice !== null && canMove(pos, game.dice);
              return (
                <li key={index}>
                  <button
                    type="button"
                    className={`parchis-piece-btn${movable ? ' movable' : ''}`}
                    onClick={() => setGame((prev) => moveParchisPiece(prev, index))}
                    disabled={!movable}
                  >
                    <span className="parchis-piece you">{index + 1}</span>
                    <span>{posLabel(pos)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="ct-panel column">
          <span className="ct-label">Rival Tak</span>
          <ul className="parchis-hand">
            {game.rival.map((pos, index) => (
              <li key={index} className="parchis-rival-row">
                <span className="parchis-piece rival">{index + 1}</span>
                <span>{posLabel(pos)}</span>
              </li>
            ))}
          </ul>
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

      <ul className="ct-log" aria-label="Estado de la mesa">
        {game.log.slice(-4).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
