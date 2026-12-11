// Reproducción de un vídeo de TAK TAK, compartida por el feed y el perfil.
//
// Prefiere la escalera HLS cuando el transcodificado de fondo ya la produjo y
// cae al fichero original si no existe: así un vídeo recién subido se ve al
// momento y uno ya optimizado se adapta al ancho de banda. hls.js pesa ~500 kB,
// así que se carga solo cuando el vídeo realmente lo necesita, no en el arranque.
//
// Devuelve un mando con dos acciones: `setLoading` enciende o apaga la descarga
// de segmentos y `destroy` suelta el reproductor. Sin `destroy`, cada vídeo que
// se deja atrás seguiría descargando.
//
// `setLoading` existe porque en un feed vertical se montan todas las tarjetas a
// la vez y hls.js, por su cuenta, empieza a bajar segmentos de todas: con veinte
// vídeos en la lista eso es ancho de banda tirado y arranques más lentos. El
// feed enciende solo la tarjeta visible y las dos siguientes.
export const PRELOAD_AHEAD = 2;

// Ventana de descarga alrededor de la tarjeta visible: la de atrás se mantiene
// caliente para que volver con el dedo no vuelva a empezar, y por delante se
// preparan las dos siguientes. Lo que queda fuera no descarga nada.
export function isWarm(index, activeIndex, ahead = PRELOAD_AHEAD) {
  if (index < 0 || activeIndex < 0) return false;
  return index >= activeIndex - 1 && index <= activeIndex + ahead;
}

const NOOP = { setLoading() {}, destroy() {} };

export function attachVideoSource(el, video, { autoLoad = true } = {}) {
  if (!el || !video) return NOOP;

  const source = video.hlsUrl || video.videoUrl;
  if (!source) return NOOP;

  // Un fichero suelto (mp4/webm) lo reproduce el navegador directamente. Aquí no
  // hay segmentos que encender o apagar: manda el atributo `preload` del
  // elemento, que el feed pone en `none` para las tarjetas lejanas.
  if (!source.endsWith('.m3u8')) {
    el.src = source;
    return NOOP;
  }

  let hls;
  let cancelled = false;
  // Se guarda aparte porque `setLoading` puede llegar antes que hls.js: el
  // import es asíncrono y el estado se aplica al crear el reproductor.
  let loading = autoLoad;
  // El manifiesto tampoco se pide hasta que la tarjeta entra en la ventana: con
  // cien vídeos montados, cien peticiones al arrancar no aportan nada.
  let attached = false;

  // La escalera HLS se pide por XHR/fetch, y eso la somete a CORS: si el bucket
  // no manda `Access-Control-Allow-Origin`, hls.js la ve bloqueada y el
  // reproductor se queda en negro. El fichero original, en cambio, lo carga el
  // propio `<video>`, que no necesita CORS. Caer a él deja el vídeo visible
  // (con peor calidad y sin adaptación) en vez de en negro.
  const fallbackToOriginal = () => {
    if (cancelled || !video.videoUrl) return;
    try {
      hls?.destroy();
    } catch {
      // El reproductor ya estaba roto; el original se pone igual.
    }
    hls = null;
    if (el.src !== video.videoUrl) el.src = video.videoUrl;
  };

  import('hls.js')
    .then(({ default: Hls }) => {
      if (cancelled) return;
      if (Hls.isSupported()) {
        // `autoStartLoad: false` deja el reproductor listo sin pedir nada: el
        // manifiesto y los segmentos salen cuando la tarjeta entra en la
        // ventana del feed.
        hls = new Hls({ enableWorker: true, autoStartLoad: false });
        // `fatal` cubre tanto un fallo de red (CORS, 404) como de parseo. Los
        // avisos no fatales los gestiona hls.js por su cuenta.
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data?.fatal) fallbackToOriginal();
        });
        // Con `autoStartLoad` apagado, hls.js no pide segmentos hasta que se lo
        // dicen; el manifiesto ya está pedido y aquí solo hay que dar la orden.
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (loading) hls.startLoad();
        });
        if (loading) start();
      } else if (el.canPlayType && el.canPlayType('application/vnd.apple.mpegurl')) {
        // Safari reproduce HLS de forma nativa, sin hls.js, y ahí la descarga la
        // gobierna el atributo `preload` del elemento.
        if (loading) el.src = source;
      } else {
        fallbackToOriginal();
      }
    })
    .catch(() => {
      // Si el reproductor no se puede cargar, el original sigue siendo visible.
      if (!cancelled) fallbackToOriginal();
    });

  // Primer encendido: aquí se pide el manifiesto. Los siguientes solo reanudan.
  function start() {
    if (!hls) return;
    if (!attached) {
      attached = true;
      hls.loadSource(source);
      hls.attachMedia(el);
      return;
    }
    hls.startLoad();
  }

  return {
    setLoading(enabled) {
      loading = enabled;
      if (!hls) return;
      if (enabled) start();
      else hls.stopLoad();
    },
    destroy() {
      cancelled = true;
      hls?.destroy();
      hls = null;
    },
  };
}
