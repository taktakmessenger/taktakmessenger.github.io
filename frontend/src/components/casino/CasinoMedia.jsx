import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { mediaErrorMessage } from '../../lib/mediaErrors';
import LiveChat from '../LiveChat';
import { IconCamera, IconMic } from '../icons';

const CHAT_ROOM = 'casino-tak';

// Cámara, micrófono y chat de la sala de Casino Tak.
//
// La cámara es local: sirve para verse antes de entrar a una mesa y para probar
// el equipo. El chat sí es compartido: usa el canal de comentarios de la sala,
// el mismo que el directo, así que los mensajes llegan a todos los que estén en
// Casino Tak.
export default function CasinoMedia({ allowCamera = true }) {
  const { user } = useAuth();
  const [stream, setStream] = useState(null);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    streamRef.current = stream;
  }, [stream]);

  // La cámara no puede quedarse encendida al salir de la sala: el pilotito del
  // móvil se queda encendido y el usuario cree que le están viendo.
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (el && el.srcObject !== stream) el.srcObject = stream;
  }, [stream]);

  // Medidor de voz: solo mira el nivel del micrófono para que se vea que está
  // captando. Se lee cada 120 ms, no en cada fotograma: un `requestAnimationFrame`
  // aquí repintaba la sala entera 60 veces por segundo sin necesidad.
  useEffect(() => {
    if (!stream) {
      setLevel(0);
      return undefined;
    }
    const track = stream.getAudioTracks()[0];
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!track || !AudioCtx) return undefined;

    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value - 128) / 128);
      setLevel(peak);
    }, 120);

    return () => {
      clearInterval(timer);
      source.disconnect();
      ctx.close().catch(() => {});
    };
  }, [stream]);

  async function start() {
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw { name: 'SecurityError' };
      }
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: true,
      });
      setStream(media);
      setMuted(false);
    } catch (err) {
      setError(mediaErrorMessage(err));
    }
  }

  function stop() {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMuted(false);
  }

  function toggleMute() {
    if (!stream) return;
    const next = !muted;
    stream.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setMuted(next);
  }

  // Al cambiar a la pestaña de POKERTAK la barra lateral deja de ofrecer cámara.
  // Si el stream siguiera vivo, la mesa abriría un segundo `getUserMedia` sobre
  // el mismo dispositivo y uno de los dos se quedaría sin vídeo.
  useEffect(() => {
    if (allowCamera) return;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMuted(false);
  }, [allowCamera]);

  return (
    <aside className="casino-aside" aria-label="Cámaras, voz y chat de la mesa">
      <div className="casino-aside-head">
        <h2 className="ct-title">Cámaras y voz</h2>
        <span className={`ct-badge${stream ? ' live' : ''}`}>
          <IconMic size={14} muted={muted || !stream} />
          {stream ? (muted ? 'Mic silenciado' : 'Mic activo') : 'Mic apagado'}
        </span>
      </div>

      {allowCamera ? (
        <>
          <div className="cam-grid">
            <div className={`cam-tile${stream ? ' on' : ''}`}>
              <video
                ref={videoRef}
                className={stream ? 'cam-video' : 'cam-video hidden'}
                autoPlay
                muted
                playsInline
              />
              {!stream && (
                <span className="cam-empty">
                  <IconCamera off size={22} />
                  Tu cámara
                </span>
              )}
            </div>
            {[1, 2, 3].map((n) => (
              <div key={n} className="cam-tile empty">
                <span className="cam-empty">
                  <IconCamera off size={20} />
                  Asiento libre
                </span>
              </div>
            ))}
          </div>

          <div className="cam-controls">
            <button type="button" className={`ct-btn${stream ? ' ghost' : ' primary'}`} onClick={stream ? stop : start}>
              <IconCamera off={!stream} size={18} />
              {stream ? 'Apagar cámara y mic' : 'Activar cámara y mic'}
            </button>
            {stream && (
              <button type="button" className="ct-btn ghost" onClick={toggleMute} aria-pressed={muted}>
                <IconMic muted={muted} size={18} />
                {muted ? 'Activar mic' : 'Silenciar'}
              </button>
            )}
          </div>

          {stream && (
            <div className="mic-meter" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.round(level * 140))}%` }} />
            </div>
          )}

          {error && <p className="ct-error" role="alert">{error}</p>}
        </>
      ) : (
        <p className="ct-hint">
          La mesa de póker abre su propia cámara, micrófono y chat al sentarte.
          Aquí abajo tienes el chat de la sala.
        </p>
      )}

      <div className="casino-chat">
        <h3 className="ct-label">Chat de la mesa</h3>
        {user ? (
          <LiveChat room={CHAT_ROOM} />
        ) : (
          <p className="ct-hint">Inicia sesión para escribir en el chat de Casino Tak.</p>
        )}
      </div>
    </aside>
  );
}
