import { useEffect, useState } from 'react';
import api from '../api/client';

// Claves de API para webs de terceros: un negocio pega el widget en su página
// y sus visitantes crean anuncios con TAK TAK sin tener cuenta aquí.
//
// La clave completa solo se puede enseñar al crearla: en el servidor queda un
// hash. Por eso el secreto se muestra en un bloque destacado y se avisa de que
// no se va a poder recuperar, en vez de dejar un campo vacío que el usuario
// descubra tarde que ya no puede copiar.

// Céntimos a euros: el precio del banner es por usuario registrado.
function euros(cents) {
  return (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

export default function ApiKeys({ onBack }) {
  const [keys, setKeys] = useState([]);
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const [name, setName] = useState('');
  const [origins, setOrigins] = useState('');
  const [quota, setQuota] = useState(20);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/api-keys'), api.get('/api-keys/ads')])
      .then(([keysRes, adsRes]) => {
        if (!active) return;
        setKeys(Array.isArray(keysRes.data?.keys) ? keysRes.data.keys : []);
        setAds(Array.isArray(adsRes.data?.ads) ? adsRes.data.ads : []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/api-keys', {
        name,
        allowedOrigins: origins,
        dailyQuota: Number(quota) || 20,
      });
      setKeys((prev) => [data.record, ...prev]);
      setCreated({ key: data.key, record: data.record });
      setName('');
      setOrigins('');
      setQuota(20);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(key) {
    if (!window.confirm(`¿Revocar "${key.name}"? Las webs que la usen dejarán de crear vídeos.`)) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.delete(`/api-keys/${key.id}`);
      setKeys((prev) => prev.map((item) => (item.id === key.id ? data.key : item)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError('El navegador no dejó copiar. Selecciona el texto a mano.');
    }
  }

  const snippet = created
    ? `<div id="taktak-anuncio"></div>\n<script src="${window.location.origin}/embed/widget.js" data-key="${created.key}" data-target="#taktak-anuncio"></script>`
    : '';

  return (
    <div className="settings">
      <div className="screen-head">
        <button type="button" className="btn-ghost" onClick={onBack} aria-label="Volver">
          ←
        </button>
        <h2>Anuncios para tu web</h2>
      </div>

      <p className="settings-hint">
        Genera una clave y pega el widget en tu página. Quien la visite podrá crear un vídeo
        publicitario vertical con el nombre de tu negocio, sin registrarse en TAK TAK.
      </p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {created && (
        <section className="settings-block">
          <h3>Tu clave (cópiala ahora)</h3>
          <p className="settings-hint">
            No se puede volver a mostrar: en el servidor solo queda su huella. Si la pierdes,
            revócala y crea otra.
          </p>
          <code className="api-key-secret">{created.key}</code>
          <div className="api-key-actions">
            <button type="button" className="btn-primary" onClick={() => copy(created.key)}>
              Copiar clave
            </button>
            <button type="button" className="btn-ghost" onClick={() => setCreated(null)}>
              Ya la he guardado
            </button>
          </div>
          <h3>Código para tu web</h3>
          <pre className="api-key-snippet">{snippet}</pre>
          <button type="button" className="btn-ghost" onClick={() => copy(snippet)}>
            Copiar código
          </button>
        </section>
      )}

      <section className="settings-block">
        <h3>Nueva clave</h3>
        <form className="settings-form" onSubmit={create}>
          <input
            placeholder="Para qué es (p. ej. web de anuncios)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
          />
          <input
            placeholder="Dominios permitidos, separados por comas"
            value={origins}
            onChange={(e) => setOrigins(e.target.value)}
          />
          <input
            type="number"
            min="1"
            max="500"
            value={quota}
            onChange={(e) => setQuota(e.target.value)}
            aria-label="Vídeos por día"
          />
          <button type="submit" className="btn-primary" disabled={busy || name.trim().length < 2}>
            {busy ? 'Creando…' : 'Crear clave'}
          </button>
        </form>
        <p className="settings-hint">
          Si dejas los dominios vacíos, la clave vale en cualquier web. Si los pones, solo se
          acepta desde ellos: es lo que evita que otro use tu cuota.
        </p>
      </section>

      <section className="settings-block">
        <h3>Tus claves</h3>
        {loading && <p className="settings-hint">Cargando…</p>}
        {!loading && !keys.length && <p className="settings-hint">Todavía no hay claves.</p>}
        {keys.map((key) => (
          <div key={key.id} className="settings-row">
            <div>
              <strong>{key.name}</strong>
              <div className="settings-hint">
                {key.prefix} · {key.usageToday}/{key.dailyQuota} hoy
                {key.allowedOrigins.length ? ` · ${key.allowedOrigins.join(', ')}` : ' · cualquier web'}
              </div>
            </div>
            {key.revokedAt ? (
              <span className="settings-hint">Revocada</span>
            ) : (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => revoke(key)}>
                Revocar
              </button>
            )}
          </div>
        ))}
      </section>

      <section className="settings-block">
        <h3>Últimos anuncios</h3>
        {!ads.length && <p className="settings-hint">Ningún vídeo creado todavía.</p>}
        {ads.map((ad) => (
          <div key={ad.id} className="settings-row">
            <div>
              <strong>{ad.business?.name}</strong>
              <div className="settings-hint">
                {ad.status === 'ready' ? 'Listo' : ad.status === 'failed' ? `Error: ${ad.error}` : 'En proceso'}
              </div>
              <div className="settings-hint">
                {ad.billing?.registrations
                  ? `${ad.billing.registrations} registros · ${euros(ad.billing.billedCents)} facturados`
                  : `${euros(ad.billing?.pricePerSignupCents ?? 5)} por usuario registrado`}
              </div>
            </div>
            {ad.videoUrl && (
              <a className="btn-ghost" href={ad.videoUrl} target="_blank" rel="noreferrer">
                Ver
              </a>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
