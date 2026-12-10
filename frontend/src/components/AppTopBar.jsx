import { useAuth } from '../contexts/AuthContext';
import WalletButton from './WalletButton';

// Barra superior de la app. Solo queda la billetera: la lupa y la campana se
// han ido a la barra de abajo, donde ya están "Explorar" y "Avisos". Tener dos
// copias del mismo acceso obligaba a mirar en dos sitios y en 390 px le comía
// el ancho al título de la pantalla.
//
// La billetera se pinta también sin sesión: es la puerta de entrada a la tienda
// y a los regalos, y esconderla hacía que un visitante nuevo no supiera que
// existe.
export default function AppTopBar({ currentView, onOpen }) {
  const { user } = useAuth();

  // En el feed la barra va a la izquierda: arriba a la derecha vive el botón de
  // sonido del reel. En el resto de pantallas va a la derecha, que es donde no
  // hay nada (las cabeceras llevan el volver a la izquierda).
  const side = currentView === 'feed' ? 'app-topbar--left' : 'app-topbar--right';

  return (
    <div className={`app-topbar ${side}`}>
      <WalletButton onOpen={onOpen} loginOnly={!user} />
    </div>
  );
}
