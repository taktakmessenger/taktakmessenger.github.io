import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { CallProvider, useCall } from './contexts/CallContext';
import { VoiceRoomProvider } from './contexts/VoiceRoomContext';
import { GroupCallProvider } from './contexts/GroupCallContext';
import Navigation from './components/Navigation';
import AppTopBar from './components/AppTopBar';
import CasinoTak from './components/casino/CasinoTak';
import Splash from './components/Splash';
import Home from './components/Home';
import Wall from './components/Wall';
import Upload from './components/Upload';
import Wallet from './components/Wallet';
import Profile from './components/Profile';
import AdminPanel from './components/AdminPanel';
import Squads from './components/Squads';
import AccountHealth from './components/AccountHealth';
import Verification from './components/Verification';
import AuthForm from './components/AuthForm';
import InstallApp from './components/InstallApp';
import Messages from './components/Messages';
import CallOverlay from './components/CallOverlay';
import GroupCallOverlay from './components/GroupCallOverlay';
import Settings from './components/Settings';
import NotificationPrompt from './components/NotificationPrompt';
import ConnectionBanner from './components/ConnectionBanner';
import ServerWakeGate from './components/ServerWakeGate';
import VoiceRoomBar from './components/VoiceRoomBar';
import VoiceRoomAudio from './components/VoiceRoomAudio';
import LiveStage from './components/LiveStage';
import GiftIcon from './components/GiftIcon';
import Activity from './components/Activity';
import Explore from './components/Explore';
import BlockedUsers from './components/BlockedUsers';
import ApiKeys from './components/ApiKeys';
import PublicProfile from './components/PublicProfile';
import CoinStore from './components/CoinStore';
import api from './api/client';
import { isRoomView } from './lib/rooms';
import { getToken } from './lib/session';
import { syncPushSubscription } from './services/push.js';
import './styles/App.css';

// Título de cada pestaña emergente de la barra inferior. Se usa para el rótulo
// del panel y para el lector de pantalla.
const SHEET_LABELS = {
  explore: 'Explorar',
  activity: 'Avisos',
  tienda: 'Tienda',
  wall: 'Facetak',
  squads: 'Live',
};
import './styles/premium.css';
import './styles/casino.css';

// Sending a gift straight from the feed, priced by the server catalogue so the
// client never chooses what a gift costs.
function GiftModal({ video, onClose, onSent, onBuyCoins }) {
  const [gifts, setGifts] = useState([]);
  const [selected, setSelected] = useState('');
  const [coins, setCoins] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get('/gifts')
      .then(({ data }) => setGifts(data.gifts))
      .catch((err) => setError(err.message));
    // El saldo se enseña aquí porque es justo el dato que hace falta para
    // elegir un regalo. Sin él, el usuario solo descubre que no le llega
    // cuando el envío falla.
    // El saldo gastable suma monedas compradas y de regalo: un usuario nuevo
    // con bono debe poder regalar sin ver los regalos bloqueados.
    api
      .get('/wallet')
      .then(({ data }) => setCoins(data.spendable ?? data.coins))
      .catch(() => setCoins(null));
  }, []);

  async function send() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/wallet/gift', { recipientId: video.creator._id, giftId: selected, videoId: video._id });
      onSent?.();
      onClose();
    } catch (err) {
      setError(err.message);
      // El saldo pudo cambiar en otro dispositivo: se relee para que la lista
      // refleje lo que de verdad queda.
      api
        .get('/wallet')
        .then(({ data }) => setCoins(data.spendable ?? data.coins))
        .catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  const affordable = coins == null ? null : coins;
  const tooExpensive = (cost) => affordable != null && cost > affordable;

  return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className="modal-content">
        <h3>Enviar regalo a @{video.creator?.username}</h3>

        {coins != null && (
          <p className="gift-balance">
            Tienes <strong>{coins}</strong> monedas
            <button type="button" className="btn-link" onClick={onBuyCoins}>
              Comprar más
            </button>
          </p>
        )}

        {error && <p className="error" role="alert">{error}</p>}

        <div className="gift-grid">
          {gifts.map((g) => (
            <button
              key={g._id}
              type="button"
              className={`gift-option ${selected === g._id ? 'selected' : ''}`}
              onClick={() => setSelected(g._id)}
              disabled={tooExpensive(g.coinCost)}
              title={tooExpensive(g.coinCost) ? 'No te llegan las monedas' : undefined}
            >
              <GiftIcon gift={g} size={34} />
              <strong>{g.name}</strong>
              <small>{g.coinCost} monedas</small>
            </button>
          ))}
        </div>

        <div className="modal-buttons">
          <button type="button" className="btn-primary" onClick={send} disabled={busy || !selected}>
            {busy ? 'Enviando…' : 'Enviar'}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

function Shell() {
  // Con sesión se entra directo al feed, como en TikTok: el vídeo es la primera
  // pantalla. Sin sesión la portada hace de entrada (correo o teléfono, alta,
  // recuperación y modo invitado) y no se retira hasta que el usuario elige;
  // ya dentro, las pestañas que piden cuenta abren el acceso en ese momento,
  // que es donde tiene sentido pedirlo.
  // Los atajos del icono en Android llegan como `/?ir=poker` y similares: se
  // abre esa pantalla de una vez y se limpia la URL para que al recargar no
  // vuelva a saltar.
  const [initialCreator, setInitialCreator] = useState(null);
  const [view, setView] = useState(() => {
    const ir = new URLSearchParams(window.location.search).get('ir');
    if (['feed', 'upload', 'poker', 'messages'].includes(ir)) {
      window.history.replaceState({}, '', window.location.pathname);
      return ir;
    }
    return 'feed';
  });
  // El alta inicia sesión en el acto (el backend devuelve token al crear la
  // cuenta). Sin este pestillo, en cuanto `user` existe el formulario se
  // desmontaría y la pantalla de verificación del correo, que vive dentro del
  // formulario, no llegaría a verse nunca. Se baja al terminar el flujo.
  const [authOpen, setAuthOpen] = useState(false);
  // Vista con la que abre el acceso cuando se entra desde la portada: correo o
  // teléfono, alta, alta con teléfono o recuperación de contraseña.
  const [authInitial, setAuthInitial] = useState('login');
  const [giftTarget, setGiftTarget] = useState(null);
  // Usuario con el que se quiere abrir un chat desde el feed. Se pasa a
  // Mensajes para que abra el hilo directamente en vez de dejar al usuario
  // buscándolo a mano en la bandeja.
  const [chatTarget, setChatTarget] = useState(null);
  // Vídeo que hay que abrir al arrancar, cuando se llega por un enlace
  // compartido (`/?video=<id>`). Se pasa al feed, que lo coloca el primero.
  const [focusVideoId, setFocusVideoId] = useState(null);
  // Perfil público que se está mirando desde Explorar. Se guarda el nombre de
  // usuario, no el objeto: así el perfil se recarga solo si cambia de dueño.
  const [profileUsername, setProfileUsername] = useState(null);
  // Término con el que reabrir Explorar al pulsar una etiqueta.
  const [exploreQuery, setExploreQuery] = useState('');
  const { user, loading } = useAuth();
  const { startCall } = useCall();

  // Pantalla de bienvenida: se ve un mínimo de 5,5 s (con la marca y el eslogan
  // ya en pantalla) y no se retira hasta que la sesión esté resuelta. Primero
  // llega el fundido (`splashFading`) y, cuando termina, se desmonta. Si la
  // comprobación de sesión tarda más de la cuenta, el splash se queda: nunca se
  // ve la app a medias.
  const SPLASH_MIN_MS = 5500;
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashGone, setSplashGone] = useState(false);
  // Facetak vive dentro de Inicio (pestana Publicaciones). Un solo destino:
  // abrir Facetak es abrir Inicio en esa pestana, no una pantalla aparte.
  const [homeTab, setHomeTab] = useState('videos');
  // Pila de salas visitadas. La flecha de vuelta devuelve a la sala de la que
  // se vino, no a una fija: sin esto, entrar a Administración desde el perfil y
  // volver pasaba por Ajustes (una sala que el usuario no había abierto) antes
  // de llegar al perfil.
  const historyRef = useRef([]);
  // Pestaña emergente de la segunda fila de la barra. Se abre encima de la
  // pantalla actual y al cerrarla se vuelve exactamente donde se estaba: el
  // feed no se recarga ni pierde el vídeo.
  const [sheet, setSheet] = useState(null);
  const SHEET_AUTH = ['activity', 'tienda', 'squads'];
  const openSheet = (id) => {
    // Las pestañas que necesitan cuenta piden entrar en vez de abrirse vacías.
    if (SHEET_AUTH.includes(id) && !user) {
      setAuthOpen(true);
      return;
    }
    setSheet(id);
  };
  const closeSheet = () => setSheet(null);

  const goTo = (next) => {
    // Cambiar de sección cierra la pestaña emergente: si no, su icono se queda
    // encendido sobre una pantalla que ya no es la suya.
    setSheet(null);
    if (next === 'wall') {
      setHomeTab('posts');
      if (view !== 'feed') historyRef.current.push(view);
      setView('feed');
      return;
    }
    if (next !== view) historyRef.current.push(view);
    setView(next);
  };
  const goBack = (fallback) => {
    const prev = historyRef.current.pop();
    setView(prev || fallback);
  };
  // Con sesión la portada es solo la pantalla de carga y se retira sola. Sin
  // sesión es la entrada de la app, así que se queda hasta que el usuario
  // elija: entrar, crear cuenta o explorar como invitado.
  useEffect(() => {
    if (loading || !user) return undefined;
    const t = setTimeout(() => setSplashMinDone(true), SPLASH_MIN_MS);
    return () => clearTimeout(t);
  }, [loading, user]);

  // Lo que se toca en la portada: 'enter' con sesión, y sin ella las vías de
  // entrada. El invitado entra al feed; el resto abre el formulario ya en su
  // pantalla, sin pasar por la de bienvenida.
  const enterFromPortada = (kind) => {
    if (kind === 'enter') {
      setSplashMinDone(true);
      return;
    }
    setSplashGone(true);
    if (kind === 'guest') {
      setView('feed');
      return;
    }
    setAuthInitial(kind);
    setView('acceso');
  };
  const splashVisible = !splashGone;
  const splashFading = splashMinDone && !loading;
  useEffect(() => {
    if (!splashFading) return undefined;
    const t = setTimeout(() => setSplashGone(true), 700);
    return () => clearTimeout(t);
  }, [splashFading]);

  // Anything other than the feed needs a session.
  const needsAuth = ['upload', 'wallet', 'profile', 'admin', 'squads', 'health', 'messages', 'verification', 'settings', 'activity', 'tienda', 'poker', 'apikeys'].includes(view);
  // En una sala la barra inferior se aparta hacia abajo para no tapar
  // contenido, y vuelve al salir. Las pestañas emergentes no cuentan: se abren
  // sobre el panel principal, que sigue debajo.
  const roomOpen = isRoomView(view);
  // Pedir una vista protegida sin sesión abre el formulario y lo deja abierto
  // hasta que el flujo termina. Sin levantarlo aquí, el alta que acaba de crear
  // la sesión cerraría el formulario en el acto y se perdería la pantalla de
  // verificación del correo.
  useEffect(() => {
    if (needsAuth && !user) setAuthOpen(true);
  }, [needsAuth, user]);

  // Abrir una pantalla directamente cuando se llega desde fuera: el push de un
  // aviso (`/?view=activity`). Se lee una sola vez, al arrancar: a partir de ahí
  // manda el estado, no la URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get('view');
    if (target === 'activity') setView('activity');
    if (target === 'wall') {
      setHomeTab('posts');
      setView('feed');
    }
    if (target === 'squads') setView('squads');
    // Enlace compartido de un creator (`/?creator=<slug>`): abre la lista de
    // creators y deja ese abierto, que es lo que promete el botón de compartir
    // del directo. Si la persona no tiene sesión, el acceso se pide antes y el
    // slug se conserva para cuando entre.
    const creator = params.get('creator');
    if (creator) {
      setInitialCreator(creator);
      setView('squads');
    }
    // Aviso de torneo: abre la pestaña del juego, que es donde se juega.
    if (target === 'poker') setView('poker');
    // Vuelta desde la app de MetaMask (móvil): el enlace directo apunta a la
    // tienda para que el usuario, ya con cartera inyectada, caiga donde estaba.
    if (target === 'tienda') setView('tienda');
    // Vuelta de la verificación de edad: Didit redirige aquí al terminar. La
    // pantalla de verificación refresca el estado al montarse, así que basta
    // con abrirla.
    if (target === 'verification') setView('verification');
    // Enlace compartido de un vídeo (`/?video=<id>`). Se guarda el id y se deja
    // el feed como vista: el feed lo abre él mismo al cargar. No se cambia la
    // URL después, para no ensuciar el historial del navegador.
    const videoId = params.get('video');
    if (videoId) {
      setFocusVideoId(videoId);
      setView('feed');
    }
  }, []);

  // Al haber sesión, se reenvía al servidor la suscripción push que este
  // navegador ya tuviera. El servidor guarda qué dispositivo pertenece a qué
  // cuenta, así que tras un cambio de usuario hay que reasociarla; si no, las
  // llamadas sonarían en el teléfono de quien entró antes.
  useEffect(() => {
    if (user) syncPushSubscription();
  }, [user]);

  // Iniciar una llamada desde el chat o desde el feed. Se cierra el aviso de
  // error anterior para que un fallo viejo no se confunda con el estado de la
  // llamada nueva.
  const callPeer = useCallback(
    (person, kind, origin = 'app') => {
      if (person?.id || person?._id) {
        startCall({ ...person, id: person.id || person._id }, kind, origin);
      }
    },
    [startCall]
  );

  // Llamar desde WhaTaka. El origen no es decorativo: la traducción en vivo solo
  // se ofrece en las llamadas que salen del chat, así que la pantalla de llamada
  // necesita saber de dónde vino.
  const callPeerFromChat = useCallback(
    (person, kind) => callPeer(person, kind, 'whataka'),
    [callPeer]
  );

  // Abrir el chat con un creador concreto desde el reel.
  const messageCreator = useCallback(
    (creator) => {
      setChatTarget(creator);
      setView('messages');
    },
    []
  );

  // Opening the gift modal from the feed requires a session; an anonymous
  // visitor is sent to the sign-in form instead of seeing nothing happen.
  const openGift = useCallback(
    (video) => {
      if (!user) {
        setView('wallet');
        return;
      }
      if (video?.creator) setGiftTarget(video);
    },
    [user]
  );

  function renderView() {
    // Pedir una vista protegida sin sesión abre el formulario de acceso ya
    // desplegado: la portada de bienvenida es para la entrada a la app, no para
    // volver a verla cada vez que se pulsa una pestaña que pide cuenta.
    //
    // `authOpen` mantiene el formulario en pantalla mientras el flujo de alta
    // sigue (verificación del correo), aunque la sesión ya exista.
    if ((needsAuth && !user) || authOpen) {
      return (
        <AuthForm
          initialView="login"
          onDone={() => {
            setAuthOpen(false);
            setView('feed');
          }}
          // Sin salida a invitado, quien llegó aquí pulsando una pestaña
          // protegida no tendría forma de volver al feed sin crear cuenta.
          onGuest={() => {
            setAuthOpen(false);
            setView('feed');
          }}
        />
      );
    }

    if (view === 'acceso') {
      return (
        <AuthForm
          initialView={authInitial}
          onBack={() => {
            setView('feed');
            setSplashGone(false);
          }}
          onDone={() => setView('feed')}
          onGuest={() => setView('feed')}
        />
      );
    }

    switch (view) {
      case 'upload':
        return <Upload
          onUploaded={() => {
            historyRef.current = [];
            setView('feed');
          }}
          onBack={() => goBack('feed')}
        />;
      case 'wallet':
        return <Wallet onBack={() => goBack('settings')} onNavigate={goTo} />;
      case 'tienda':
        return (
          <CoinStore
            onBack={() => goBack('wallet')}
            onPurchased={() => setView('wallet')}
          />
        );
      case 'profile':
        return <Profile onNavigate={goTo} onBack={() => goBack('feed')} />;
      case 'settings':
        return <Settings onBack={() => goBack('profile')} onNavigate={goTo} />;
      case 'squads':
        return <Squads onBack={() => goBack('feed')} initialSlug={initialCreator} />;
      case 'poker':
        // Casinotak: POKERTAK sigue siendo la mesa principal y, a su lado, se
        // sientan los juegos de tablero. La vista interna sigue llamándose
        // 'poker' para no romper atajos ni enlaces.
        return <CasinoTak onBack={() => goBack('feed')} />;
      case 'health':
        return <AccountHealth onBack={() => goBack('settings')} />;
      case 'blocked':
        return <BlockedUsers onBack={() => goBack('settings')} />;
      case 'apikeys':
        return <ApiKeys onBack={() => goBack('settings')} />;
      case 'explore':
        return (
          <Explore
            initialQuery={exploreQuery}
            onBack={() => goBack('feed')}
            onOpenProfile={(person) => {
              setProfileUsername(person?.username || null);
              setView('public-profile');
            }}
            onOpenVideo={(video) => {
              setFocusVideoId(video.id || video._id);
              setView('feed');
            }}
            onOpenTag={(tag) => {
              // Buscar una etiqueta es buscar por ella: se reabre Explorar con
              // el término puesto en lugar de mantener un feed por etiqueta, que
              // sería una pantalla más para el mismo resultado.
              setExploreQuery(tag);
              setView('explore');
            }}
          />
        );
      case 'public-profile':
        return (
          <PublicProfile
            username={profileUsername}
            onBack={() => goBack('explore')}
            onMessage={messageCreator}
            onCall={callPeer}
          />
        );
      case 'verification':
        return <Verification onBack={() => goBack('settings')} />;
      case 'messages':
        return (
          <Messages
            onCall={callPeerFromChat}
            initialUser={chatTarget}
            onConsumeInitialUser={() => setChatTarget(null)}
            onBack={() => goBack('feed')}
          />
        );
      case 'activity':
        return (
          <Activity
            onBack={() => goBack('feed')}
            onOpenVideo={() => setView('feed')}
            onOpenProfile={() => setView('profile')}
            onOpenWall={() => goTo('wall')}
            onOpenPoker={() => setView('poker')}
          />
        );
      case 'admin':
        return user?.role === 'admin' ? (
          <AdminPanel onBack={() => goBack('settings')} />
        ) : (
          <div className="centered">No tienes acceso al panel de administración.</div>
        );
      default:
        return (
          <Home
            tab={homeTab}
            onTabChange={setHomeTab}
            onGiftRequest={openGift}
            onCall={callPeer}
            onMessage={messageCreator}
            onOpenProfile={() => setView('profile')}
            onSearch={() => {
              setExploreQuery('');
              setView('explore');
            }}
            focusVideoId={focusVideoId}
          />
        );
    }
  }

  // Las pestañas emergentes reutilizan las pantallas que ya existen. La flecha
  // de vuelta de esas pantallas cierra el panel (onBack) y lo que abre otra
  // sección lo cierra antes de navegar, para no dejar dos capas abiertas.
  function renderSheet() {
    switch (sheet) {
      case 'explore':
        return (
          <Explore
            initialQuery={exploreQuery}
            onBack={closeSheet}
            onOpenProfile={(person) => {
              setSheet(null);
              setProfileUsername(person?.username || null);
              setView('public-profile');
            }}
            onOpenVideo={(video) => {
              setSheet(null);
              setFocusVideoId(video.id || video._id);
              setView('feed');
            }}
            onOpenTag={(tag) => setExploreQuery(tag)}
          />
        );
      case 'activity':
        return (
          <Activity
            onBack={closeSheet}
            onOpenVideo={() => {
              setSheet(null);
              setView('feed');
            }}
            onOpenProfile={() => {
              setSheet(null);
              setView('profile');
            }}
            onOpenWall={() => {
              setSheet(null);
              setHomeTab('posts');
              setView('feed');
            }}
            onOpenPoker={() => {
              setSheet(null);
              setView('poker');
            }}
          />
        );
      case 'tienda':
        return (
          <CoinStore
            onBack={closeSheet}
            onPurchased={() => {
              setSheet(null);
              setView('wallet');
            }}
          />
        );
      case 'wall':
        return (
          <Wall
            onBack={closeSheet}
            onOpenProfile={(person) => {
              setSheet(null);
              setProfileUsername(person?.username || null);
              setView('public-profile');
            }}
            onMessage={messageCreator}
          />
        );
      case 'squads':
        return <Squads onBack={closeSheet} initialSlug={initialCreator} />;
      default:
        return null;
    }
  }

  return (
    <ServerWakeGate>
    <div className={`app ${view === 'feed' ? 'app-feed' : ''} ${roomOpen ? 'app-room' : ''}`}>
      <main className="main-content">{renderView()}</main>

      {/* La portada va por encima de todo hasta que termina su tiempo mínimo y
          la sesión está lista; el botón de entrada la adelanta sin esperar. El
          dibujo que se ve al instante es el de index.html, que se retira aquí al
          montar, así que nunca se solapan dos. */}
      {splashVisible && (
        <Splash fading={splashFading} hasSession={!!user} onEnter={enterFromPortada} />
      )}

      {/* La barra superior vive fuera de las vistas: lleva la billetera, que es
          una acción y no una sección. Solo se pinta en la pantalla principal (y
          en las que ella misma abre), no en cada pestaña: al montarse fija en
          la esquina, tapaba los botones propios de otras pantallas (por ejemplo
          el "＋" de TakTak Móvil) y bloqueaba la operación. En la portada
          tampoco se dibuja porque aún no hay sesión. */}
      {TOPBAR_VIEWS.has(view) && (
        <AppTopBar
          currentView={view === 'feed' && homeTab === 'posts' ? 'wall' : view}
          onOpen={goTo}
        />
      )}

      {/* La pestaña emergente de la segunda fila. Va por encima del contenido y
          por debajo de la barra, para poder cambiar de sección sin cerrarla. */}
      {sheet && (
        <section
          className="app-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={SHEET_LABELS[sheet] || 'Panel'}
        >
          <div className="app-sheet-head">
            <span className="app-sheet-grip" aria-hidden="true" />
            <button
              type="button"
              className="app-sheet-close"
              onClick={closeSheet}
              aria-label="Cerrar"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="app-sheet-body">{renderSheet()}</div>
        </section>
      )}

      {/* La barra inferior no se muestra en la portada: no hay a dónde ir
          todavía y las pestañas ofrecerían pantallas que piden sesión. */}
      {view !== 'acceso' && <InstallApp />}
      {view !== 'acceso' && (
        <Navigation
          sheet={sheet}
          onOpenSheet={openSheet}
          hidden={roomOpen}
          currentView={view}
          setCurrentView={(next) => {
            if (next === 'feed') setHomeTab('videos');
            goTo(next);
          }}
        />
      )}

      {giftTarget && user && (
        <GiftModal
          video={giftTarget}
          onClose={() => setGiftTarget(null)}
          onSent={() => setView('wallet')}
          onBuyCoins={() => {
            setGiftTarget(null);
            setView('tienda');
          }}
        />
      )}

      {/* La pantalla de llamada vive fuera de las vistas: una llamada entrante
          debe verse sin cambiar de pestaña. */}
      <CallOverlay />

      {/* La llamada grupal, por el mismo motivo: suena aunque estés en otra
          pestaña. */}
      <GroupCallOverlay />

      {/* La barra de la sala de voz también vive fuera de las vistas: si se
          desmontara al cambiar de pestaña, el audio remoto se cortaría. Es lo
          que permite seguir en el feed mientras hablas con tu creator. */}
      {user && <VoiceRoomBar />}

      {/* El sonido del directo, en su propio componente siempre montado. No
          puede colgar ni de la barra (que se oculta al abrir la rejilla) ni de
          la rejilla (que se cierra al minimizar): en los dos casos el elemento
          se desmontaría y la voz se cortaría. */}
      {user && <VoiceRoomAudio />}

      {/* El directo a pantalla completa (rejilla tipo TikTok) también vive fuera
          de las vistas, para que la sala no se desmonte al navegar. Cuando se
          minimiza, la barra de arriba sigue mostrando el estado. */}
      {user && <LiveStage />}

      {/* Aviso de conexión: si la señal en vivo se cae, se dice en pantalla en
          vez de dejar la app muda. El socket se recupera solo, así que el aviso
          desaparece en cuanto vuelve. */}
      {user && <ConnectionBanner />}

      {/* Aviso para activar las notificaciones. Es lo que hace que una llamada
          suene con la app cerrada; sin suscripción, el servidor no tiene a quién
          despertar y la llamada acaba en "no está disponible".
          En WhaTaka no se dibuja: es una tarjeta anclada abajo y ahí choca con
          el compositor del chat y con el teclado del marcador. Ya se ofrece al
          entrar, sobre el feed, así que quien lo quiera activar lo ve igual. */}
      {/* En el póker y en WhaTaka no se dibuja: la tarjeta flota abajo y tapaba
          los botones de la mesa y el compositor del chat. */}
      {user && view !== 'messages' && view !== 'poker' && (
        <NotificationPrompt user={user} onOpenSettings={() => setView('settings')} />
      )}
    </div>
    </ServerWakeGate>
  );
}

// Pantallas donde se pinta la barra superior (la billetera). Se limita a la
// portada y a las pantallas que se abren desde ella, para que no se cuele fija
// encima de otras pestañas y bloquee sus botones.
const TOPBAR_VIEWS = new Set(['feed', 'explore', 'activity']);

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <CallProvider>
          <VoiceRoomProvider>
            <GroupCallProvider>
              <Shell />
            </GroupCallProvider>
          </VoiceRoomProvider>
        </CallProvider>
      </SocketProvider>
    </AuthProvider>
  );
}
