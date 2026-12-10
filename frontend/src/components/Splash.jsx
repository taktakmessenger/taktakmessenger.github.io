import { useEffect } from 'react';

// Portada de TAK TAK. Es lo primero que se ve al abrir la app: el sello de
// marca, la T, la pepa del queso y el eslogan, con la entrada abajo. Tapa el
// hueco mientras AuthContext comprueba si la sesión guardada sigue viva.
//
// Quien manda en el tiempo es App: aquí solo se pinta, se avisa con `onEnter`
// cuando se toca el botón y se aplica el fundido cuando `fading` llega en
// true. El mismo dibujo existe también en el HTML (ver index.html), que se ve
// al instante y evita el destello blanco del primer pintado; aquí se retira
// ese duplicado en cuanto React monta.
export default function Splash({ fading = false, onEnter }) {
  useEffect(() => {
    document.getElementById('boot-splash')?.remove();
  }, []);

  return (
    <div className={`splash ${fading ? 'splash--hidden' : ''}`} aria-hidden={fading}>
      <header className="splash-head">
        <span className="splash-badge">TAKTAK OFICIAL</span>
      </header>

      <div className="splash-body">
        <div className="splash-logo">
          <img
            src="./taktak-app-icon.png"
            alt="TakTak"
            width="192"
            height="192"
            decoding="async"
          />
        </div>

        <div className="splash-avatar">
          <img
            src="./pepa-inicio.png"
            alt="La pepa del queso"
            width="96"
            height="96"
            decoding="async"
          />
        </div>

        <div className="splash-copy">
          <h1 className="splash-title">Somos la Pepa del Queso</h1>
          <p className="splash-subtitle">
            Vídeos, PokerTak en vivo, FaceTak y MarkeTak en un solo lugar.
          </p>
        </div>
      </div>

      <button type="button" className="splash-cta" onClick={onEnter}>
        Entrar a TakTak
      </button>
    </div>
  );
}
