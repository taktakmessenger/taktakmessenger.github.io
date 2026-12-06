import { useEffect, useState } from 'react';

const DISMISS_KEY = 'taktak:instalar-descartado';
const QUIET_MS = 7 * 24 * 60 * 60 * 1000;

function yaInstalada() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.navigator.standalone === true
  );
}

/* Barra para instalar la app. Android (Chrome) lanza `beforeinstallprompt`; se
 * guarda el evento y se dispara al pulsar "Instalar". En iPhone/iPad ese evento
 * no existe: Safari solo instala desde el menú Compartir, así que se explica. */
export default function InstallApp() {
  const [prompt, setPrompt] = useState(null);
  const [visible, setVisible] = useState(false);
  const [esIOS, setEsIOS] = useState(false);

  useEffect(() => {
    if (yaInstalada()) return;
    if (Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < QUIET_MS) return;

    const alPoderInstalar = (event) => {
      event.preventDefault();
      setPrompt(event);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', alPoderInstalar);

    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) {
      setEsIOS(true);
      setVisible(true);
    }

    return () => window.removeEventListener('beforeinstallprompt', alPoderInstalar);
  }, []);

  function cerrar() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  }

  async function instalar() {
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice;
    cerrar();
  }

  if (!visible) return null;

  return (
    <div className="install-bar" role="dialog" aria-label="Instalar TAK TAK">
      <img src="/icon-192.png" alt="" width="40" height="40" className="install-icon" />
      <div className="install-text">
        <strong>Instala TAK TAK</strong>
        <span>
          {esIOS
            ? 'Compartir → Añadir a pantalla de inicio'
            : 'Pantalla completa, sin barra del navegador'}
        </span>
      </div>
      {!esIOS && (
        <button type="button" className="install-cta" onClick={instalar}>
          Instalar
        </button>
      )}
      <button type="button" className="install-close" onClick={cerrar} aria-label="Ahora no">
        ×
      </button>
    </div>
  );
}
