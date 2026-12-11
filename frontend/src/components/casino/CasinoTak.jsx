import { useCallback, useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { formatCoins } from '../../lib/pokerUi';
import Fireworks, { celebrate, useFireworks } from '../Fireworks';
import PokerLobby from '../PokerLobby';
import PokerTakLogo from '../PokerTakLogo';
import { IconBuilding, IconChess, IconChips, IconDomino } from '../icons';
import CasinoTakLogo from './CasinoTakLogo';
import AjedrezTak from './AjedrezTak';
import CasinoMedia from './CasinoMedia';
import DominoTak from './DominoTak';
import Monopolygon from './Monopolygon';
import ParchisTak from './ParchisTak';

// Casinotak: la sala de juegos. POKERTAK sigue siendo la mesa principal y
// conserva su vestíbulo, sus torneos y su mesa; alrededor se sientan cuatro
// juegos de tablero que se juegan en local, sin tocar el monedero.
//
// La ruleta es el emblema de la sala: al tocarla da una vuelta y estalla en
// fuegos artificiales, el mismo gesto que el botón de la barra inferior.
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
  const [spinning, setSpinning] = useState(false);
  const { bursts, fire } = useFireworks();

  // La ruleta gira y celebra justo donde se ha tocado: el estallido sale del
  // propio emblema, no del centro de la pantalla.
  const spinEmblem = useCallback((event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX || rect.left + rect.width / 2;
    const y = event.clientY || rect.top + rect.height / 2;
    celebrate(fire, x, y);
    setSpinning(true);
    setTimeout(() => setSpinning(false), 1200);
  }, [fire]);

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
          <button
            type="button"
            className="casino-emblem"
            onClick={spinEmblem}
            aria-label="Casinotak: girar la ruleta"
          >
            <CasinoTakLogo size={42} spinning={spinning} />
          </button>
          <div className="casino-brand-text">
            <strong className="casino-name">Casinotak</strong>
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

      <nav className="casino-tabs" role="tablist" aria-label="Juegos de Casinotak">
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

      <Fireworks bursts={bursts} />
    </div>
  );
}
