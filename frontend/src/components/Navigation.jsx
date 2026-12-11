import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import CasinoTakLogo from './casino/CasinoTakLogo';
import {
  IconHome,
  IconPlus,
  IconMessage,
  IconUser,
  IconSearch,
  IconBell,
  IconBag,
  IconWall,
  IconBroadcast,
} from './icons';
import Fireworks, { useFireworks, celebrate } from './Fireworks';
import api from '../api/client';
import { pulseIcon } from '../lib/tapFx';

// Cinco huecos, como el diseño de referencia: Inicio, Juegos, crear, Bandeja y
// Perfil. Facetak y TAK Live Creator salen de la barra y pasan a la barra
// superior, para no perder el acceso a ninguna pantalla.
const TABS = [
  { id: 'feed', label: 'Inicio', Icon: IconHome },
  // La sala de juegos, con su emblema (la ruleta de Casinotak).
  { id: 'poker', label: 'Juegos', poker: true },
  { id: 'upload', label: 'Subir', Icon: IconPlus, primary: true },
  { id: 'messages', label: 'Bandeja', Icon: IconMessage },
  { id: 'profile', label: 'Perfil', Icon: IconUser },
];

// Segunda fila de la barra: cinco accesos que se abren como pestaña emergente
// encima de la pantalla actual. No son destinos (no se "está" en ellos): se
// miran un momento y se cierran, y por eso no hacen perder el sitio en el feed
// ni el vídeo que se estaba viendo.
const SHEET_TABS = [
  { id: 'explore', label: 'Explorar', Icon: IconSearch },
  { id: 'activity', label: 'Avisos', Icon: IconBell },
  { id: 'tienda', label: 'Tienda', Icon: IconBag },
  { id: 'wall', label: 'Facetak', Icon: IconWall },
  { id: 'squads', label: 'Live', Icon: IconBroadcast },
];

// Cada sección tiene su propia pantalla. La barra lleva lo que se usa a diario y
// el resto vive dentro del perfil, que es como lo hace TikTok. La lupa y la
// campana de la barra superior se han ido: ya estaban aquí como "Explorar" y
// "Avisos", y dos copias del mismo acceso solo hacían dudar de cuál tocar.
export default function Navigation({ currentView, setCurrentView, sheet, onOpenSheet, hidden = false }) {
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const [unread, setUnread] = useState(0);
  // Avisos sin leer. El número vivía en la campana de arriba; al quitarla, el
  // contador se muda al botón "Avisos" para no perder el aviso.
  const [alerts, setAlerts] = useState(0);
  // Fuegos artificiales del botón de Juegos: al tocar la pestaña que abre
  // Casinotak, la ruleta da una vuelta y estallan los fuegos. La capa se pinta
  // por encima de todo y se apaga sola.
  const { bursts, fire } = useFireworks();
  const [casinoSpinning, setCasinoSpinning] = useState(false);

  const tabs = TABS;

  // El contador se recalcula desde la bandeja en lugar de incrementarse a mano:
  // así nunca se desincroniza si llegan mensajes desde otra pestaña o si el
  // usuario los lee en el móvil.
  useEffect(() => {
    if (!user) {
      setUnread(0);
      return undefined;
    }

    let active = true;
    const refresh = () => {
      api
        .get('/messages/conversations')
        .then(({ data }) => {
          if (!active) return;
          const total = (Array.isArray(data?.conversations) ? data.conversations : [])
            .reduce((sum, c) => sum + (c.unread || 0), 0);
          setUnread(total);
        })
        .catch(() => {});
    };

    refresh();
    // Al llegar un mensaje, además de refrescar el contador, el icono de TakTak
    // Móvil se retuerce: el aviso se "siente" sin abrir la conversación.
    const unsubscribe = subscribe('chat:notify', () => {
      pulseIcon('messages');
      refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user, subscribe, currentView]);

  // Se relee al cambiar de pantalla o de panel: abrir "Avisos" los marca leídos
  // en el servidor y al volver el contador tiene que reflejarlo.
  useEffect(() => {
    if (!user) {
      setAlerts(0);
      return undefined;
    }

    let active = true;
    api
      .get('/notifications/unread-count')
      .then(({ data }) => {
        if (active) setAlerts(Number(data?.unread) || 0);
      })
      .catch(() => {});

    const unsubscribe = subscribe('notification:new', () => {
      pulseIcon('activity');
      setAlerts((prev) => prev + 1);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user, subscribe, currentView, sheet]);

  // Tocar el botón de Juegos (el de la barra inferior) abre Casinotak y, de
  // paso, celebra la entrada: la ruleta gira y salen fuegos desde el propio
  // botón. El evento da la posición para que estallen justo ahí.
  const openCasino = useCallback(
    (event) => {
      setCurrentView('poker');
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX || rect.left + rect.width / 2;
      const y = event.clientY || rect.top + rect.height / 2;
      celebrate(fire, x, y);
      setCasinoSpinning(true);
      setTimeout(() => setCasinoSpinning(false), 1200);
    },
    [fire, setCurrentView],
  );

  return (
    <nav
      className={`tabbar${hidden ? ' tabbar--hidden' : ''}`}
      aria-label="Navegación principal"
      aria-hidden={hidden || undefined}
    >
      <div className="tabbar-row">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tabbar-btn ${currentView === tab.id && !sheet ? 'active' : ''} ${
              tab.primary ? 'primary' : ''
            } ${tab.poker && casinoSpinning ? 'casino-spinning' : ''}`}
            onClick={tab.poker ? openCasino : () => setCurrentView(tab.id)}
            aria-current={currentView === tab.id && !sheet ? 'page' : undefined}
          >
            <span className="tabbar-icon" data-tak-icon={tab.id} aria-hidden="true">
              {tab.poker ? (
                <CasinoTakLogo size={24} className="tabbar-casino-logo" spinning={casinoSpinning} />
              ) : (
                <tab.Icon size={24} />
              )}
            </span>
            <span className={`tabbar-label${tab.poker ? ' tabbar-label-poker' : ''}`}>
              {tab.label}
            </span>
            {tab.id === 'messages' && unread > 0 && (
              <span className="nav-badge" aria-label={`${unread} sin leer`}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="tabbar-row tabbar-row-sheet">
        {SHEET_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tabbar-btn tabbar-btn-sheet ${sheet === tab.id ? 'active' : ''}`}
            onClick={() => onOpenSheet?.(tab.id)}
            aria-pressed={sheet === tab.id}
          >
            <span className="tabbar-icon" data-tak-icon={tab.id} aria-hidden="true">
              <tab.Icon size={19} />
            </span>
            <span className="tabbar-label">{tab.label}</span>
            {tab.id === 'activity' && alerts > 0 && (
              <span className="nav-badge" aria-label={`${alerts} avisos sin leer`}>
                {alerts > 9 ? '9+' : alerts}
              </span>
            )}
          </button>
        ))}
      </div>
      {/* Los fuegos del botón de Juegos, en una capa fija por encima de todo. */}
      <Fireworks bursts={bursts} />
    </nav>
  );
}
