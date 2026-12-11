import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import './styles/App.css';
import './styles/premium.css';
import './styles/casino.css';
import AjedrezTak from './components/casino/AjedrezTak';
import ParchisTak from './components/casino/ParchisTak';
import Monopolygon from './components/casino/Monopolygon';
import DominoTak from './components/casino/DominoTak';

// Vista previa de los tableros de Casinotak.
//
// Es una página aparte de la app (`preview.html`) para poder enseñar los juegos
// sin cuenta y sin backend: los cuatro tableros se juegan en local, así que no
// necesitan sesión, cámara ni monedero. Cuando la app entera está caída (por
// ejemplo, un despliegue parado), esta página sigue sirviendo para revisar el
// diseño desde el móvil.
const GAMES = [
  { id: 'ajedreztak', label: 'AjedrezTak', render: () => <AjedrezTak /> },
  { id: 'parchistak', label: 'ParchisTak', render: () => <ParchisTak /> },
  { id: 'monopolygon', label: 'Monopolygon', render: () => <Monopolygon /> },
  { id: 'dominotak', label: 'Dominó Tak', render: () => <DominoTak /> },
];

function Preview() {
  const [game, setGame] = useState(GAMES[0].id);
  const [flat, setFlat] = useState(false);
  const current = GAMES.find((item) => item.id === game) || GAMES[0];

  return (
    <div className={`casino preview${flat ? ' casino--flat' : ''}`}>
      <header className="casino-head">
        <div className="casino-brand">
          <div className="casino-brand-text">
            <strong className="casino-name">Casinotak</strong>
            <span className="casino-sub">Vista previa de los tableros</span>
          </div>
        </div>
        <div className="casino-head-actions">
          <button
            type="button"
            className={`casino-3d${flat ? '' : ' on'}`}
            onClick={() => setFlat((prev) => !prev)}
            aria-pressed={!flat}
          >
            {flat ? 'Vista 2D' : 'Vista 3D'}
          </button>
        </div>
      </header>

      <nav className="casino-tabs" role="tablist" aria-label="Tableros de Casinotak">
        {GAMES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={game === item.id}
            className={`casino-tab${game === item.id ? ' on' : ''}`}
            onClick={() => setGame(item.id)}
          >
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="casino-body casino-body--boards">
        <main className="casino-main" role="tabpanel" aria-label={current.label}>
          {current.render()}
        </main>
      </div>

      <p className="preview-note">
        Los cuatro juegos se juegan contra un bot, en local: no hace falta cuenta
        y no se gasta ni se gana nada.
      </p>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
