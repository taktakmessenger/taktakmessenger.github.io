import { useEffect, useState } from 'react';
import api from '../api/client';

// Banner publicitario del feed. Los anuncios los publica un administrador
// (moderación previa) y aquí se enseña uno al azar. Se cierra por 12 h: sin eso
// vuelve a salir en cada recarga y molesta más de lo que anuncia.
const DISMISS_KEY = 'taktak-ad-banner-dismissed';
const DISMISS_MS = 12 * 60 * 60 * 1000;

function recentlyDismissed() {
  const at = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
  return at > 0 && Date.now() - at < DISMISS_MS;
}

export default function AdBanner() {
  const [ad, setAd] = useState(null);
  const [closed, setClosed] = useState(recentlyDismissed);

  useEffect(() => {
    if (closed) return undefined;
    let alive = true;
    api
      .get('/ads/banner')
      .then(({ data }) => {
        if (alive) setAd(data.ad || null);
      })
      .catch(() => {
        // Sin banner si falla: es publicidad, no puede romper el feed.
      });
    return () => {
      alive = false;
    };
  }, [closed]);

  if (closed || !ad) return null;

  function dismiss() {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setClosed(true);
  }

  // El botón pasa por /r/:id: cuenta el clic, deja la cookie que atribuye el
  // registro al anuncio y desde ahí salta a la web del anunciante.
  function open() {
    window.open(`/r/${ad.id}`, '_blank', 'noopener,noreferrer');
  }

  return (
    <aside className="ad-banner" aria-label="Publicidad">
      <button type="button" className="ad-banner-close" onClick={dismiss} aria-label="Cerrar anuncio">
        ×
      </button>

      <video
        className="ad-banner-media"
        src={ad.videoUrl}
        muted
        loop
        autoPlay
        playsInline
        preload="metadata"
      />

      <div className="ad-banner-body">
        <span className="ad-banner-tag">Publicidad</span>
        <strong className="ad-banner-name">{ad.business.name}</strong>
        {ad.business.claim && <p className="ad-banner-claim">{ad.business.claim}</p>}
        {ad.business.url ? (
          <button type="button" className="ad-banner-cta" onClick={open}>
            {ad.business.cta}
          </button>
        ) : (
          <span className="ad-banner-cta is-static">{ad.business.cta}</span>
        )}
      </div>
    </aside>
  );
}
