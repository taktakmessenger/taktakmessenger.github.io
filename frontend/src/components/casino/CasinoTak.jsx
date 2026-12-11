import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { formatCoins } from '../../lib/pokerUi';
import PokerLobby from '../PokerLobby';
import PokerTakLogo from '../PokerTakLogo';
import { IconBuilding, IconChess, IconChips, IconDomino } from '../icons';
import AjedrezTak from './AjedrezTak';
import CasinoMedia from './CasinoMedia';
import DominoTak from './DominoTak';
import Monopolygon from './Monopolygon';
import ParchisTak from './ParchisTak';

// Casino Tak: la sala de juegos. POKERTAK sigue siendo la mesa principal y
// conserva su vestíbulo, sus torneos y su mesa; alrededor se sientan cuatro
// juegos de tablero que se juegan en local, sin tocar el monedero.
const GAMES = [
  { id: 'pokertak', label: 'PokerTak', hint: 'Mesa principal' },
  { id: 'monopolygon', label: 'Monopolygon', hint: 'Compra distritos' },
  { id: 'parchistak', label: 'ParchisTak', hint: 'Carrera a la meta' },
  { id: 'ajedreztak', label: 'AjedrezTak', hint: 'Duelo de tablero' },
  { id: 'dominotak', label: 'Dominó Tak', hint: 'Clásico y cubano' },
];

function GameIcon({ id, size = 18 }) {
  if (id === 'pokertak') return <PokerTakLogo size={size} />;
  if (id === 'monopolygon') return <IconBuilding size={size} />;
  if (id === 'parchistak') return <IconChips size={size} />;
  if (id === 'ajedreztak') return <IconChess size={size} />;
  return <IconDomino size={size} />;
}

export default function CasinoTak({ onBack }) {
  const { user } = useAuth();
  const [game, setGame] = useState('pokertak');
  const [coins, setCoins] = useState(null);

  // El saldo es informativo: los juegos de tablero no cobran ni pagan. Solo se
  // pide cuando hay sesión, para no llenar de 401 la consola del invitado.
  useEffect(() => {
    if (!user) {
      setCoins(null);
      return undefined;
    }
    let alive = true;
    api.get('/wallet')
      .then(({ data }) => { if (alive) setCoins(data.coins); })
      .catch(() => {});
    return () => { alive = false; };
  }, [user]);

  return (
    <div className="casino">
      <header className="casino-head">
        <div className="casino-brand">
          <button type="button" className="casino-back" onClick={onBack} aria-label="Volver">
            ←
          </button>
          <span className="casino-mark" aria-hidden="true">
            <IconChips size={20} />
          </span>
          <div className="casino-brand-text">
            <strong className="casino-name">Casino Tak</strong>
            <span className="casino-sub">Sala en vivo · 5 mesas con cámara y voz</span>
          </div>
        </div>

        {user && (
          <span className="casino-balance" title="Tus monedas TTC">
            <IconChips size={15} />
            {coins === null ? '—' : `${formatCoins(coins)} TTC`}
          </span>
        )}
      </header>

      <nav className="casino-tabs" role="tablist" aria-label="Juegos de Casino Tak">
        {GAMES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`casino-tab-${item.id}`}
            aria-controls="casino-panel"
            aria-selected={game === item.id}
            className={`casino-tab${game === item.id ? ' on' : ''}`}
            onClick={() => setGame(item.id)}
            title={item.hint}
          >
            <GameIcon id={item.id} />
            <span>{item.label}</span>
            {item.id === 'pokertak' && <em className="casino-tab-tag">Principal</em>}
          </button>
        ))}
      </nav>

      <div className="casino-body">
        <main
          className="casino-main"
          id="casino-panel"
          role="tabpanel"
          aria-labelledby={`casino-tab-${game}`}
        >
          {game === 'pokertak' && <PokerLobby embedded />}
          {game === 'monopolygon' && <Monopolygon />}
          {game === 'parchistak' && <ParchisTak />}
          {game === 'ajedreztak' && <AjedrezTak />}
          {game === 'dominotak' && <DominoTak />}
        </main>
        <CasinoMedia allowCamera={game !== 'pokertak'} />
      </div>
    </div>
  );
}
