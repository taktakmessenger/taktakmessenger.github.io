import { useEffect } from 'react';

// Portada de TAK TAK. Es lo primero que se ve al abrir la app y, cuando no hay
// sesión, también la entrada: el sello de marca, la T, la pepa del queso y el
// eslogan arriba, y debajo las formas de entrar (correo o teléfono, alta,
// recuperación y modo invitado). Con sesión solo es la pantalla de carga y el
// botón entra directo.
//
// Quien manda en el tiempo es App: aquí solo se pinta, se avisa con `onEnter`
// de lo que eligió el usuario ('login', 'register', 'register-phone', 'forgot',
// 'guest' o 'enter') y se aplica el fundido cuando `fading` llega en true. El
// mismo dibujo existe también en el HTML (ver index.html), que se ve al
// instante y evita el destello blanco del primer pintado; aquí se retira ese
// duplicado en cuanto React monta.
export default function Splash({ fading = false, hasSession = false, onEnter }) {
  useEffect(() => {
    document.getElementById('boot-splash')?.remove();
  }, []);

  return (
    <div
      className={`splash ${hasSession ? '' : 'splash--landing'} ${
        fading ? 'splash--hidden' : ''
      }`}
      aria-hidden={fading}
    >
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

      {hasSession ? (
        <button type="button" className="splash-cta" onClick={() => onEnter('enter')}>
          Entrar a TakTak
        </button>
      ) : (
        <div className="splash-access">
          <button type="button" className="splash-cta" onClick={() => onEnter('login')}>
            Entrar con correo o teléfono
          </button>

          <div className="splash-access-row">
            <button
              type="button"
              className="splash-cta splash-cta--ghost"
              onClick={() => onEnter('register')}
            >
              Crear cuenta
            </button>
            <button
              type="button"
              className="splash-cta splash-cta--ghost"
              onClick={() => onEnter('register-phone')}
            >
              Con teléfono
            </button>
          </div>

          <div className="splash-access-links">
            <button type="button" className="splash-link" onClick={() => onEnter('forgot')}>
              ¿Olvidaste tu contraseña?
            </button>
            <button type="button" className="splash-link" onClick={() => onEnter('guest')}>
              Explorar sin cuenta
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
