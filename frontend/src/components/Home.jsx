import { useState } from 'react';
import Feed from './Feed';
import Wall from './Wall';
import { useCall } from '../contexts/CallContext';
import { shouldPauseFeed } from '../lib/sound';

// Inicio reúne las dos caras públicas de TAK TAK en un mismo sitio: el feed
// vertical de vídeos (lo primero, como en TikTok) y las publicaciones de Facetak.
//
// El selector flota sobre el vídeo en vez de empujarlo hacia abajo: el reel
// está medido para ocupar la pantalla entera y restarle altura lo descuadraría.
// Es el mismo recurso que usa TikTok con su "Para ti / Siguiendo".
//
// El feed no se desmonta al pasar a Publicaciones: se oculta y se pausa. Así el
// vídeo no se queda sonando por detrás y, al volver, cada uno está donde lo
// dejó en vez de recargarse desde arriba.
export default function Home({ tab: tabProp, onTabChange, ...props }) {
  // La pestana puede venir de fuera (App) para que "Facetak" abra Inicio en
  // Publicaciones; sin control externo, Home manda.
  const [ownTab, setOwnTab] = useState('videos');
  const tab = tabProp ?? ownTab;
  const setTab = (next) => {
    setOwnTab(next);
    onTabChange?.(next);
  };
  const showingPosts = tab === 'posts';
  // Durante una llamada el feed se pausa, como en TikTok: el vídeo de fondo
  // seguiría sonando y compitiendo con la voz de la llamada, y en el móvil los
  // botones de volumen acabarían regulando el vídeo en vez de la llamada.
  const { status } = useCall();
  // El feed se pausa por estar en Facetak o por haber una llamada en curso.
  const feedPaused = shouldPauseFeed(showingPosts, status);

  return (
    <div className="home">
      {/* Barra del feed: marca a la izquierda y el selector a la derecha, igual
          que en el diseño de referencia. Buscar y los avisos no están aquí: son
          los botones "Explorar" y "Avisos" de la barra de abajo. */}
      <header className="home-topbar">
        <div className="home-brand">
          <span className="home-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 5.6 5.2 3.2a1.4 1.4 0 0 1 0 2.4l-5.2 3.2a1.4 1.4 0 0 1-2.1-1.2V8.8a1.4 1.4 0 0 1 2.1-1.2Z" />
            </svg>
          </span>
          <span className="home-brand-name">TakTak</span>
        </div>
        <div className="home-switch" role="tablist" aria-label="Contenido de Inicio">
          <button
            type="button"
            role="tab"
            aria-selected={!showingPosts}
            className={`home-switch-btn ${!showingPosts ? 'active' : ''}`}
            onClick={() => setTab('videos')}
          >
            Para ti
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showingPosts}
            className={`home-switch-btn ${showingPosts ? 'active' : ''}`}
            onClick={() => setTab('posts')}
          >
            Publicaciones
          </button>
        </div>
      </header>

      <div className="home-pane" hidden={showingPosts}>
        <Feed {...props} paused={feedPaused} />
      </div>

      {showingPosts && (
        <div className="home-pane home-pane-posts">
          <Wall embedded onOpenProfile={props.onOpenProfile} onMessage={props.onMessage} />
        </div>
      )}
    </div>
  );
}
