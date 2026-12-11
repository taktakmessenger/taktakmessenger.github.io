import { useState } from 'react';
import {
  DOMINO_MODES,
  canPlay,
  createDominoGame,
  drawDominoTile,
  endsOf,
  playDominoTile,
  pips,
} from '../../lib/casino/domino';
import { IconDomino } from '../icons';

// Posiciones de los puntos en una cara de 3x3, por valor de la ficha.
const PIPS = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
  7: [0, 2, 3, 4, 5, 6, 8],
  8: [0, 2, 3, 4, 5, 6, 7, 8],
  9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
};

function DominoHalf({ value }) {
  const dots = PIPS[value] || [];
  return (
    <span className="domino-half" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={dots.includes(i) ? 'domino-pip on' : 'domino-pip'} />
      ))}
    </span>
  );
}

function DominoTile({ tile, className = '', ...rest }) {
  return (
    <button type="button" className={`domino-tile ${className}`.trim()} {...rest}>
      <DominoHalf value={tile.a} />
      <span className="domino-divider" aria-hidden="true" />
      <DominoHalf value={tile.b} />
      <span className="domino-label">{tile.a}|{tile.b}</span>
    </button>
  );
}

// Dominó Tak: Clásico (doble 6) o Cubano (doble 9). La mesa se juega contra un
// rival que roba del pozo cuando no tiene ficha.
export default function DominoTak() {
  const [game, setGame] = useState(() => createDominoGame('clasico'));
  const ends = endsOf(game.chain);

  return (
    <section className="ct-game" aria-label="Dominó Tak">
      <header className="ct-head">
        <div>
          <h2 className="ct-title">Dominó Tak</h2>
          <p className="ct-sub">
            {DOMINO_MODES[game.mode].label}: encaja tus fichas por cualquiera de los dos extremos.
          </p>
        </div>
      </header>

      <div className="ct-panel">
        <div className="ct-panel-info">
          <span className="ct-label">Extremos de la mesa</span>
          <strong className="ct-value">
            <IconDomino size={16} />
            {ends ? `${ends[0]} y ${ends[1]}` : 'Mesa vacía'}
          </strong>
        </div>
        <span className="ct-hint">
          Pozo: {game.pool.length} · Rival: {game.bot.length} fichas · Tú: {pips(game.you)} puntos
        </span>
      </div>

      {/* Tu mano va arriba; la mesa, debajo. */}
      <div className="ct-panel column">
        <div className="ct-panel-row">
          <span className="ct-label">Tu mano (toca una ficha para jugarla)</span>
        </div>
        <div className="domino-hand">
          {game.you.length === 0 ? (
            <span className="ct-hint">Sin fichas.</span>
          ) : (
            game.you.map((tile, index) => {
              const playable = canPlay(tile, ends);
              return (
                <DominoTile
                  key={`${tile.a}-${tile.b}-${index}`}
                  tile={tile}
                  className={playable ? 'playable' : 'blocked'}
                  disabled={!playable || Boolean(game.winner)}
                  onClick={() => setGame((prev) => playDominoTile(prev, index))}
                  aria-label={`Jugar ${tile.a}|${tile.b}`}
                />
              );
            })
          )}
        </div>
      </div>

      <div className="ct-board">
        <div className="domino-chain" aria-label="Fichas jugadas">
          {game.chain.length === 0 ? (
            <span className="ct-hint">La mesa está vacía: empieza tú.</span>
          ) : (
            game.chain.map((tile, index) => (
              <DominoTile key={`${tile.a}-${tile.b}-${index}`} tile={tile} className="on-table" disabled />
            ))
          )}
        </div>

        <div className="ct-under">
          <button
            type="button"
            className="ct-btn primary"
            onClick={() => setGame((prev) => drawDominoTile(prev))}
            disabled={Boolean(game.winner)}
          >
            Robar / Pasar
          </button>
          <button
            type="button"
            className="ct-btn ghost"
            aria-pressed={game.mode === 'clasico'}
            onClick={() => setGame(createDominoGame('clasico'))}
          >
            Clásico (Doble 6)
          </button>
          <button
            type="button"
            className="ct-btn ghost"
            aria-pressed={game.mode === 'cubano'}
            onClick={() => setGame(createDominoGame('cubano'))}
          >
            Cubano (Doble 9)
          </button>
        </div>
      </div>

      {game.winner && (
        <div className="ct-result" role="status">
          {game.winner === 'you' && '¡Ganas la mesa!'}
          {game.winner === 'bot' && 'Gana el rival. Otra mano.'}
          {game.winner === 'draw' && 'Mesa cerrada en tablas.'}
          <button
            type="button"
            className="ct-btn ghost"
            onClick={() => setGame(createDominoGame(game.mode))}
          >
            Nueva mano
          </button>
        </div>
      )}

      <ul className="ct-log" aria-label="Registro de la mesa">
        {game.log.slice(-4).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
