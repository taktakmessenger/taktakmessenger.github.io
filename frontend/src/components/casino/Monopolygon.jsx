import { useState } from 'react';
import {
  MONOPOLY_BOARD,
  canBuy,
  createMonopolyGame,
  rollAndAdvance,
  buyPending,
  skipPending,
} from '../../lib/casino/monopoly';
import { formatCoins } from '../../lib/pokerUi';
import { IconBuilding, IconCoin, IconDice } from '../icons';
import { ParchisPawn } from './figures';
import { useHop } from './useHop';

// Las 16 casillas van en el anillo de una rejilla de 5x5 (perímetro exacto) y
// el centro queda libre para el emblema y el dado. El tablero es cuadrado, así
// que cada casilla mide un quinto exacto y la ficha se mide contra ella.
function ringArea(index) {
  if (index < 5) return `5 / ${5 - index} / 6 / ${6 - index}`;
  if (index < 8) return `${4 - (index - 5)} / 1 / ${5 - (index - 5)} / 2`;
  if (index < 13) return `1 / ${index - 7} / 2 / ${index - 6}`;
  return `${index - 11} / 5 / ${index - 10} / 6`;
}

// Monopolygon: un tablero de 16 casillas contra un bot. Las fichas son de
// mentira (no se toca el monedero TTC); lo que se aprende es a comprar renta.
export default function Monopolygon() {
  const [game, setGame] = useState(createMonopolyGame);

  const tile = game.pendingBuy === null ? null : MONOPOLY_BOARD[game.pendingBuy];
  const dice = game.lastRoll;
  const { rootRef, hopFromTo, clear, forPiece } = useHop();

  function roll() {
    const next = rollAndAdvance(game);
    // Al pasar por la salida la ficha vuelve al principio: animar ese salto se
    // vería como si retrocediera por todo el tablero, así que se coloca sin
    // movimiento.
    if (next.you.pos > game.you.pos) hopFromTo('you', game.you.pos, next.you.pos);
    if (next.bot.pos > game.bot.pos) hopFromTo('bot', game.bot.pos, next.bot.pos);
    setGame(next);
  }

  function token(id, title, cell) {
    const hop = forPiece(id, cell);
    return (
      <span
        key={hop ? `salto-${hop.n}` : id}
        className={`mono-token ${id}${hop ? ' fig-hop' : ''}`}
        style={hop ? { '--hop-x': `${hop.dx}px`, '--hop-y': `${hop.dy}px` } : undefined}
        onAnimationEnd={() => hop && clear(id)}
        title={title}
      >
        <span className="fig-3d fig-3d--small">
          <ParchisPawn team={id === 'you' ? 'you' : 'rival'} index={id === 'you' ? 0 : 1} />
        </span>
      </span>
    );
  }

  return (
    <section className="ct-game" aria-label="Monopolygon">
      <header className="ct-head">
        <div>
          <h2 className="ct-title">Monopolygon</h2>
          <p className="ct-sub">
            Compra distritos TakTak, cobra rentas y deja al Bot Tak sin fichas.
          </p>
        </div>
      </header>

      <div className="mono-scores">
        <div className="mono-score you">
          <span>Tú</span>
          <strong><IconCoin size={14} /> {formatCoins(game.you.chips)}</strong>
        </div>
        <div className="mono-score bot">
          <span>Bot Tak</span>
          <strong><IconCoin size={14} /> {formatCoins(game.bot.chips)}</strong>
        </div>
        {game.botRoll && (
          <span className="mono-bot-roll">
            Última tirada del bot: {game.botRoll[0]} + {game.botRoll[1]}
          </span>
        )}
      </div>

      {/* La pantalla de la partida va arriba; el tablero, debajo. */}
      <div className="ct-panel">
        <div className="ct-panel-info">
          <span className="ct-label">Casilla actual</span>
          <strong className="ct-value">
            <IconBuilding size={16} /> {MONOPOLY_BOARD[game.you.pos].name}
          </strong>
        </div>
        {tile ? (
          <span className="ct-hint">Puedes comprar {tile.name} por {tile.price}.</span>
        ) : (
          <span className="ct-hint">Tira los dados para mover tu ficha.</span>
        )}
      </div>

      <div className="ct-board">
        <div className="mono-frame">
          <div className="mono-board" ref={rootRef}>
            {MONOPOLY_BOARD.map((item) => {
              const owner = game.owner[item.id];
              const hereYou = game.you.pos === item.id;
              const hereBot = game.bot.pos === item.id;
              return (
                <div
                  key={item.id}
                  data-cell={item.id}
                  style={{ gridArea: ringArea(item.id) }}
                  className={[
                    'mono-tile',
                    `kind-${item.kind}`,
                    owner ? `owned-${owner}` : '',
                    game.pendingBuy === item.id ? 'pending' : '',
                  ].filter(Boolean).join(' ')}
                >
                  <span className="mono-tile-name">{item.name}</span>
                  {item.kind === 'district' ? (
                    <span className="mono-tile-price">
                      {item.price} · renta {item.rent}
                    </span>
                  ) : (
                    <span className="mono-tile-price mono-tile-special">
                      {item.kind === 'bonus' ? 'Cobra 150' : item.kind === 'tax' ? 'Paga 120' : 'Casilla'}
                    </span>
                  )}
                  <span className="mono-tile-owner">
                    {owner === 'you' ? 'Tuya' : owner === 'bot' ? 'Bot Tak' : ''}
                  </span>
                  <span className="mono-tokens">
                    {hereYou && token('you', 'Tu ficha', item.id)}
                    {hereBot && token('bot', 'Ficha del bot', item.id)}
                  </span>
                </div>
              );
            })}

            <div className="mono-center">
              <p className="mono-center-title">Monopolygon</p>
              <span className="mono-center-dice" aria-hidden="true">
                {dice ? `${dice[0]} · ${dice[1]}` : '—'}
              </span>
              <p className="mono-center-sub">{MONOPOLY_BOARD[game.you.pos].name}</p>
            </div>
          </div>
        </div>

        <div className="ct-under">
          <span className="ct-badge" aria-live="polite">
            <IconDice size={16} />
            Dados: {dice ? `${dice[0]} + ${dice[1]}` : '—'}
          </span>
          <button
            type="button"
            className="ct-btn primary"
            onClick={roll}
            disabled={game.pendingBuy !== null || Boolean(game.winner)}
          >
            <IconDice size={18} />
            Tirar dados
          </button>
          {tile && (
            <>
              <button
                type="button"
                className="ct-btn primary"
                onClick={() => setGame((prev) => buyPending(prev))}
                disabled={!canBuy(game)}
              >
                Comprar por {tile.price}
              </button>
              <button
                type="button"
                className="ct-btn ghost"
                onClick={() => setGame((prev) => skipPending(prev))}
              >
                Dejar pasar
              </button>
            </>
          )}
        </div>
      </div>

      {game.winner && (
        <div className="ct-result" role="status">
          {game.winner === 'you' && 'Ganas la partida: el Bot Tak se queda sin fichas.'}
          {game.winner === 'bot' && 'El Bot Tak te deja sin fichas. Otra ronda.'}
          {game.winner === 'draw' && 'Empate: los dos os quedáis sin fichas.'}
          <button type="button" className="ct-btn ghost" onClick={() => setGame(createMonopolyGame())}>
            Nueva partida
          </button>
        </div>
      )}

      <ul className="ct-log" aria-label="Registro de la mesa">
        {game.log.slice(-5).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
