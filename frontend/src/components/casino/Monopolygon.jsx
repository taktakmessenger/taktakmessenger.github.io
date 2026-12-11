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

// Monopolygon: un tablero de 16 casillas contra un bot. Las fichas son de
// mentira (no se toca el monedero TTC); lo que se aprende es a comprar renta.
export default function Monopolygon() {
  const [game, setGame] = useState(createMonopolyGame);

  const tile = game.pendingBuy === null ? null : MONOPOLY_BOARD[game.pendingBuy];
  const dice = game.lastRoll;

  return (
    <section className="ct-game" aria-label="Monopolygon">
      <header className="ct-head">
        <div>
          <h2 className="ct-title">Monopolygon</h2>
          <p className="ct-sub">
            Compra distritos TakTak, cobra rentas y deja al Bot Tak sin fichas.
          </p>
        </div>
        <div className="ct-actions">
          <span className="ct-badge" aria-live="polite">
            <IconDice size={16} />
            Dados: {dice ? `${dice[0]} + ${dice[1]}` : '—'}
          </span>
          <button
            type="button"
            className="ct-btn primary"
            onClick={() => setGame((prev) => rollAndAdvance(prev))}
            disabled={game.pendingBuy !== null || Boolean(game.winner)}
          >
            <IconDice size={18} />
            Tirar dados
          </button>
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

      <div className="mono-board">
        {MONOPOLY_BOARD.map((item) => {
          const owner = game.owner[item.id];
          const hereYou = game.you.pos === item.id;
          const hereBot = game.bot.pos === item.id;
          return (
            <div
              key={item.id}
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
                {hereYou && <span className="mono-token you" title="Tu ficha" />}
                {hereBot && <span className="mono-token bot" title="Ficha del bot" />}
              </span>
            </div>
          );
        })}
      </div>

      <div className="ct-panel">
        <div className="ct-panel-info">
          <span className="ct-label">Casilla actual</span>
          <strong className="ct-value">
            <IconBuilding size={16} /> {MONOPOLY_BOARD[game.you.pos].name}
          </strong>
        </div>
        {tile ? (
          <div className="ct-panel-buttons">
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
          </div>
        ) : (
          <span className="ct-hint">Tira los dados para mover tu ficha.</span>
        )}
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
