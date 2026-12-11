import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSocket } from '../contexts/SocketContext';
import { useAuth } from '../contexts/AuthContext';
import { useVoiceRoom } from '../contexts/VoiceRoomContext';
import {
  fitSeats,
  seatLayout,
  formatCoins,
  legalActions,
  raisePresets,
  ownSeat,
  actionLabel,
} from '../lib/pokerUi';
import { IconMic, IconCamera, IconCoin } from './icons';
import PokerTakLogo from './PokerTakLogo';
import AsistakLogo from './AsistakLogo';
import LiveChat from './LiveChat';
import TournamentPanel from './TournamentPanel';

// Carta de la baraja: "As" -> A♠. Se pintan rojas las de corazones y diamantes.
const SUIT_ICON = { s: '♠', h: '♥', d: '♦', c: '♣' };
function PlayingCard({ label, hidden }) {
  if (hidden || !label) {
    return <span className="ptak-card back" aria-hidden="true" />;
  }
  const rank = label.slice(0, -1);
  const suit = label.slice(-1);
  const red = suit === 'h' || suit === 'd';
  return (
    <span className={`ptak-card${red ? ' red' : ''}`}>
      <span className="ptak-card-rank">{rank}</span>
      <span className="ptak-card-suit">{SUIT_ICON[suit]}</span>
    </span>
  );
}

// Tira de cámaras de la mesa. Es la "PokerFace" de la maqueta nueva: una fila
// con la cara de cada persona que está en la sala, para verlas y oírlas sin
// dejar de mirar las cartas. Se desplaza en horizontal porque en un móvil de
// 390 px no caben nueve caras a la vez.
function PokerFaces({ tiles }) {
  return (
    <div className="ptak-faces" aria-label="Cámaras de la mesa">
      {tiles.map((t) => (
        <div
          key={t.id}
          className={`ptak-tile${t.isSelf ? ' self' : ''}${t.cameraOff || !t.stream ? ' off' : ''}`}
        >
          {t.stream && !t.cameraOff ? (
            <video
              className="ptak-tile-video"
              autoPlay
              playsInline
              // El sonido de los demás lo pone `VoiceRoomAudio`, montado en App.
              // Si este vídeo también lo reprodujera, la voz se oiría dos veces.
              muted
              style={t.isSelf ? { transform: 'scaleX(-1)' } : undefined}
              ref={(el) => {
                if (el && el.srcObject !== t.stream) el.srcObject = t.stream || null;
              }}
            />
          ) : (
            <span className="ptak-tile-initial" aria-hidden="true">
              {(t.name?.[0] || '?').toUpperCase()}
            </span>
          )}
          <span className="ptak-tile-name">{t.isSelf ? 'Tú' : `@${t.name}`}</span>
          <span
            className={`ptak-tile-mic${t.muted ? ' off' : ''}`}
            aria-label={t.muted ? 'Micrófono apagado' : 'Micrófono encendido'}
          >
            <IconMic muted={t.muted} size={11} />
          </span>
        </div>
      ))}
    </div>
  );
}

// Un asiento de la mesa. Enseña la cara del jugador (póker face), su nombre, la
// pila y las cartas; se resalta cuando es el turno y cuando acaba de ganar.
//
// La cara va en un óvalo con el vídeo de la sala de voz del directo: los
// jugadores se ven y se hablan mientras juegan, sin abrir otra conexión. Si la
// cámara está apagada o el vídeo aún no llegó, el óvalo enseña el avatar para
// que el asiento nunca quede en negro.
//
// Escala de los asientos libres: fija y pequeña, para que las nueve plazas
// quepan siempre aunque haya pocos jugadores (los ocupados se ven más grandes).
const EMPTY_SEAT_SCALE = 0.62;

// Un hueco está ocupado si trae jugador. El servidor manda los libres como
// `{ empty: true }`, así que no basta con que el hueco exista.
function occupiedSeat(slot) {
  return Boolean(slot && !slot.empty);
}

// Los asientos vacíos no se esconden: se pintan con el mismo óvalo (en hueco)
// para que la mesa enseñe siempre las nueve plazas, como una mesa de póker real.
function Seat({ player, position, isTurn, isSelf, isWinner, face, isButton, seatNumber, scale = 1 }) {
  const empty = !player || player.empty;
  // `--seat-scale` agranda o encoge el recuadro entero (cara, cartas y datos)
  // según cuántos se sientan en la mesa.
  const style = { left: `${position.x}%`, top: `${position.y}%`, '--seat-scale': scale };

  if (empty) {
    return (
      <div
        className="ptak-seat empty"
        style={style}
        data-seat={seatNumber}
        aria-label={`Asiento ${seatNumber + 1} libre`}
      >
        <div className="ptak-face empty" aria-hidden="true">
          <span className="ptak-face-plus">+</span>
        </div>
        <div className="ptak-seat-info">
          <span className="ptak-seat-free">Libre</span>
        </div>
      </div>
    );
  }

  const hole = player.holeCards || [];
  const initial = (player.username?.[0] || '?').toUpperCase();
  const showVideo = face?.stream && !face?.cameraOff;
  return (
    <div
      className={[
        'ptak-seat',
        isSelf ? 'self' : '',
        isTurn ? 'turn' : '',
        player.folded ? 'folded' : '',
        player.allIn ? 'allin' : '',
        isWinner ? 'winner' : '',
      ].filter(Boolean).join(' ')}
      style={style}
      data-seat={player.seat}
    >
      {/* Póker face: la cara del jugador en un círculo ovalado. */}
      <div className={`ptak-face${showVideo ? '' : ' off'}`} aria-hidden="true">
        {showVideo ? (
          <video
            className="ptak-face-video"
            autoPlay
            playsInline
            // Siempre en silencio: la voz de cada jugador la reproduce
            // `VoiceRoomAudio`. Reproducirla también aquí la duplicaba.
            muted
            style={isSelf ? { transform: 'scaleX(-1)' } : undefined}
            ref={(el) => {
              if (el && el.srcObject !== face.stream) el.srcObject = face.stream || null;
            }}
          />
        ) : (
          <span className="ptak-face-initial">{initial}</span>
        )}
        {face?.muted && <span className="ptak-face-muted" aria-label="Micrófono apagado">🔇</span>}
      </div>
      <div className="ptak-seat-cards">
        {hole.length > 0
          ? hole.map((c, i) => <PlayingCard key={i} label={c} hidden={!c} />)
          : <span className="ptak-card empty" aria-hidden="true" />}
      </div>
      <div className="ptak-seat-info">
        <strong>{isSelf ? 'Tú' : `@${player.username}`}</strong>
        <span className="ptak-seat-stack"><IconCoin size={12} /> {formatCoins(player.stack)}</span>
        {player.bet > 0 && <span className="ptak-seat-bet">Apostado {formatCoins(player.bet)}</span>}
        {player.handLabel && <span className="ptak-seat-hand">{player.handLabel}</span>}
      </div>
      {isWinner && <span className="ptak-seat-crown" aria-label="Ganador">👑</span>}
      {isButton && <span className="ptak-seat-dealer" aria-label="Botón del repartidor">D</span>}
    </div>
  );
}

/**
 * Mesa de POKERTAK, la sala de póker privada que se abre desde el directo.
 *
 * El estado entero viene del servidor por `poker:state`; aquí no se calcula nada
 * de juego, solo se pinta y se mandan acciones. El centro de la mesa lleva el
 * nombre POKERTAK, el eslogan y el logo del queso con la semilla de mango.
 */
export default function PokerTable({ slug, onClose, practice = false }) {
  const { emit, socket, connected } = useSocket();
  const { user } = useAuth();
  // La sala de voz del directo ya está abierta: los jugadores ven y oyen por
  // ella. La mesa reutiliza esos mismos streams para las caras, sin abrir otra
  // conexión de vídeo ni pedir permisos de nuevo.
  const {
    room: voiceRoomInfo,
    peers,
    localStreamRef,
    remoteVideoStreamsRef,
    camOff,
    muted,
    streamTick,
    active: voiceActive,
    join: joinVoice,
    stageOpen,
    setBarHidden,
    suppressStage,
    toggleMute,
    toggleCamera,
    enableCamera,
    error: voiceError,
    connecting: voiceConnecting,
  } = useVoiceRoom();
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [raiseTo, setRaiseTo] = useState(0);
  const [closed, setClosed] = useState(false);
  // Comentarios de la mesa: el mismo hilo del directo, así Asistak vigila
  // también lo que se dice jugando y el aviso sale en la parte de comentarios.
  const [chatOpen, setChatOpen] = useState(false);
  // Menú de tres puntos de la cabecera: en un móvil no caben los botones
  // sueltos, así que el chat y el cerrar viven aquí dentro.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const menuPanelRef = useRef(null);

  // El menú de tres puntos se cierra al tocar fuera, con Escape o al cambiar el
  // tamaño. El panel vive fuera de la cabecera porque esta recorta lo que
  // sobresale (`overflow: hidden`) y el desplegable quedaba tapado por la mesa.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = () => setMenuOpen(false);
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const onDown = (e) => {
      if (menuBtnRef.current?.contains(e.target)) return;
      if (menuPanelRef.current?.contains(e.target)) return;
      close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', close);
    };
  }, [menuOpen]);

  // Al abrir la mesa se pide el estado. Al cerrar, se avisa al servidor para que
  // devuelva las fichas al monedero. En la mesa de prácticas se entra por el
  // socket `practice:join` (fichas de juguete, sin monedero ni cámara).
  useEffect(() => {
    if (!socket) return undefined;
    const onState = (s) => { setState(s); setError(''); };
    const onError = ({ error: msg } = {}) => setError(msg || 'Error');
    const onClosed = () => setClosed(true);
    socket.on('poker:state', onState);
    socket.on('poker:error', onError);
    socket.on('poker:closed', onClosed);
    if (practice) emit('practice:join', {});
    else emit('poker:open', { slug });
    return () => {
      socket.off('poker:state', onState);
      socket.off('poker:error', onError);
      socket.off('poker:closed', onClosed);
      // Al desmontar (cerrar la ventana) se sale de la mesa para que las fichas
      // vuelvan al monedero y no queden dentro de una mesa en memoria.
      if (practice) emit('practice:leave', {});
      else emit('poker:leave', {});
    };
  }, [socket, slug, emit, practice]);

  // La mesa pinta la cara de cada jugador con el vídeo de la sala de voz: la
  // tuya sale del stream local y la de los demás del mapa de vídeo de la sala.
  // Si se entra por la pestaña POKERTAK o por el vestíbulo todavía no hay sala
  // abierta (solo la hay si venías del directo), así que la mesa la abre ella
  // misma, sin la rejilla del directo encima. Sin esto, las caras salían vacías.
  useEffect(() => {
    // La mesa de prácticas no abre sala de voz: se juega contra bots, sin
    // cámara ni micrófono. Así no se pide ningún permiso para aprender.
    if (practice) return;
    // Ya estamos en la sala de esta mesa (veníamos del directo): no se toca.
    if (voiceActive && voiceRoomInfo?.slug === slug) return;
    // Al entrar por la pestaña o el vestíbulo el socket puede no estar
    // conectado todavía; `join` abortaría en silencio y la mesa se quedaría sin
    // sala (caras vacías). Se espera a la conexión y se vuelve a intentar.
    if (!connected) return;
    joinVoice({ slug, name: slug, openStage: false });
  }, [connected, voiceActive, voiceRoomInfo?.slug, slug, joinVoice, practice]);

  // La mesa es una sala de caras: al sentarse se enciende la cámara aunque se
  // venga de un directo donde estaba apagada. Se intenta una sola vez por
  // apertura, para no volver a encenderla si el jugador la apaga a propósito.
  const camTriedRef = useRef(false);
  useEffect(() => {
    if (practice || camTriedRef.current) return;
    if (!voiceActive || voiceRoomInfo?.slug !== slug) return;
    camTriedRef.current = true;
    if (camOff) enableCamera();
  }, [practice, voiceActive, voiceRoomInfo?.slug, slug, camOff, enableCamera]);

  // La pantalla del directo (rejilla tipo TikTok) se cierra mientras la mesa
  // ocupa el móvil, y la barra flotante se esconde con ella. Solo hace falta
  // cuando la mesa se abre por su cuenta (pestaña o vestíbulo): si se viene del
  // directo, la mesa vive DENTRO de esa pantalla y apagarla la desmontaría.
  const cameFromStageRef = useRef(stageOpen);
  useEffect(() => {
    if (cameFromStageRef.current) return undefined;
    suppressStage(true);
    setBarHidden(true);
    return () => {
      suppressStage(false);
      setBarHidden(false);
    };
  }, [suppressStage, setBarHidden]);

  const mySeat = ownSeat(state, user?.id);
  const actions = useMemo(() => legalActions(state, mySeat), [state, mySeat]);
  const seatedWithChips = (state?.seats || [])
    .filter((s) => s && !s.empty && s.stack > 0).length;
  // Solo el anfitrión (el dueño del directo) puede pedir el reparto a mano, y
  // solo entre manos: cuando la mesa está esperando o se acaba de resolver la
  // anterior. La mesa se reparte sola pasado un momento, así que este botón es
  // el atajo para barajar ya, no un requisito para jugar.
  const canDeal =
    mySeat !== -1 &&
    String(state?.hostId) === String(user?.id) &&
    (state?.phase === 'waiting' || state?.phase === 'showdown') &&
    seatedWithChips >= 2;

  // El importe de subida arranca en el mínimo legal y se recoloca cuando cambia
  // el turno, para no dejar un valor de la mano anterior.
  useEffect(() => {
    if (actions.yourTurn) setRaiseTo(actions.minRaiseTo);
  }, [actions.yourTurn, actions.minRaiseTo]);

  // Los asientos libres también llegan como objeto (`{ empty: true }`), así que
  // hay que mirar la marca, no solo que el hueco exista.
  const occupiedSeats = useMemo(
    () => (state?.seats || [])
      .map((slot, seat) => (occupiedSeat(slot) ? seat : -1))
      .filter((seat) => seat >= 0),
    [state?.seats],
  );
  // Sillas: el anillo del aforo completo. Los huecos libres se pintan aquí, en
  // pequeño, para que la mesa enseñe siempre todas sus plazas.
  const slots = useMemo(
    () => seatLayout(state?.maxSeats || 9),
    [state?.maxSeats],
  );
  // Jugadores: se reparten por todo el óvalo según cuántos son de verdad. Así con
  // pocos sentados cada uno tiene su sitio y la cara y las cartas se ven grandes.
  const ring = useMemo(
    () => seatLayout(occupiedSeats.length || 1),
    [occupiedSeats.length],
  );
  // Tamaño de los asientos y huecos que se enseñan: se mide la mesa y el recuadro
  // de verdad y se calcula el mayor tamaño que cabe sin pisarse. Se rehace al
  // cambiar de tamaño la pantalla y al entrar o salir jugadores.
  const feltRef = useRef(null);
  const [layoutFit, setLayoutFit] = useState({ scale: 1, emptySeats: [] });
  useLayoutEffect(() => {
    const measure = () => {
      const felt = feltRef.current;
      // Un asiento ocupado manda el ancho base (el libre es más estrecho, solo
      // lleva el "+"), así que se mide el primero que tenga jugador.
      const seat = felt?.querySelector('.ptak-seat:not(.empty)') || felt?.querySelector('.ptak-seat');
      if (!felt || !seat) return;
      // `offsetWidth` no lleva la escala aplicada: es justo la medida base.
      const rect = felt.getBoundingClientRect();
      // 8 px de más por lado: el recuadro real lleva sombra y borde, que no
      // entran en `offsetWidth`, y sin ese margen los vecinos se rozaban.
      setLayoutFit(fitSeats(
        occupiedSeats,
        { w: seat.offsetWidth + 8, h: seat.offsetHeight + 8 },
        { w: rect.width, h: rect.height },
        EMPTY_SEAT_SCALE,
      ));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [occupiedSeats, slots]);
  const seatSize = layoutFit.scale;
  const visibleEmpties = useMemo(() => new Set(layoutFit.emptySeats), [layoutFit.emptySeats]);
  const winnerIds = new Set((state?.winners || []).map((w) => String(w.userId)));

  const selfId = String(user?.id ?? user?._id ?? '');

  // La cara de cada jugador, por id de usuario. El propio sale del stream local;
  // el de los demás, del mapa de vídeo de la sala de voz. `streamTick` entra en
  // las dependencias porque los streams viven en refs y no disparan render solos.
  const faceFor = useMemo(() => {
    const map = new Map();
    map.set(selfId, {
      stream: localStreamRef.current,
      cameraOff: camOff,
      muted: false,
    });
    for (const p of peers) {
      const id = String(p.id);
      map.set(id, {
        stream: remoteVideoStreamsRef.current.get(id) || null,
        cameraOff: p.cameraOff,
        muted: p.muted,
      });
    }
    return map;
  }, [selfId, peers, camOff, streamTick, localStreamRef, remoteVideoStreamsRef]);

  // Orden de las caras en la tira: primero tú, después los sentados en el orden
  // de la mesa y al final quien esté en la sala sin asiento (mirando).
  const tiles = useMemo(() => {
    const seatOrder = new Map();
    (state?.seats || []).forEach((s, i) => {
      if (s && !s.empty) seatOrder.set(String(s.userId), i);
    });
    const list = [{
      id: selfId,
      name: user?.username || 'Tú',
      stream: localStreamRef.current,
      cameraOff: camOff,
      muted,
      isSelf: true,
    }];
    const others = peers
      .filter((p) => String(p.id) !== selfId)
      .sort((a, b) => (seatOrder.get(String(a.id)) ?? 99) - (seatOrder.get(String(b.id)) ?? 99));
    for (const p of others) {
      const id = String(p.id);
      list.push({
        id,
        name: p.username,
        stream: remoteVideoStreamsRef.current.get(id) || null,
        cameraOff: p.cameraOff,
        muted: p.muted,
        isSelf: false,
      });
    }
    return list;
  }, [selfId, user?.username, camOff, muted, peers, state?.seats, streamTick, localStreamRef, remoteVideoStreamsRef]);

  function send(action, amount) {
    setBusy(true);
    setError('');
    emit(practice ? 'practice:act' : 'poker:act', { action, amount });
    // El estado que llegue desbloquea; no se espera respuesta del emit.
    setTimeout(() => setBusy(false), 400);
  }

  if (closed) {
    return (
      <div className="ptak-overlay" role="dialog" aria-modal="true" aria-label="Mesa de POKERTAK cerrada">
        <div className="ptak-closed">
          <PokerTakLogo size={64} />
          <p>La mesa se ha cerrado. Las fichas han vuelto a tu monedero.</p>
          <button type="button" className="ptak-btn primary" onClick={onClose}>Volver al directo</button>
        </div>
      </div>
    );
  }

  return (
    <div className="ptak-overlay" role="dialog" aria-modal="true" aria-label="Mesa de POKERTAK">
      <header className="ptak-head">
        <div className="ptak-head-title">
          <strong className="ptak-name">POKERTAK</strong>
        </div>
        {/* Estado en una fila que no desborda: fase, bote y un menú. En pantalla
            de móvil el nombre del eslogan y los botones sueltos no caben, así que
            el chat y el cerrar viven dentro del menú de tres puntos. */}
        <div className="ptak-head-status">
          {/* Micro y cámara a mano: la mesa es una sala de caras y hay que poder
              encenderlas (o callarse) sin salir de la partida. El bote y la fase
              viven en el centro del tapete y en el pie, así que la cabecera se
              queda para lo que no está en ningún otro sitio. */}
          {!practice && (
            <>
              <button
                type="button"
                className={`ptak-head-btn${muted ? ' off' : ''}`}
                onClick={toggleMute}
                aria-pressed={!muted}
                aria-label={muted ? 'Activar micrófono' : 'Silenciar micrófono'}
                title={muted ? 'Activar micrófono' : 'Silenciar micrófono'}
              >
                <IconMic muted={muted} size={20} />
              </button>
              <button
                type="button"
                className={`ptak-head-btn${camOff ? ' off' : ''}`}
                onClick={() => (camOff ? enableCamera() : toggleCamera())}
                aria-pressed={!camOff}
                aria-label={camOff ? 'Encender cámara' : 'Apagar cámara'}
                title={camOff ? 'Encender cámara' : 'Apagar cámara'}
              >
                <IconCamera off={camOff} size={20} />
              </button>
            </>
          )}
          <div className="ptak-menu-wrap" ref={menuBtnRef}>
            <button
              type="button"
              className="ptak-btn ghost ptak-menu-btn"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Más opciones de la mesa"
            >
              ⋯
            </button>
          </div>
        </div>
      </header>

      {/* Las caras, encima del tapete: la mesa es una sala de voz y hay que
          verse sin dejar de mirar las cartas. En la mesa de prácticas no hay
          sala, así que no se pinta. */}
      {!practice && (voiceActive || voiceConnecting) && <PokerFaces tiles={tiles} />}

      {/* El menú se dibuja en un portal colgado de <body>, fuera de la mesa y de
          la cabecera. Así ningún contenedor con `overflow: hidden` puede
          recortarlo (era lo que lo dejaba por detrás del tapete) ni ninguna capa
          con `transform` puede romper su `position: fixed`. */}
      {menuOpen && createPortal(
        <div className="ptak-menu" role="menu" ref={menuPanelRef}>
          {voiceRoomInfo && (
            <button
              type="button"
              role="menuitem"
              className={`ptak-menu-item${chatOpen ? ' on' : ''}`}
              onClick={() => { setChatOpen((open) => !open); setMenuOpen(false); }}
            >
              💬 {chatOpen ? 'Ocultar comentarios' : 'Ver comentarios'}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="ptak-menu-item"
            onClick={() => { setMenuOpen(false); onClose(); }}
          >
            ✕ Cerrar la mesa
          </button>
        </div>,
        document.body,
      )}

      {error && <p className="ptak-error" role="alert">{error}</p>}
      {voiceError && <p className="ptak-error" role="status">{voiceError}</p>}

      <div className="ptak-felt" ref={feltRef}>
        {/* Centro de la mesa: el logo, el nombre, el eslogan, el repartidor y las
            cartas comunitarias. El repartidor es Asistak: cuida la mesa y lleva
            las cartas, como se pidió. */}
        <div className="ptak-center">
          <h2 className="ptak-center-name">POKERTAK</h2>
          <p className="ptak-center-tagline">Somos la PEPA DEL QUIERO</p>
          {/* Bote en el centro del tapete, como en las mesas de siempre: es el
              dato que todos miran, así que va donde se miran las cartas. */}
          {state && state.pot > 0 && (
            <span className="ptak-center-pot" aria-label={`Bote ${formatCoins(state.pot)}`}>
              <IconCoin size={14} /> {formatCoins(state.pot)}
            </span>
          )}
          <div className="ptak-board">
            {(state?.board || []).map((c, i) => <PlayingCard key={i} label={c} />)}
            {(!state || state.board.length === 0) && (
              <span className="ptak-board-empty">La mesa está lista para repartir</span>
            )}
          </div>
          {state?.lastAction && <p className="ptak-last">{state.lastAction}</p>}
        </div>

        {/* Asistak, el repartidor: ficha fija al pie del tapete, con su cara y su
            pajarita. Reparte y vigila el juego. */}
        <div className="ptak-dealer" aria-label="Asistak, el repartidor de la mesa">
          <AsistakLogo size={22} className="ptak-dealer-face" />
          <span className="ptak-dealer-name">Asistak</span>
          <span className="ptak-dealer-role">Repartidor</span>
        </div>

        {/* Asientos alrededor. Se pintan siempre las nueve plazas: las libres en
            hueco, para que la mesa muestre su forma de óvalo completa. */}
        {slots.map((slotPos, seat) => {
          const inRing = occupiedSeats.indexOf(seat);
          const taken = inRing >= 0;
          // Los huecos libres solo se pintan si no caen encima de un jugador.
          if (!taken && !visibleEmpties.has(seat)) return null;
          const position = taken ? ring[inRing] : slotPos;
          return (
          <Seat
            key={seat}
            seatNumber={seat}
            player={state?.seats?.[seat]}
            position={position}
            isTurn={state?.turnSeat === seat}
            isSelf={seat === mySeat}
            isButton={state?.buttonSeat === seat}
            scale={taken ? seatSize : EMPTY_SEAT_SCALE}
            isWinner={state?.seats?.[seat] && winnerIds.has(String(state.seats[seat].userId))}
            face={faceFor.get(String(state?.seats?.[seat]?.userId))}
          />
          );
        })}

        {/* Comentarios de la mesa, sobre el tapete. Es el mismo hilo del directo,
            así que Asistak vigila lo que se dice jugando y deja aquí su aviso. */}
        {chatOpen && voiceRoomInfo && (
          <div className="ptak-chat">
            <LiveChat room={voiceRoomInfo.room} />
          </div>
        )}
      </div>

      <footer className="ptak-controls">
        {mySeat === -1 ? (
          practice ? (
            <p className="ptak-wait">Entrando a la mesa de prácticas…</p>
          ) : (
            <div className="ptak-buyin">
              <TournamentPanel slug={slug} />
              <SitButtons emit={emit} slug={slug} state={state} busy={busy} setBusy={setBusy} setError={setError} />
            </div>
          )
        ) : (
          <>
            {/* Asistak reparte: entre manos, el anfitrión pide la siguiente y la
                mesa vuelve a jugar. Va con la cara del repartidor para que quede
                claro quién da las cartas. */}
            {canDeal && (
              <div className="ptak-deal">
                <AsistakLogo size={26} />
                <button
                  type="button"
                  className="ptak-btn primary"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    setError('');
                    emit('poker:start', {});
                    setTimeout(() => setBusy(false), 500);
                  }}
                >
                  {state?.handNumber ? 'Repartir otra mano' : 'Repartir las cartas'}
                </button>
              </div>
            )}
            {/* Las tres acciones de siempre, siempre en el mismo sitio: retirarse,
                igualar/pasar y subir (o all-in). Cuando no es tu turno se ven
                apagadas en vez de desaparecer, para que la mesa no cambie de
                forma bajo el dedo. */}
            <div className="ptak-actions">
              <button
                type="button"
                className="ptak-btn fold"
                disabled={!actions.canFold || busy}
                onClick={() => send('fold')}
              >
                Retirarse
              </button>
              <button
                type="button"
                className="ptak-btn call"
                disabled={!(actions.canCheck || actions.canCall) || busy}
                onClick={() => send(actions.canCall ? 'call' : 'check')}
              >
                {actions.canCall ? `Igualar ${formatCoins(actions.toCall)}` : 'Pasar'}
              </button>
              {/* Subir y all-in comparten hueco: si hay sitio para una subida de
                  verdad se enseña el control de importe; si no, el atajo de
                  all-in. Así el botón de la derecha nunca falta. */}
              {actions.canRaise ? (
                <button
                  type="button"
                  className="ptak-btn primary raise"
                  disabled={busy}
                  onClick={() => send('raise', raiseTo)}
                >
                  Subir a {formatCoins(raiseTo)}
                </button>
              ) : (
                <button
                  type="button"
                  className="ptak-btn allin"
                  disabled={!actions.canAllIn || busy}
                  onClick={() => send('all-in')}
                >
                  All-in
                </button>
              )}
            </div>
            {actions.canRaise && (
              <div className="ptak-raise">
                {/* Atajos de subida, como en las mesas grandes: mínimo, medio
                    bote, bote y all-in. Ahorran arrastrar el deslizador en el
                    móvil y dejan claro el tamaño de la apuesta. */}
                <div className="ptak-raise-presets">
                  {raisePresets(state, mySeat).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`ptak-btn ghost${raiseTo === value ? ' on' : ''}`}
                      disabled={busy}
                      onClick={() => setRaiseTo(value)}
                    >
                      {value >= actions.maxRaiseTo ? 'All-in' : formatCoins(value)}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={actions.minRaiseTo}
                  max={actions.maxRaiseTo}
                  step={state?.bigBlind || 10}
                  value={raiseTo}
                  onChange={(e) => setRaiseTo(Number(e.target.value))}
                  aria-label="Importe de la subida"
                />
              </div>
            )}
            {/* Entre manos el texto explica qué pasa de verdad: si la mesa va a
                repartir sola, cuándo; si falta gente, que hace falta otro jugador.
                "Esperando tu turno" solo se enseña con la mano ya en juego. */}
            {!actions.yourTurn && !canDeal && (
              state?.phase === 'waiting' && seatedWithChips < 2 ? (
                <p className="ptak-wait">Hacen falta al menos dos jugadores para empezar…</p>
              ) : state?.phase === 'waiting' || state?.phase === 'showdown' ? (
                <p className="ptak-wait">Repartiendo la próxima mano…</p>
              ) : (
                <p className="ptak-wait">Esperando tu turno…</p>
              )
            )}
          </>
        )}
      </footer>
    </div>
  );
}

// Botones de entrada, con los importes de la mesa. La entrada se cobra en el
// servidor; aquí solo se elige el importe. El mínimo (10) es accesible para
// cualquiera, incluso con el bono de bienvenida, y cada jugador puede subir el
// importe a su gusto hasta el máximo de la mesa.
function SitButtons({ emit, slug, state, busy, setBusy, setError }) {
  const min = state?.minBuyIn ?? 10;
  const max = state?.maxBuyIn ?? 20000;
  const [amount, setAmount] = useState(min);

  // Si cambia el mínimo de la mesa (o llega el estado por primera vez), el
  // importe se recoloca dentro de rango para no ofrecer un valor inválido.
  useEffect(() => {
    setAmount((current) => Math.min(Math.max(current, min), max));
  }, [min, max]);

  const quick = [min, Math.min(min * 10, max), Math.min(min * 50, max), max]
    .filter((v, i, a) => a.indexOf(v) === i);

  const sit = (value) => {
    setBusy(true);
    setError('');
    emit('poker:sit', { slug, buyIn: value });
    setTimeout(() => setBusy(false), 400);
  };

  return (
    <>
      <div className="ptak-buyin-quick">
        {quick.map((value) => (
          <button
            key={value}
            type="button"
            className="ptak-btn"
            disabled={busy}
            onClick={() => setAmount(value)}
          >
            {formatCoins(value)}
          </button>
        ))}
      </div>
      <div className="ptak-buyin-custom">
        <label htmlFor="ptak-buyin-range">Entrada: <IconCoin size={13} /> {formatCoins(amount)}</label>
        <input
          id="ptak-buyin-range"
          type="range"
          min={min}
          max={max}
          step={min}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          aria-label="Importe de la entrada"
        />
      </div>
      <button type="button" className="ptak-btn primary" disabled={busy} onClick={() => sit(amount)}>
        Sentarse con {formatCoins(amount)}
      </button>
    </>
  );
}
