import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { unlockAudio } from '../lib/ringtone';
import { mediaErrorMessage } from '../lib/mediaErrors';

const VoiceRoomContext = createContext(null);

// Mismos STUN por defecto que las llamadas 1 a 1. La lista real llega de
// `/calls/ice`, que puede incluir TURN.
const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Sala de voz de un TAK Creator.
 *
 * Hay dos formas de transportar el audio, y el servidor decide cuál se usa para
 * cada sala (viaja en `voice:joined.mode`):
 *
 * - `sfu`: el audio pasa por un servidor de reenvío (mediasoup). Cada persona
 *   sube UN flujo y el servidor lo reparte. El coste de subida no crece con el
 *   número de participantes, así que aguanta salas grandes.
 * - `mesh`: cada participante abre una conexión con cada uno de los demás. El
 *   audio va directo, sin servidor, con menos latencia, pero el coste de subida
 *   crece con la sala. Es la reserva cuando el SFU no está disponible.
 *
 * El cliente no elige: se adapta a lo que diga el servidor, porque una sala
 * mixta quedaría sorda (quien espera ofertas no las recibe y quien espera
 * productores tampoco).
 */
export function VoiceRoomProvider({ children }) {
  const { user } = useAuth();
  const { emit, emitAck, subscribe, connected } = useSocket();

  const [room, setRoom] = useState(null); // { room, slug, name }
  const [mode, setMode] = useState(null); // 'sfu' | 'mesh'
  const [peers, setPeers] = useState([]); // [{ id, username, muted, cameraOff }]
  const [hostId, setHostId] = useState(null); // dueño del creator: su ventana es mayor
  const [guestLimit, setGuestLimit] = useState(null);
  // Cuántos espectadores están mirando (entraron a ver y comentar). El servidor
  // manda el número al entrar y cada vez que alguien entra o sale; es lo que se
  // enseña junto al ojo, como en TikTok.
  const [viewerCount, setViewerCount] = useState(0);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  // Espectador: entra a ver y comentar, sin publicar cámara ni micrófono. Es el
  // rol de quien solo mira el directo, como en TikTok.
  const [spectate, setSpectate] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  // Vista a pantalla completa del directo. Se abre al entrar (como TikTok: al
  // entrar a un directo lo ves a pantalla completa) y se cierra al minimizar,
  // que deja la barra flotante. La sala y el audio siguen igual en los dos
  // estados; solo cambia lo que se pinta.
  const [stageOpen, setStageOpen] = useState(false);
  // La barra flotante del directo se oculta mientras una pantalla se apropia
  // del móvil (la mesa de POKERTAK). Sin esto, la barra se pintaría encima de
  // los botones de la mesa y taparía las acciones de juego.
  const [barHidden, setBarHidden] = useState(false);
  // Se incrementa cuando entra un stream remoto nuevo, para que los elementos
  // de audio y vídeo vuelvan a enganchar su `srcObject`.
  const [streamTick, setStreamTick] = useState(0);

  const localStreamRef = useRef(null);
  const pcsRef = useRef(new Map()); // peerId -> RTCPeerConnection (malla)
  const sfuRef = useRef(null); // cliente SFU activo
  // El audio y el vídeo de cada par se guardan por separado. En un directo con
  // muchos invitados el vídeo se pinta en su ventana y el audio en un `<audio>`
  // oculto; mezclarlos en un solo MediaStream obligaría a cada elemento a
  // filtrar pistas y a los dos a pelearse por el mismo objeto.
  const remoteStreamsRef = useRef(new Map()); // peerId -> MediaStream (audio)
  const remoteVideoStreamsRef = useRef(new Map()); // peerId -> MediaStream (vídeo)
  const pendingCandidatesRef = useRef(new Map()); // peerId -> RTCIceCandidateInit[]
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const roomRef = useRef(null);
  // Sala hacia la que hay un `join` en vuelo (entre que se pide el permiso de
  // cámara y llega `voice:joined`). Evita que dos montajes del efecto (React
  // StrictMode) pidan dos veces la cámara y se pisen los streams.
  const joiningRef = useRef(null);
  const modeRef = useRef(null);
  const mutedRef = useRef(false);
  const camOffRef = useRef(false);
  const spectateRef = useRef(false);
  // Se pide abrir la pantalla del directo al entrar (por defecto) o no (la mesa
  // de POKERTAK entra a la sala solo por la cámara y el audio).
  const stageOpenRef = useRef(true);
  // Mientras una pantalla se apropia del móvil (la mesa), el directo no se
  // pinta encima. El ref aguanta respuestas tardías del servidor; el estado es
  // lo que decide el render, para no depender del orden de los eventos.
  const stageSuppressedRef = useRef(false);
  const [stageSuppressed, setStageSuppressed] = useState(false);
  const connectedRef = useRef(connected);
  connectedRef.current = connected;

  // Configuración ICE una vez por sesión, igual que en las llamadas.
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    api
      .get('/calls/ice')
      .then(({ data }) => {
        if (cancelled || !Array.isArray(data?.iceServers) || !data.iceServers.length) return;
        iceServersRef.current = data.iceServers;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  const teardownPeer = useCallback((peerId) => {
    const pc = pcsRef.current.get(peerId);
    if (pc) {
      pc.close();
      pcsRef.current.delete(peerId);
    }
    remoteStreamsRef.current.delete(peerId);
    remoteVideoStreamsRef.current.delete(peerId);
    pendingCandidatesRef.current.delete(peerId);
    setPeers((prev) => prev.filter((p) => p.id !== peerId));
  }, []);

  const cleanup = useCallback(() => {
    for (const pc of pcsRef.current.values()) pc.close();
    pcsRef.current.clear();
    sfuRef.current?.close();
    sfuRef.current = null;
    remoteStreamsRef.current.clear();
    remoteVideoStreamsRef.current.clear();
    pendingCandidatesRef.current.clear();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    roomRef.current = null;
    joiningRef.current = null;
    modeRef.current = null;
    setRoom(null);
    setMode(null);
    setHostId(null);
    setGuestLimit(null);
    setViewerCount(0);
    setPeers([]);
    setMuted(false);
    setCamOff(false);
    mutedRef.current = false;
    camOffRef.current = false;
    spectateRef.current = false;
    setSpectate(false);
    setStageOpen(false);
    setBarHidden(false);
    stageOpenRef.current = true;
    stageSuppressedRef.current = false;
    setConnecting(false);
  }, []);

  // Un flujo remoto llegó. Se agrupa por participante y por tipo: en SFU cada
  // pista es su propio productor, así que un mismo par puede tener audio y
  // vídeo a la vez. El audio va a `remoteStreamsRef` (un `<audio>` oculto por
  // persona) y el vídeo a `remoteVideoStreamsRef` (su ventana en la rejilla).
  const attachRemoteTrack = useCallback((track, peerId, kind) => {
    const key = String(peerId);
    const map = kind === 'video' ? remoteVideoStreamsRef : remoteStreamsRef;
    const existing = map.current.get(key);
    if (existing) {
      existing.addTrack(track);
    } else {
      map.current.set(key, new MediaStream([track]));
    }
    setStreamTick((n) => n + 1);
  }, []);

  // ------------------------------------------------------------------
  // Malla: conexión directa con cada participante
  // ------------------------------------------------------------------

  const createPeer = useCallback(
    (peerId) => {
      const existing = pcsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      pcsRef.current.set(peerId, pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          emit('voice:ice', { to: peerId, candidate: event.candidate });
        }
      };

      pc.ontrack = (event) => {
        const track = event.track;
        // En malla el par manda audio y vídeo por el mismo enlace, y `streams[0]`
        // trae las dos pistas. Se separan a propósito en streams por tipo: si el
        // `<video>` recibiera el stream completo, reproduciría también el audio
        // y se oiría dos veces.
        attachRemoteTrack(track, peerId, track.kind);
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pc.connectionState)) {
          teardownPeer(peerId);
        }
      };

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      } else if (spectateRef.current) {
        // Espectador: no manda media, solo lo recibe. Sin transceptores
        // `recvonly` la oferta no tendría secciones de media y el anfitrión no
        // tendría por dónde enviar su vídeo.
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      }

      return pc;
    },
    [emit, teardownPeer, attachRemoteTrack]
  );

  // Quien entra ofrece a cada uno de los que ya estaban.
  const offerTo = useCallback(
    async (peerId) => {
      try {
        const pc = createPeer(peerId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        emit('voice:offer', { to: peerId, sdp: pc.localDescription });
      } catch (err) {
        setError(`No se pudo conectar con un participante: ${err.message}`);
        teardownPeer(peerId);
      }
    },
    [createPeer, emit, teardownPeer]
  );

  // ------------------------------------------------------------------
  // SFU: publicar el micrófono y suscribirse a los demás
  // ------------------------------------------------------------------

  const startSfu = useCallback(
    async ({ routerRtpCapabilities, producers }) => {
      // Importación dinámica: mediasoup-client pesa, y quien nunca entra a una
      // sala de voz no debería descargarlo. Si el import falla, el error sube y
      // el contexto lo muestra en lugar de fingir que se oye.
      const { createSfuClient } = await import('../lib/sfuClient');
      const client = await createSfuClient({
        emitAck,
        localStream: localStreamRef.current,
        routerRtpCapabilities,
        iceServers: iceServersRef.current,
        userId: user?.id,
        onRemoteTrack: attachRemoteTrack,
      });
      sfuRef.current = client;
      // Los micrófonos que ya estaban sonando cuando entramos.
      await client.consumeExisting(producers || []);
    },
    [emitAck, user, attachRemoteTrack]
  );

  const join = useCallback(
    async ({ slug, name, mesh = false, spectate = false, openStage = true } = {}) => {
      if (!slug) return;
      if (!connectedRef.current) {
        setError('Sin conexión: espera un momento y vuelve a intentarlo');
        return;
      }
      // Ya estamos en esta sala (o hay un `join` en vuelo hacia ella): no se
      // repite. Sin esto, dos montajes del efecto pedían la cámara dos veces y
      // el segundo stream pisaba al primero, dejando la cara en negro.
      if (roomRef.current?.slug === slug || joiningRef.current === slug) return;

      setError('');
      setConnecting(true);
      joiningRef.current = slug;
      // El gesto de pulsar "Entrar" es lo que desbloquea el audio del navegador.
      unlockAudio();

      try {
        if (!navigator.mediaDevices?.getUserMedia && !spectate) {
          throw new Error('Tu navegador no permite el directo');
        }
        // El espectador no enciende cámara ni micrófono: entra a ver y comentar.
        // Pedir permisos para algo que no va a usar es un paso de más (y en el
        // móvil, un diálogo del sistema que asusta).
        if (spectate) {
          spectateRef.current = true;
          setSpectate(true);
          camOffRef.current = true;
          setCamOff(true);
        } else {
          spectateRef.current = false;
          setSpectate(false);
          // El directo lleva cámara y voz. Si la cámara falla (permiso denegado
          // solo para ella, o no hay ninguna), se entra igual como oyente con
          // micrófono en vez de dejar al usuario fuera: es más útil estar en la
          // sala hablando que no estar.
          try {
            localStreamRef.current = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            });
          } catch (videoErr) {
            localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
            camOffRef.current = true;
            setCamOff(true);
            setError('Sin cámara: entras solo con voz');
            // El aviso se borra solo; no debe quedar tapando el directo.
            setTimeout(() => setError(''), 4000);
          }
          // El stream local vive en un ref, así que no dispara render por sí
          // solo. La mesa de POKERTAK pinta tu cara desde ese ref y, sin este
          // aviso, se quedaba con el valor de antes de entrar (sin cámara).
          setStreamTick((n) => n + 1);
        }
        roomRef.current = { slug, name };
        // El vestíbulo de POKERTAK entra a la sala sin abrir la pantalla del
        // directo: quiere la cámara y el audio, no la rejilla del directo.
        stageOpenRef.current = openStage;
        emit('voice:join', { slug, mesh, spectate });
      } catch (err) {
        joiningRef.current = null;
        setError(err?.message || mediaErrorMessage(err));
        cleanup();
      }
    },
    [cleanup, emit]
  );

  const leave = useCallback(() => {
    if (roomRef.current) emit('voice:leave', {});
    cleanup();
  }, [cleanup, emit]);

  const toggleMute = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    mutedRef.current = !track.enabled;
    setMuted(!track.enabled);
    emit('voice:mute', { muted: mutedRef.current });
  }, [emit]);

  // Encender o apagar la cámara. Se desactiva la pista en vez de pararla: parar
  // la pista cerraría el productor y para volver a encenderla habría que crear
  // otro, con el parpadeo de renegociación que eso conlleva. Desactivándola, el
  // flujo sigue publicado (negro) y el aviso a los demás les dice que muestren
  // el avatar.
  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    camOffRef.current = !track.enabled;
    setCamOff(!track.enabled);
    emit('voice:camera', { off: camOffRef.current });
  }, [emit]);

  // Enciende la cámara aunque la sala se haya abierto sin vídeo. `toggleCamera`
  // solo sabe apagar y encender una pista que ya existe; cuando se entró solo
  // con micrófono (permiso de cámara denegado en ese momento) o desde un directo
  // donde la cámara nunca se pidió, no había nada que activar y la mesa de
  // POKERTAK se quedaba sin caras. Aquí se pide la cámara y se publica.
  const enableCamera = useCallback(async () => {
    let stream = localStreamRef.current;
    // Sin sala abierta no hay stream que encender. La mesa de POKERTAK tiene que
    // enseñar tu cara igual, así que se pide solo la cámara y se guarda como
    // stream local: si luego se abre la sala, `join` pide el suyo con audio y
    // este se descarta.
    if (!stream) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        });
      } catch {
        setError('Sin cámara: revisa el permiso del navegador');
        setTimeout(() => setError(''), 4000);
        return false;
      }
      localStreamRef.current = stream;
      camOffRef.current = false;
      setCamOff(false);
      setStreamTick((n) => n + 1);
      return true;
    }
    const current = stream.getVideoTracks()[0];
    if (current) {
      if (!current.enabled) {
        current.enabled = true;
        camOffRef.current = false;
        setCamOff(false);
        emit('voice:camera', { off: false });
      }
      return true;
    }
    let track;
    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      track = cam.getVideoTracks()[0];
      if (!track) return false;
      stream.addTrack(track);
    } catch {
      setError('Sin cámara: revisa el permiso del navegador');
      setTimeout(() => setError(''), 4000);
      return false;
    }
    camOffRef.current = false;
    setCamOff(false);
    emit('voice:camera', { off: false });
    setStreamTick((n) => n + 1);
    // SFU: la pista se publica como un productor más.
    sfuRef.current?.publish?.(track).catch(() => {});
    // Malla: la pista nueva entra en cada conexión y se renegocia; sin la oferta
    // los demás seguirían viendo el avatar aunque la cámara esté encendida.
    for (const [peerId, pc] of pcsRef.current) {
      try {
        pc.addTrack(track, stream);
        if (pc.signalingState === 'stable') {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          emit('voice:offer', { to: peerId, sdp: pc.localDescription });
        }
      } catch {
        // Un par que no acepta la renegociación no tumba la sala: el resto
        // sigue viéndose.
      }
    }
    return true;
  }, [emit]);

  // Abrir o cerrar la vista a pantalla completa del directo. No toca la sala ni
  // el audio: solo cambia si se pinta la rejilla entera o la barra flotante.
  const toggleStage = useCallback(() => setStageOpen((open) => !open), []);

  // Una pantalla (la mesa de POKERTAK) pide ocupar el móvil entera: se cierra el
  // directo y se marca el ref para que la respuesta del servidor —que puede
  // llegar después— no lo vuelva a abrir por encima.
  const suppressStage = useCallback((on) => {
    stageSuppressedRef.current = !!on;
    setStageSuppressed(!!on);
    if (on) setStageOpen(false);
  }, []);

  // Señalización entrante.
  useEffect(() => {
    if (!user) return undefined;

    const unsubs = [
      subscribe(
        'voice:joined',
        async ({
          room: roomName,
          slug,
          name,
          mode: roomMode,
          hostId: roomHostId,
          guestLimit: limit,
          viewerCount: viewers,
          routerRtpCapabilities,
          producers = [],
          peers: existing = [],
        }) => {
          setConnecting(false);
          setRoom({ room: roomName, slug, name });
          roomRef.current = { slug, name };
          modeRef.current = roomMode;
          setMode(roomMode);
          setHostId(roomHostId ? String(roomHostId) : null);
          setGuestLimit(Number.isFinite(limit) ? limit : null);
          setViewerCount(Number.isFinite(viewers) ? viewers : 0);
          // Entrar al directo lo abre a pantalla completa; desde ahí se puede
          // minimizar a la barra para seguir en el feed. La mesa de POKERTAK
          // entra pidiendo lo contrario: quiere el vídeo y el audio, pero se
          // queda ella sola en pantalla (nada de rejilla del directo encima).
          // La mesa pide que el directo no se abra encima (`suppressStage`).
          setStageOpen(stageSuppressedRef.current ? false : stageOpenRef.current);

          const others = existing
            .filter((p) => String(p.id) !== String(user.id))
            .map((p) => ({ id: String(p.id), username: p.username, muted: false, cameraOff: false }));
          setPeers(others);

          if (roomMode === 'sfu') {
            try {
              await startSfu({ routerRtpCapabilities, producers });
            } catch {
              // El SFU falló al montar el cliente (navegador sin soporte, worker
              // caído). Se avisa en vez de fingir que se ve y se oye.
              setError('No se pudo conectar el audio y el vídeo de la sala');
            }
          } else {
            // En malla, quien entra ofrece a cada uno de los presentes.
            others.forEach((p) => offerTo(p.id));
          }
        }
      ),

      // Alguien entra después que nosotros.
      subscribe('voice:peer-joined', ({ id, username }) => {
        if (!roomRef.current) return;
        if (String(id) === String(user.id)) return;
        setPeers((prev) =>
          prev.some((p) => p.id === String(id))
            ? prev
            : [...prev, { id: String(id), username, muted: false, cameraOff: false }]
        );
        // En malla no hacemos nada: él nos ofrecerá. En SFU tampoco: cuando
        // publique su micrófono o su cámara llegará `voice:new-producer`.
      }),

      // En SFU, alguien acaba de publicar un flujo: nos suscribimos.
      subscribe('voice:new-producer', ({ producerId, userId: owner, kind }) => {
        if (modeRef.current !== 'sfu' || !roomRef.current) return;
        if (String(owner) === String(user.id)) return;
        sfuRef.current?.consume(producerId, String(owner), kind).catch(() => {});
      }),

      // --- Señalización de malla ---
      subscribe('voice:offer', async ({ from, sdp }) => {
        if (modeRef.current !== 'mesh' || !roomRef.current) return;
        try {
          const pc = createPeer(String(from));
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));

          for (const candidate of pendingCandidatesRef.current.get(String(from)) || []) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
          pendingCandidatesRef.current.delete(String(from));

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          emit('voice:answer', { to: String(from), sdp: pc.localDescription });
        } catch (err) {
          setError(`No se pudo contestar a un participante: ${err.message}`);
          teardownPeer(String(from));
        }
      }),

      subscribe('voice:answer', async ({ from, sdp }) => {
        const pc = pcsRef.current.get(String(from));
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          for (const candidate of pendingCandidatesRef.current.get(String(from)) || []) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
          pendingCandidatesRef.current.delete(String(from));
        } catch (err) {
          setError(`No se pudo completar la conexión: ${err.message}`);
        }
      }),

      subscribe('voice:ice', async ({ from, candidate }) => {
        if (!candidate) return;
        const key = String(from);
        const pc = pcsRef.current.get(key);
        // Si aún no hay descripción remota, se guarda para aplicarlo después.
        if (!pc?.remoteDescription) {
          const list = pendingCandidatesRef.current.get(key) || [];
          list.push(candidate);
          pendingCandidatesRef.current.set(key, list);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Un candidato suelto que falla no invalida la conexión.
        }
      }),

      subscribe('voice:peer-left', ({ userId }) => {
        teardownPeer(String(userId));
      }),

      // Recuento de espectadores. Llega al entrar y cada vez que alguien entra o
      // sale de la sala como espectador; es el número que va junto al ojo.
      subscribe('voice:viewers', ({ count }) => {
        setViewerCount(Number.isFinite(count) ? count : 0);
      }),

      subscribe('voice:peer-mute', ({ userId, muted: peerMuted }) => {
        setPeers((prev) =>
          prev.map((p) => (p.id === String(userId) ? { ...p, muted: !!peerMuted } : p))
        );
      }),

      subscribe('voice:peer-camera', ({ userId, off }) => {
        setPeers((prev) =>
          prev.map((p) => (p.id === String(userId) ? { ...p, cameraOff: !!off } : p))
        );
      }),

      subscribe('voice:left', () => {
        cleanup();
      }),

      subscribe('voice:error', ({ error: message }) => {
        setError(message || 'No se pudo entrar en la sala de voz');
        cleanup();
      }),
    ];

    return () => unsubs.forEach((unsub) => unsub());
  }, [user, subscribe, emit, startSfu, offerTo, createPeer, teardownPeer, cleanup]);

  // Al desmontar no debe quedar el micrófono abierto.
  useEffect(() => () => cleanup(), [cleanup]);

  const value = useMemo(
    () => ({
      room,
      mode,
      peers,
      hostId,
      guestLimit,
      viewerCount,
      muted,
      camOff,
      spectate,
      connecting,
      error,
      streamTick,
      stageOpen,
      setStageOpen,
      suppressStage,
      stageSuppressed,
      barHidden,
      active: !!room,
      join,
      leave,
      setBarHidden,
      toggleMute,
      toggleCamera,
      enableCamera,
      toggleStage,
      remoteStreamsRef,
      remoteVideoStreamsRef,
      localStreamRef,
    }),
    [
      room,
      mode,
      peers,
      hostId,
      guestLimit,
      viewerCount,
      muted,
      camOff,
      spectate,
      connecting,
      error,
      streamTick,
      stageOpen,
      setStageOpen,
      suppressStage,
      stageSuppressed,
      barHidden,
      join,
      leave,
      setBarHidden,
      toggleMute,
      toggleCamera,
      enableCamera,
      toggleStage,
    ]
  );

  return <VoiceRoomContext.Provider value={value}>{children}</VoiceRoomContext.Provider>;
}

export function useVoiceRoom() {
  const ctx = useContext(VoiceRoomContext);
  if (!ctx) throw new Error('useVoiceRoom debe usarse dentro de VoiceRoomProvider');
  return ctx;
}

