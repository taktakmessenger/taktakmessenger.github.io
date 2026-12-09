import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import api from '../api/client';
import { pulseIcon } from '../lib/tapFx';
import { IconBell, IconSearch } from './icons';
import WalletButton from './WalletButton';

// Barra superior de la app: la billetera, la campana de avisos y la lupa de
// buscar, las tres arriba y fuera de la barra inferior.
//
// Facetak y TAK Live Creator estaban aquí y se han ido: con la billetera no
// caben en 390 px y tapaban el título de la pantalla (se veía "Actividad" con
// los botones encima). Las dos siguen en el menú del perfil, y Facetak además en
// la pestaña "Publicaciones" del feed, que es de donde se entra siempre.
export default function AppTopBar({ currentView, onOpenActivity, onSearch, onOpen }) {
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const [alerts, setAlerts] = useState(0);

  // El contador se lee del servidor al arrancar y se sube solo cuando llega un
  // aviso por socket; no se incrementa con cada evento para no desincronizarse.
  useEffect(() => {
    if (!user) {
      setAlerts(0);
      return undefined;
    }
    let active = true;
    api
      .get('/notifications/unread-count')
      .then(({ data }) => { if (active) setAlerts(Number(data?.unread) || 0); })
      .catch(() => {});
    const unsubscribe = subscribe('notification:new', () => {
      // La campana se menea al llegar el aviso: se ve sin mirar el contador.
      pulseIcon('bell');
      setAlerts((prev) => prev + 1);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user, subscribe, currentView]);

  // La barra se pinta también sin sesión: la BILLETERA es la puerta de entrada
  // a la tienda y a los regalos, y esconderla hacía que un visitante nuevo no
  // supiera que existe. La campana sí es solo para quien tiene cuenta.

  // En el feed la barra va a la izquierda: arriba a la derecha vive el botón de
  // sonido del reel. En el resto de pantallas va a la derecha, que es donde no
  // hay nada (las cabeceras llevan el volver a la izquierda).
  const side = currentView === 'feed' ? 'app-topbar--left' : 'app-topbar--right';

  return (
    <div className={`app-topbar ${side}`}>
      <WalletButton onOpen={onOpen} loginOnly={!user} />
      {user && (
        <button
          type="button"
          className={`app-topbar-btn ${currentView === 'activity' ? 'active' : ''}`}
          onClick={onOpenActivity}
          aria-label={alerts > 0 ? `Notificaciones, ${alerts} sin leer` : 'Notificaciones'}
          title="Notificaciones"
        >
          <IconBell size={20} data-pulse="bell" />
          {alerts > 0 && <span className="nav-badge" aria-hidden="true">{alerts > 9 ? '9+' : alerts}</span>}
        </button>
      )}
      <button
        type="button"
        className="app-topbar-btn"
        onClick={onSearch}
        aria-label="Buscar"
        title="Buscar"
      >
        <IconSearch size={20} />
      </button>
    </div>
  );
}
