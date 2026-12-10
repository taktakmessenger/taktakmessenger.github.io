import { useCallback, useEffect, useState } from 'react';
import api from '../api/client';
import { useVoiceRoom } from '../contexts/VoiceRoomContext';
import { useAuth } from '../contexts/AuthContext';
import {
  IconUsers,
  IconPlus,
  IconLock,
  IconGlobe,
  IconBroadcast,
  IconCamera,
  IconEye,
} from './icons';

// TAK Creators: la comunidad privada de un creador. Los creators públicos están
// abiertos; los privados piden el código de invitación que comparte el dueño.
export default function Squads({ onBack, initialSlug }) {
  const [squads, setSquads] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', visibility: 'private' });
  const [joinCode, setJoinCode] = useState({});
  const [active, setActive] = useState(null);
  const { room: voiceRoomState, join: joinVoice, leave: leaveVoice } = useVoiceRoom();
  const { user } = useAuth();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/squads');
      setSquads(data.squads || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Llegada desde un enlace compartido: se abre el creator del enlace en cuanto
  // la lista está cargada. Solo una vez, para no reabrirla si el usuario cierra.
  useEffect(() => {
    if (!initialSlug || active || !squads.length) return;
    if (!squads.some((s) => s.slug === initialSlug)) return;
    // Se abre igual que al pulsar la tarjeta: el detalle lo sirve el feed del
    // creator, no la lista (`active` lleva `{ squad, members }`).
    openFeed(initialSlug).then(() => {
      // Quien llega por el enlace viene a ver el directo, no la lista: se baja
      // hasta el detalle en cuanto carga.
      requestAnimationFrame(() => {
        document.querySelector('.squad-feed')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSlug, squads, active]);

  async function create(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const { data } = await api.post('/squads', form);
      setShowCreate(false);
      setForm({ name: '', description: '', visibility: 'private' });
      setNotice(`Creator "${data.squad.name}" creado. Tu sala de voz: ${data.squad.voiceRoom}`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function join(slug) {
    setError('');
    setNotice('');
    try {
      const { data } = await api.post(`/squads/${slug}/join`, {
        joinCode: joinCode[slug] || undefined,
      });
      setNotice(
        data.alreadyMember
          ? 'Ya eras miembro de este creator'
          : `Te uniste al creator. Sala de voz: ${data.voiceRoom}`
      );
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  // "Salir" solo tiene sentido si se pertenece: antes salía siempre y al
  // pulsarlo en un creator ajeno daba error.
  function esMiembro(squad) {
    if (!user?._id) return false;
    return (squad.members || []).some((m) => String(m.user?._id || m.user) === String(user._id));
  }

  async function leave(slug) {
    setError('');
    setNotice('');
    try {
      await api.delete(`/squads/${slug}/leave`);
      setNotice('Saliste del creator');
      if (active?.slug === slug) setActive(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function openFeed(slug) {
    setError('');
    try {
      const { data } = await api.get(`/squads/${slug}/feed`);
      setActive(data);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="squads">
      <div className="screen-head">
        {onBack && (
          <button type="button" className="btn-ghost" onClick={onBack} aria-label="Volver">
            ←
          </button>
        )}
        <h2>
          <IconUsers size={22} /> TAK Creators
        </h2>
      </div>
      <p className="muted">
        Tu comunidad privada: contenido exclusivo y sala de voz, sin depender de los
        comentarios públicos.
      </p>

      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      <div className="wallet-actions">
        <button type="button" className="btn-primary" onClick={() => setShowCreate((v) => !v)}>
          <IconPlus size={18} /> Crear creator
        </button>
      </div>

      {showCreate && (
        <form className="squad-form" onSubmit={create}>
          <input
            type="text"
            placeholder="Nombre del creator"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            minLength={3}
            maxLength={50}
            required
          />
          <textarea
            placeholder="Descripción"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            maxLength={300}
            rows={2}
          />
          <select
            value={form.visibility}
            onChange={(e) => setForm({ ...form, visibility: e.target.value })}
          >
            <option value="private">Privado (con código)</option>
            <option value="public">Público</option>
          </select>
          <button type="submit" className="btn-primary">Crear</button>
        </form>
      )}

      {squads.length === 0 ? (
        <p>Todavía no hay creators. Crea el primero.</p>
      ) : (
        <ul className="squad-list">
          {squads.map((squad) => (
            <li key={squad._id} className="squad-card">
              <div className="squad-head">
                <strong>{squad.name}</strong>
                <span className="badge">
                  {squad.visibility === 'private' ? <IconLock size={13} /> : <IconGlobe size={13} />}
                  {squad.visibility === 'private' ? 'Privado' : 'Público'}
                </span>
              </div>
              {squad.description && <p>{squad.description}</p>}
              <small>por @{squad.owner?.username} · sala {squad.voiceRoom}</small>

              <div className="squad-actions">
                {squad.visibility === 'private' && (
                  <input
                    type="text"
                    placeholder="Código de invitación"
                    value={joinCode[squad.slug] || ''}
                    onChange={(e) =>
                      setJoinCode({ ...joinCode, [squad.slug]: e.target.value })
                    }
                  />
                )}
                <button type="button" className="btn-secondary" onClick={() => join(squad.slug)}>
                  Unirse
                </button>
                <button type="button" className="btn-ghost" onClick={() => openFeed(squad.slug)}>
                  Ver contenido
                </button>
                {esMiembro(squad) && (
                  <button type="button" className="btn-ghost" onClick={() => leave(squad.slug)}>
                    Salir
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {active && (
        <div className="squad-feed">
          <div className="screen-head">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setActive(null)}
              aria-label="Volver"
            >
              ←
            </button>
            <h3>Contenido de {active.squad.name}</h3>
          </div>

          <div className="voice-room">
            <div className="voice-room-head">
              <h4>
                <IconBroadcast size={16} /> Directo
              </h4>
              {voiceRoomState?.slug === active.squad.slug ? (
                <span className="voice-live">● En directo</span>
              ) : (
                <span className="muted">
                  Entra con tu cámara y habla con el creator y los demás miembros
                </span>
              )}
            </div>
            {voiceRoomState?.slug === active.squad.slug ? (
              <button type="button" className="btn-danger" onClick={leaveVoice}>
                Salir del directo
              </button>
            ) : (
              <div className="voice-room-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    joinVoice({ slug: active.squad.slug, name: active.squad.name })
                  }
                >
                  <IconCamera size={18} /> Entrar al directo
                </button>
                {/* Espectador: ver y comentar sin encender cámara ni micrófono.
                    Es la forma de entrar de quien solo quiere mirar (y de quien
                    no quiere dar permisos de cámara en el móvil). */}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() =>
                    joinVoice({ slug: active.squad.slug, name: active.squad.name, spectate: true })
                  }
                >
                  <IconEye size={18} /> Ver como espectador
                </button>
              </div>
            )}
          </div>

          <h4>Miembros</h4>
          <ul>
            {active.members.map((member) => (
              <li key={member._id}>
                @{member.username}
                {member.profile?.displayName ? ` · ${member.profile.displayName}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
