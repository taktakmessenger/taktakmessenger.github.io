import { useCallback, useEffect, useState } from 'react';
import {
  pingServer,
  waitForServer,
  SERVER_WAKING_MESSAGE,
  SERVER_DOWN_MESSAGE,
  SERVER_OFFLINE_MESSAGE,
} from '../lib/wake';

// Pantalla de espera para el arranque en frío de Render.
//
// Si el servidor está despierto, la primera pregunta contesta en milisegundos y
// no se pinta nada: la app entra directa, como siempre. Solo cuando no contesta
// se enseña esta espera, con un texto que explica qué pasa en vez de pedir al
// usuario que revise su red. Si el móvil no tiene red, se dice eso mismo y se
// reintenta solo al volver la cobertura.
export default function ServerWakeGate({ children }) {
  const [state, setState] = useState('checking');
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setState('checking');
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    const onOffline = () => setState('offline');
    window.addEventListener('offline', onOffline);
    return () => window.removeEventListener('offline', onOffline);
  }, []);

  useEffect(() => {
    const onOnline = () => retry();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [retry]);

  useEffect(() => {
    let alive = true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState('offline');
      return undefined;
    }
    (async () => {
      if (await pingServer()) {
        if (alive) setState('ready');
        return;
      }
      const ready = await waitForServer({
        onState: (next) => {
          if (alive && next === 'waking') setState('waking');
        },
      });
      if (alive) setState(ready ? 'ready' : 'timeout');
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (state === 'checking' || state === 'ready') return children;

  return (
    <div className="wake-gate" role="status" aria-live="polite">
      <div className="wake-card">
        {state === 'waking' && (
          <>
            <span className="wake-spinner" aria-hidden="true" />
            <p className="wake-title">Iniciando el servidor</p>
            <p className="wake-text">{SERVER_WAKING_MESSAGE}</p>
          </>
        )}
        {state === 'offline' && (
          <>
            <p className="wake-title">Sin conexión</p>
            <p className="wake-text">{SERVER_OFFLINE_MESSAGE}</p>
            <button type="button" className="btn-primary" onClick={retry}>
              Reintentar
            </button>
          </>
        )}
        {state === 'timeout' && (
          <>
            <p className="wake-title">No hay respuesta</p>
            <p className="wake-text">{SERVER_DOWN_MESSAGE}</p>
            <button type="button" className="btn-primary" onClick={retry}>
              Reintentar
            </button>
          </>
        )}
      </div>
    </div>
  );
}
