// Despertar al servidor de Render.
//
// El servicio gratuito se duerme a los 15 minutos sin tráfico y la primera
// visita después espera hasta un minuto a que arranque. Mientras arranca, las
// peticiones no reciben respuesta, y la app lo contaba como "no hay conexión con
// el servidor: comprueba tu red", que manda al usuario a revisar algo que no
// tiene nada que ver. Aquí se pregunta por `/health` —público y sin caché— y se
// espera con paciencia a que conteste.

export const SERVER_WAKING_MESSAGE =
  'La primera visita del día tarda hasta un minuto. No cierres la app: entra sola en cuanto arranque.';

export const SERVER_OFFLINE_MESSAGE =
  'Estás sin conexión. Comprueba tu red e inténtalo de nuevo.';

export const SERVER_DOWN_MESSAGE =
  'El servidor de TAK TAK no responde. Vuelve a intentarlo en un momento.';

const HEALTH_URL = '/health';

// Una sola pregunta, con tope de tiempo: si el servidor está despierto contesta
// en milisegundos y no hay nada que esperar.
export async function pingServer({ url = HEALTH_URL, timeoutMs = 2500, fetchImpl = fetch } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Espera a que el servidor conteste. `onState` avisa de 'waking' en cuanto la
// primera pregunta falla y de 'ready' o 'timeout' al terminar, que es lo que
// necesita la pantalla de espera para no quedarse muda.
export async function waitForServer({
  url = HEALTH_URL,
  maxMs = 120000,
  intervalMs = 2500,
  onState,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
} = {}) {
  const deadline = now() + maxMs;
  let announced = false;
  while (now() < deadline) {
    if (await pingServer({ url, fetchImpl })) {
      onState?.('ready');
      return true;
    }
    if (!announced) {
      announced = true;
      onState?.('waking');
    }
    await sleep(intervalMs);
  }
  onState?.('timeout');
  return false;
}
