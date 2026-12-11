const createApp = require('./app');
const db = require('./config/db');
const env = require('./config/env');
const { seedGifts } = require('./services/giftService');
const { seedSounds } = require('./services/soundCatalog');
const { initLiveSockets } = require('./services/liveSockets');
const sfu = require('./services/sfuService');
const manualPaymentService = require('./services/manualPaymentService');
const transcodeQueue = require('./services/transcodeQueueService');
const pokerEscrow = require('./services/pokerEscrow');

/**
 * Revisa los pagos manuales pendientes cada pocos minutos.
 *
 * Solo actúa si el operador encendió `MANUAL_AUTO_APPROVE` y hay un asistente
 * configurado; si no, `autoApprovePending` no hace nada y el panel manual sigue
 * siendo el único camino. Va dentro del proceso web y no como servicio aparte
 * porque una revisión cada pocos minutos no justifica consumir horas de
 * instancia en Render.
 */
function startManualReviewScheduler() {
  const intervalMs = 3 * 60 * 1000;
  const tick = () =>
    manualPaymentService
      .autoApprovePending({ limit: 20 })
      .then(({ approved, skipped }) => {
        if (approved > 0) {
          console.log(`[ASISTENTE] ${approved} pagos aprobados automáticamente, ${skipped} en revisión`);
        }
      })
      .catch((error) => console.warn(`[ASISTENTE] Revisión fallida: ${error.message}`));

  const timer = setInterval(tick, intervalMs);
  // No mantiene vivo el proceso por sí solo: el servidor HTTP ya lo hace.
  timer.unref?.();
}

async function main() {
  const app = createApp();

  // El puerto se abre antes de tener base de datos, a propósito. El health check
  // del despliegue mide que el proceso esté en pie, y Mongo puede ser un servicio
  // externo que todavía no acepta conexiones. Conectar primero y morir si falla
  // dejaba el despliegue caído en bucle y sin puerto que comprobar; así la API
  // arranca, responde y se conecta sola en cuanto el servidor aparezca.
  // 0.0.0.0 explícito: el proxy de Render entra desde fuera del contenedor y
  // un bind a 127.0.0.1 dejaría el servicio inaccesible.
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`🚀 TAK TAK API corriendo en puerto ${env.port}`);
  });

  // Subir desde el móvil tarda: con el tope por defecto de Node (5 min para
  // recibir la petición) una subida lenta se cortaba a mitad y el navegador lo
  // contaba como "sin conexión". 15 minutos cubren un vídeo de 200 MB en 3G.
  server.requestTimeout = 15 * 60 * 1000;
  server.headersTimeout = 2 * 60 * 1000;

  // Live chat/gift transport. Uses the same HTTP server and port.
  initLiveSockets(server);
  console.log('📡 Sockets en vivo activos');

  db.connectWithRetry({
    onError: (error, attempt) =>
      console.warn(
        `[db] sin conexión (intento ${attempt}): ${error.message}. Reintento en 5 s`
      ),
  })
    .then(async (connected) => {
      if (!connected) return;
      console.log('✅ Conectado a MongoDB');

      // The gift catalogue is required for server-side pricing; without it every
      // gift sent by name would be rejected.
      const seeded = await seedGifts();
      if (seeded > 0) console.log(`🎁 Catálogo de regalos: ${seeded} nuevos`);

      // Música CC0 para los vídeos: sin catálogo, la pantalla de creación no
      // tendría nada que ofrecer y la función quedaría muerta.
      const seededSounds = await seedSounds();
      if (seededSounds > 0) console.log(`🎵 Catálogo de música: ${seededSounds} nuevas`);

      // Un transcode vive en memoria: si el proceso se reinició (por ejemplo,
      // `oomKilled` a mitad de una conversión) el vídeo quedó marcado
      // `processing` para siempre. Se desatasca para que se pueda reintentar.
      await transcodeQueue.recoverStuck().catch(() => {});

      // Las fichas de POKERTAK son dinero ya cobrado: si el proceso murió con una
      // mesa abierta, se devuelve lo que quedó en el tapete antes de aceptar
      // jugadores nuevos.
      await pokerEscrow.recoverOrphanTables().catch((err) =>
        console.warn('[poker] no se pudieron devolver las mesas huérfanas:', err.message)
      );

      startManualReviewScheduler();
    })
    .catch((err) => console.error('[db] fallo al preparar la base de datos:', err.message));

  // El SFU se arranca en segundo plano, sin bloquear el servidor: si tarda (o
  // falla), la API ya está sirviendo y las salas de voz caen a malla hasta que
  // esté listo. Bloquear aquí retrasaría el arranque por una función opcional.
  sfu.ensureStarted().catch(() => {});

  const shutdown = async (signal) => {
    console.log(`\n${signal} recibido, cerrando...`);
    // Cierra los workers del SFU (procesos hijos) antes de salir, para no
    // dejarlos huérfanos ocupando los puertos de media.
    await sfu.shutdown().catch(() => {});
    server.close(async () => {
      await db.disconnect();
      process.exit(0);
    });
    // Do not hang forever if connections refuse to drain.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fallo al iniciar TAK TAK API:', err);
  process.exit(1);
});
