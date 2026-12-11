# AGENTS.md

Guía para agentes que trabajen en este repositorio.

## Resumen

TAK TAK: plataforma de video con economía de tokens TTC.
- `backend/` — API Express + Mongoose (CommonJS).
- `frontend/` — React 18 + Vite (ESM, JSX).

## Comandos

```bash
# Recuperación tras reinicio del contenedor (síntoma: 502 Bad Gateway).
# Arranca Docker, levanta la pila, comprueba la URL pública y el vigilante.
# Idempotente. Preferir esto a `dev-up.sh` cuando Docker también se ha caído:
# dev-up.sh no arranca el daemon de forma fiable y parece colgado.
bash scripts/revive.sh

# Pila completa (Docker + MongoDB + web + API). Idempotente, y arranca además
# el vigilante. Por defecto sirve todo desde un solo proceso (SERVE_MODE=single).
bash scripts/dev-up.sh
bash scripts/dev-down.sh

# Con recarga en caliente del frontend (dos procesos + proxy de Vite)
SERVE_MODE=split bash scripts/dev-up.sh

# Vigilante suelto (dev-up ya lo enciende solo; guarda contra duplicados)
setsid bash scripts/dev-watch.sh > /tmp/taktak-watch.log 2>&1 < /dev/null &

# Backend
cd backend && npm install
npm run dev                                  # servidor con watch
TEST_MONGODB_URI=mongodb://localhost:27017/taktak_test npm test

# Frontend
cd frontend && npm install
npm run dev
npm run build

# Base de datos (replica set de un nodo, necesario para transacciones)
docker run -d --name taktak-mongo -p 27017:27017 mongo:6 mongod --replSet rs0 --bind_ip_all
docker exec taktak-mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
```

### Notas del entorno (contenedor de desarrollo)

- El usuario **no** pertenece al grupo `docker`: hay que usar `sudo docker`.
  `scripts/dev-up.sh` detecta esto solo y guarda el comando en `$DOCKER`.
- **No hay `ss`, `lsof` ni `fuser`** en el contenedor. Para saber si algo está
  vivo, usa `curl` contra el endpoint o `pgrep -f <patrón>`. `scripts/dev-down.sh`
  se apoya en pidfiles (`.run/`) con `pgrep` como respaldo.
- Arrancar un proceso con `nohup ... &` dentro de un script que luego termina
  deja el pipe de salida abierto y la terminal se queda colgada. Lanza el script
  con `setsid ... < /dev/null > log 2>&1 &` o usa `scripts/dev-up.sh`.
- **El token de GitHub de la sesión puede ser de solo lectura.** Si `git push`
  devuelve 403 (`Resource not accessible by personal access token`) y crear una
  rama por API también, no es la rama protegida: es el alcance del token. Para
  desplegar hace falta un PAT con *Contents: read and write*.

## Convenciones

- Backend en CommonJS; frontend en ESM con componentes `.jsx`.
- **Estilos:** los tokens de marca están en `frontend/src/styles/index.css`
  (paleta neón: `--pink`, `--primary`, `--accent`, `--glow-*`) y la maquetación
  en `App.css`. Al tocar estilos, **conserva los nombres de clase**: los
  componentes los usan y no hay comprobación automática de que existan. Si
  añades una clase nueva en un componente, añade también su regla.
- Mensajes de error de la API en español, con la forma `{ error: string }`.
  Los errores de validación añaden `{ details: [{ field, message }] }`.
- Todo endpoint que reciba datos pasa por reglas de `express-validator` +
  middleware `validate`.
- Los handlers async se envuelven en `asyncHandler` para que los rechazos
  lleguen al manejador de errores.
- Los componentes de React usan el cliente `api` (`src/api/client.js`), que ya
  inyecta el token y normaliza los errores.
- **Un concepto, un nombre visible.** La monetización es solo por regalos: no hay
  minería ni emisión automática de Diamantes, así que nadie cobra dos veces por
  el mismo engagement. La sub-comunidad privada se llama **TAK Creators** en la
  UI, pero internamente sigue siendo `squads` (modelo, ruta `/api/squads`,
  componente `Squads.jsx`); no renombres esos identificadores sin migración.
- **Dos colores base: violeta y turquesa.** La identidad visual de TAK TAK son
  el violeta (`--primary` `#b04bfb`) y el turquesa (`--turquoise` `#00f7d4`).
  El turquesa se usa en lo que hay que leer de un vistazo (precios, ticks de
  leído, estados activos, títulos de sección); el violeta, en superficies y
  cabeceras. No introduzcas un tercer color de marca: el violeta claro
  (`--pink` `#c084fc`) es solo la variante luminosa del violeta para degradados,
  el "me gusta" y los corazones. Nada de rojo de marca (se parecía a TikTok):
  el rojo queda reservado a `--danger` para errores y acciones destructivas.
- **Cada sección imita a su referente sin perder la paleta.** Feed≈TikTok
  (avatar circular con "+", acciones en discos sin caja, disco de audio
  girando), Facetak≈Facebook (barra de acciones con icono+etiqueta y
  separadores, comentario en píldora), Marketak≈marketplace (tarjeta que se
  eleva, precio grande, vendido con velo), WhaTaka≈WhatsApp (burbujas con
  colita, ticks turquesa, cabecera en degradado violeta), Ajustes≈TikTok
  (filas altas con chevron atenuado). Mantén los nombres de clase existentes:
  los e2e los usan como selectores.

## Reglas importantes

- **Nada de emoji como icono de interfaz.** Todo icono sale de
  `frontend/src/components/icons.jsx` (SVG con `stroke="currentColor"`). El
  emoji lo dibuja cada sistema a su manera y en los equipos sin fuente de emoji
  aparece un cuadro vacío: pasaba en la barra superior, en TAK Creators, en los
  avisos de actividad, en el vestíbulo del póker y en el directo. El texto que
  escribe la gente sí puede llevarlos.
- **44 px de área táctil como mínimo.** La app se usa con el dedo en un móvil de
  390 px. Los botones base (`.btn-primary`, `.btn-ghost`, …) llevan
  `min-height: 44px` y los que solo tienen icono, `min-width: 44px`. Si algo se
  tiene que ver pequeño (el "+" de seguir del reel mide 20 px), se agranda el
  área con un `::after` en vez de agrandar el dibujo.
- **Enlace compartible de un creator:** `/?creator=<slug>` abre TAK Creators y
  entra directo en ese creator (el botón de compartir del directo lo genera).
  Si añades otra pantalla enlazable, hazlo por `?view=` o `?<algo>=` en
  `App.jsx`, que ya lee esos parámetros una sola vez al arrancar.

- **Toda ruta nueva debe montarse en `app.js`.** Cuatro módulos completos
  (`feed`, `analytics`, `gifts`, `sounds`) vivieron meses con tests en verde y
  respondiendo 404, porque `app.js` no los registraba. Si añades un fichero a
  `src/routes/`, añádelo también a `createApp()`. El test "the previously
  orphaned routes are mounted" cubre esta regresión.
- **Un `$inc` de contador necesita una condición de idempotencia.** El endpoint
  de likes decía ser idempotente pero incrementaba sin filtro, y un doble clic
  inflaba el contador con el que el feed rankea. Usa `likedBy` con
  `findOneAndUpdate({ _id, likedBy: { $ne: userId } }, { $addToSet, $inc })` y
  trata el no-match como "quitar el like".
- **`fs.access` no busca en el PATH.** `fs.access('ffmpeg')` resuelve relativo
  al cwd y fallaba siempre, dejando el HLS muerto en silencio. Para un binario
  por nombre usa `execFile(binary, ['-version'])`; `path.isAbsolute` sí vale con
  `fs.access`.
- **El ranking del feed vive en `rankingService.js`, no en Mongo.** Necesita
  compresión logarítmica, decaimiento exponencial y tope por creador, que el
  pipeline de agregación no expresa de forma legible. Además, así la misma
  fórmula que prueban los tests es la que se ejecuta. La consulta de Mongo solo
  pre-filtra y ordena el conjunto de candidatos; no reimplementa el modelo.
- **Un tope por creador no puede "rellenarse desde el sobrante".** Si al llegar
  al límite se completa la página con los videos descartados, el tope deja de
  existir: una cuenta vuelve a ocupar todo. Una página corta es correcta; una
  página de un solo creador no lo es.
- **Toda métrica de ranking se comprime con `log1p`.** Con suma lineal, un solo
  video con un millón de vistas aplasta a todos los demás candidatos y el feed
  se congela en el pasado.
- **Las señales negativas son parte del recomendador.** "No me interesa" y
  "ocultar creador" deben excluir en la recuperación (`$nin`), no solo bajar el
  puntaje. Si solo bajan el score, el contenido silenciado sigue apareciendo.
- **En la nube el host público debe estar en `allowedHosts`.** Vite 5 rechaza
  cualquier cabecera `Host` que no reconozca (protección contra DNS rebinding).
  Si la app se sirve detrás de un proxy en un dominio público, la respuesta es
  `403 Blocked request. This host is not allowed.` y la página parece "en
  blanco". `vite.config.js` permite `*.prod-runtime.all-hands.dev` por defecto y
  acepta más hosts con `VITE_ALLOWED_HOSTS=a.com,b.com`. El puerto sale de
  `PORT` (por defecto 3000), para poder usar el 12000 del contenedor.
- **El build usa `base: './'`.** Los assets deben ser relativos para que el
  bundle funcione servido desde una subruta o abierto desde disco, no solo
  desde la raíz del dominio. Con rutas absolutas (`/assets/...`) los ficheros
  dan 404 y la página queda en blanco.
- **`localStorage` se lee con `try/catch`.** Un `taktak_user` corrupto hacía
  que `JSON.parse` lanzara dentro de `useState`; sin error boundary React
  desmonta el árbol y la pantalla queda vacía. `AuthContext` descarta el valor
  inválido, y `ErrorBoundary` (en `main.jsx`) muestra el error en lugar de un
  blanco silencioso.
- **El dinero (TTC) solo se mueve con actualizaciones atómicas.** Nunca hagas
  `read -> check in JS -> save` sobre `wallet`: usa `$inc` con condición
  (`findOneAndUpdate({ _id, 'wallet.ttcC': { $gte: amount } }, { $inc: ... })`).
  El test "concurrent gifts cannot overdraw the balance" cubre esta regresión.
  Con dos cubos, `debitSpendable` lee ambos, calcula el reparto y aplica un
  `$gte` **por cada cubo que toca**, reintentando si otro regalo se adelantó.
  Añade la condición solo al cubo que se gasta: un documento sin `bonusC` no
  debe dejar de coincidir.
- **Hay tres cubos, y la frontera entre ellos es la que impide acuñar dinero.**
  - `wallet.ttcC` (Monedas compradas): solo entra por compra real. Al regalar,
    produce Diamantes retirables.
  - `wallet.bonusC` (Monedas de regalo): bono de bienvenida y créditos de admin.
    Se gasta en regalos, pero al regalar produce **más `bonusC`**, nunca `ttcR`.
  - `wallet.ttcR` (Diamantes): lo único retirable.
  El bono de bienvenida es `bonusC`, no `ttcC`. Antes eran 100 `ttcC` gratis por
  cuenta: con N cuentas gratis regalando a una sola, esa cuenta retiraba dinero
  real que la plataforma nunca recibió (100 cuentas = ~$300). El bucle cerrado lo
  corta: el bono solo puede recircular como bono. El test
  "a cash-out from a pure bonus loop yields nothing" lo fija.
- **Lo comprado se gasta antes que el bono.** Un usuario que paga no debe ver su
  regalo degradado a no-retirable para el creador solo porque aún le quedaba
  bono. `debitSpendable` gasta `ttcC` primero y `bonusC` después; como una cuenta
  gratis no tiene `ttcC`, sus regalos son siempre de bono.
- **Un regalo se clasifica por cómo se pagó, no por el resultado.**
  `Transaction.type` es `gift`/`platform` si el emisor usó monedas compradas, y
  `gift_bonus`/`platform_bonus` si usó bono. `getPlatformEarnings` solo suma
  `platform`: el corte de un regalo de bono no es dinero que nadie pagó, y
  contarlo inflaría los ingresos y el NAV. Un regalo pagado de 1 moneda que
  redondea a 0 Diamantes sigue siendo `gift`.
- **Los créditos de admin van a `bonusC` por defecto** y dejan un asiento
  `type: 'bonus'`. Es el único punto que puede acuñar saldo: por defecto no debe
  crear dinero retirable, y nunca debe moverse sin registro.
- **Transacciones:** `walletService` detecta si el servidor soporta
  transacciones (replica set) antes de usarlas. No vuelvas a intentar
  `withTransaction` con un `catch` de fallback: en un servidor standalone las
  escrituras se aplican *antes* de lanzar el error y el fallback duplicaría la
  operación. Dos detalles que ya rompieron el flujo de regalos:
  - `Transaction.create([...], { session })` con **varios** documentos exige
    `ordered: true`; sin él Mongoose lanza y todo regalo devuelve 500.
  - El crédito al creador debe ir **dentro** de la sesión
    (`creditWithdrawable(id, amount, session)`). Si se ejecuta fuera, el creador
    cobra aunque el asiento contable falle y se crean tokens de la nada.
- **Nunca** pongas un `JWT_SECRET` por defecto que se use en producción; `env.js`
  falla a propósito si falta.
- Las rutas `/api/admin/*` requieren `auth` + `requireAdmin`.
- **El reparto de ingresos es 60/40 y debe sumar 1.** `CREATOR_SHARE` y
  `PLATFORM_SHARE` se validan al arrancar; un desajuste crearía o destruiría
  tokens. El share del creador se redondea hacia abajo (`Math.floor`) porque los
  Diamantes son enteros, y el resto va a la plataforma para que ambos lados
  sumen siempre el importe debitado.
- El corte de plataforma se registra como `Transaction` con
  `type: 'platform'`. No lo omitas: sin ese asiento los ingresos de la casa no
  son auditables.
- **Ningún paquete puede vender el TTC por debajo de `TTC_USD_RATE`** (hoy
  $0,01). Ese es el suelo, y es la tasa de retiro entera, no
  `CREATOR_SHARE × TTC_USD_RATE`: el regalo solo paga el 60%, pero el retiro
  paga el 100%, y es el retiro el que marca el techo del desembolso. Por debajo
  de esa cifra, comprar monedas, convertirlas a Diamantes y retirar daría
  beneficio, y el NAV —base del precio de la acción— se iría a cero con el uso.
  `assertPackagesCoverPayout()` lo comprueba al arrancar y aborta con el
  paquete culpable. Si bajas `TTC_USD_RATE`, revisa los precios a la vez.
- El vocabulario de cara al usuario es **Monedas (`coins`)** y **Diamantes
  (`diamonds`)**; `ttcC`/`ttcR` son los nombres internos. Mantén ambos en las
  respuestas. El saldo gastable total se expone como `spendable`
  (`coins + bonusCoins`): la UI debe usarlo para habilitar regalos, porque un
  usuario nuevo con bono no tiene `coins` pero sí puede regalar.
- Los `joinCode` de TAK Creators (internamente `squads`) nunca se devuelven al cliente.
- **Cambiar de pestaña no debe cambiar de vista.** En `AuthForm`, las pestañas
  Correo/Teléfono llamaban a `reset('login')`, que además de limpiar el estado
  hacía `setView('login')`. Estando en registro, pulsar "Teléfono" devolvía al
  login y el formulario de teléfono de registro quedaba en blanco. Para cambiar
  solo de proveedor usa `switchTab`, que preserva la vista. El mismo formulario
  sirve a login y registro: muestra usuario/contraseña cuando `view === 'register'`
  y los omite en login (el backend reutiliza la cuenta existente).

## Tests

- `node:test` + `supertest`, contra MongoDB real.
- Los ficheros de test comparten una base de datos y la vacían en
  `beforeEach`, por eso se ejecutan en serie (`--test-concurrency=1`). Si
  añades un fichero nuevo, mantén la convención `test/*.test.js`.
- Los e2e de navegador (`frontend/test/e2e-*.mjs`, `scripts/e2e-*.js`) traen
  puertos por defecto que no son los del entorno: pásales
  `E2E_BASE_URL=http://127.0.0.1:12000` y, los que llaman a la API,
  `API=http://127.0.0.1:12000/api`. Sin eso fallan con `ECONNREFUSED`.
- El registro tiene un límite de 20 por IP cada 15 min (`routes/auth.js`). Tras
  varias tandas de e2e se agota y los tests fallan con "Demasiados intentos";
  reiniciar el backend lo limpia (el contador es en memoria).

## Identidad de usuario en el frontend

- El mismo usuario llega con formas distintas según el endpoint: `/users/me`
  devuelve el documento con `_id`, mientras que los mensajes y el feed traen
  `id`. Comparar `user.id` a secas deja `undefined` y rompe cosas silenciosas:
  la copia optimista del chat no se empareja (el mensaje sale duplicado) y las
  burbujas no se alinean por lado. Normaliza siempre con un helper que pruebe
  `_id ?? id` antes de comparar.

## Mensajería en tiempo real

- El fan-out vive en `services/liveSockets.js` (`broadcastMessage`) y lo llaman
  tanto el handler de socket como la ruta REST. Si añades otra vía de envío,
  difunde desde ahí: el frontend solo pinta lo que llega por `chat:message`.
- En el hilo (`Messages.jsx`), el efecto que se suscribe a `chat:message` **no**
  debe depender de `messages.length`. Si depende, cada mensaje nuevo deshace y
  rehace la suscripción y el evento que la provocó puede caer en ese hueco.
- Un mismo mensaje llega por dos vías (eco del socket y respuesta del POST) más
  la copia optimista local. Usa `mergeMessage` para deduplicar por id y retirar
  la copia pendiente; dos hijos con la misma `key` descuadran el hilo.

### Recibos, presencia y "escribiendo…" (estilo WhatsApp)

- El estado del mensaje **se deriva, no se guarda**: `serializeMessage` lo calcula
  a partir de `deliveredTo` y `readTo` (listas de ids, no booleanos, para que
  sirvan también en grupos). Nunca se escribe un campo `status` en la base.
- `deliveredTo` se marca en `broadcastMessage` **solo si el destinatario tiene
  algún socket abierto** (`fetchSockets`). Emitir a una sala vacía no entrega
  nada, así que darlo por hecho pintaría un ✓✓ falso.
- La presencia en vivo es un **contador de sockets por usuario** (`onlineSockets`
  en `liveSockets.js`), no un booleano: varias pestañas del mismo usuario no
  deben marcar "desconectado" al cerrar una. Al irse el último socket se guarda
  `lastSeenAt` en el usuario y se avisa por `chat:presence` a quienes comparten
  conversación (no a todo el mundo: la presencia es dato de contactos).
- `chat:typing` es efímero y solo se reenvía al hilo (`socket.to(room)`, no
  `io.to`), previa comprobación de que el emisor es participante. En el cliente se
  espacia a un evento cada 2,5 s: sin ese freno, teclear una frase dispararía
  decenas de eventos por socket.
- El doble tick azul se pinta con la clase `.ticks.read` y el **turquesa de la
  marca** (`--accent`), no con el azul de WhatsApp.

## Llamadas de voz y vídeo

- El audio y el vídeo van de peer a peer por WebRTC; el servidor solo retransmite
  la señalización (`call:invite`, `call:offer`, `call:answer`, `call:ice`,
  `call:accept`, `call:reject`, `call:end`). Con solo STUN configurado, una
  llamada funciona en la misma red pero se corta detrás de NAT estricto: para eso
  hace falta un TURN. Se configura **en el backend** (no en el frontend) con
  `TURN_URL` (varias separadas por coma), `TURN_USERNAME` y `TURN_CREDENTIAL`, o
  con `ICE_SERVERS_JSON` para el array completo. El cliente los pide a
  `GET /api/calls/ice` (con sesión) y avisa con `hasTurn` cuando no hay ninguno.
- El historial de llamadas reutiliza el hilo de mensajes. Una llamada es un
  `Message` con `kind: 'call'` y un subdocumento `call` (`kind`, `status`,
  `durationSeconds`). Así comparte orden, no leídos y paginación con el texto sin
  código extra. `text` es opcional cuando `kind === 'call'`.
- Solo **quien inicia** la llamada escribe la entrada del hilo (`isCallerRef` en
  `CallContext`). Si escribieran los dos, cada llamada aparecería duplicada, ya
  que el hilo es compartido. El receptor nunca registra nada. La marca se pone
  **después** de conseguir el micrófono/cámara: si el usuario deniega el permiso,
  nunca hubo llamada y no debe quedar una "perdida" en el historial.
- Todo final de llamada pasa por `finalize`, el único punto que cierra la
  conexión y registra el resultado. Lo llaman colgar, rechazar, el fin remoto y
  el temporizador de timbrado (45 s sin respuesta = `missed`). `loggedRef` evita
  un doble registro y se rearma en `cleanup` para la siguiente llamada.
- La duración cuenta desde `activeSinceRef`, que se fija al quedar activa (el
  receptor en `acceptCall`, el llamante al recibir `call:answer`). El servidor
  fuerza a 0 la duración de cualquier llamada no contestada.
- El endpoint es `POST /api/messages/calls` con `peerId`, `status`
  (`answered|missed|declined|cancelled|unreachable`), `kind` y
  `durationSeconds`. Se identifica por `peerId` porque la llamada puede no tener
  hilo previo; el servidor lo crea. El estado lo reporta el cliente: es historial,
  no una fuente de verdad para facturación.

### Llamar a teléfonos que NO tienen TAK TAK

Un número sin la app **no puede recibir una videollamada WebRTC**: no hay dónde
entregarle la invitación, igual que no se puede videollamar por WhatsApp a quien
no tiene WhatsApp. No es un fallo que se arregle con código. Lo que sí existe:

- **`tel:` (marcador del sistema)**, el camino por defecto y sin coste. En un
  móvil abre la app de teléfono y marca de verdad. Es lo que se ofrece cuando no
  hay proveedor de voz (`voice: false` en `/api/auth/providers`).
- **Twilio Voice**, para llamar también desde escritorio. El navegador pide un
  token de acceso a `POST /api/calls/token`, se registra como cliente de Twilio y
  marca; Twilio pide el TwiML a `POST /api/calls/twiml`, que conecta la pata del
  navegador con el número. El SDK (`@twilio/voice-sdk`) se carga con
  `import()` dinámico: pesa 181 kB y solo se descarga si de verdad se llama.
- **`POST /api/calls/invite`** manda un SMS con un enlace para instalar la app.
  Es la única forma de que ese número acabe pudiendo recibir vídeo.

Detalles que cuesta descubrir:

- El endpoint de TwiML **no puede llevar sesión** (lo llama Twilio, no el
  navegador), así que se protege con la firma `X-Twilio-Signature` en HMAC-SHA1.
  Sin esa comprobación, cualquiera podría marcar números de tarificación especial
  a costa de la cuenta.
- La URL que se firma es la de `APP_URL`, **no** la reconstruida del `Host`: con
  un proxy por medio el protocolo no coincide y la firma nunca valida.
- El token de voz se firma a mano con `jsonwebtoken` (ya está en el proyecto) en
  vez de añadir el SDK de Node solo para eso. Twilio exige el header
  `cty: 'twilio-fpa;v=1'`; sin él el SDK lo rechaza con un error poco claro.
- El token de acceso necesita **API Key + secreto + TwiML App SID**, no solo el
  auth token. `voiceService.isConfigured()` exige los cuatro.
- `navigator.contacts` solo existe en algunos navegadores móviles y **no tiene
  permiso permanente**: cada `select()` abre el selector del sistema y exige un
  gesto del usuario, que vuelve a elegir qué comparte (Chrome y MDN lo dicen:
  el acceso es por uso). Por eso **no se puede leer la agenda "sola"** desde la
  web. Lo que hace la app: la primera vez se pulsa «Importar»; los contactos
  compartidos se cachean (`taktak_contacts_cache`) y **aparecen solos** al abrir
  el marcador; el botón pasa a «Actualizar» para traer cambios recientes (con su
  gesto). La lógica pura está en `frontend/src/lib/contacts.js` con tests en
  `test/contacts.test.js`: `flattenContacts` aplana a una fila por teléfono y
  `mergeContacts` fusiona con los manuales sin duplicar. El e2e
  `test/e2e-dialer-contacts-autoload.mjs` simula la agenda y verifica el flujo.
- La pulsación larga del 0 para escribir "+" necesita `onPointerDown/Up`, no
  `onClick` (que no distingue corta de larga), y `onContextMenu` con
  `preventDefault`, porque el menú contextual del móvil cancela la pulsación.

### Llamadas con la app cerrada (Web Push)

Sin esto, llamar a alguien que no tiene la app abierta terminaba en "esa persona
no está disponible". Con Web Push suena como WhatsApp: el servicio de push
(FCM/APNs/Mozilla) despierta el dispositivo y la llamada entra.

- Claves VAPID en `.env` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
  `VAPID_SUBJECT`). Se generan una vez con `npm run push:keys`. **Sin ellas el
  servidor no intenta nada** y `isConfigured()` es false: es preferible decir "no
  disponible" que fingir un envío que no llegará. La privada es un secreto y
  `.env` está ignorado por git; no la metas en el repo.
- La suscripción del navegador vive en `PushSubscription` (única por
  `endpoint`). El endpoint es único en el mundo, así que el alta es un `upsert`
  y la baja **filtra por usuario**: borrar por endpoint a secas dejaría a
  cualquiera desuscribir el dispositivo de otro conociendo su endpoint.
- En `liveSockets`, `call:invite` consulta `fetchSockets()`. Si hay socket, la
  llamada entra en vivo y **no se manda push** (sería un aviso duplicado). Si no
  lo hay, se manda el push, se guarda la invitación en `pendingCalls` y se
  responde `call:ringing { reachable: false, pushed: true }`.
- **Un socket oculto no cuenta como disponible.** El cliente manda
  `app:visibility { visible }` al conectar y en cada `visibilitychange`
  (`SocketContext`). El servidor filtra con `s.data.visible !== false`: solo
  repica en vivo quien tiene la pestaña visible. Contar el socket oculto como
  disponible era el fallo de "no repica con la app cerrada": en segundo plano el
  socket sigue abierto, el servidor daba la llamada por entregada y no mandaba
  push, así que el teléfono nunca sonaba. Al volver al frente se reentrega la
  invitación pendiente (el mismo `takePendingCall`, sin duplicar: la primera
  lectura lo borra).
- **El push de una llamada va con `urgency: 'high'` y `TTL`**
  (`CALL_PUSH_OPTIONS`). Sin urgencia alta, Android agrupa los push en reposo
  (Doze) y los entrega minutos después, cuando la llamada ya caducó: eso también
  se veía como "no repica". La opción de `web-push` se llama `TTL` en
  **mayúsculas**; cualquier otro nombre (`ttl`) lanza error de opción inválida.
- **`call:ringing` se emite una sola vez, al final, ya con la decisión tomada.**
  Emitirlo antes de intentar el push rompe la función: el cliente ve
  `reachable: false` y cuelga como "no disponible" justo antes de que llegue el
  `pushed: true`. El llamante solo cuelga si `!reachable && !pushed`.
- La invitación pendiente se reentrega en el `connection` del destinatario, que
  es justo lo que pasa al abrir la app desde la notificación (su socket conecta
  *después* del aviso). Sin esa reentrega la llamada se perdería al aceptarla.
  Se limpia en `call:accept/reject/end`; si no, al reconectar sonaría otra vez
  una llamada ya en curso. Caduca sola por TTL.
- El service worker (`frontend/public/sw.js`) es mínimo y **no cachea nada**: un
  SW que cachea el bundle deja servida una versión vieja de la app. Solo recibe
  el push y muestra la notificación.
- La notificación **no tiene acción de "Rechazar"** a propósito: la API usa
  tokens Bearer en `localStorage` y el service worker no puede leerlos, así que
  un rechazo desde ahí fallaría con 401 en silencio. La llamada caduca sola.
- El permiso se pide desde **Ajustes**, no al arrancar: en iOS solo se puede
  pedir una vez, y pedirlo antes de saber si el servidor tiene claves lo gastaría
  en balde. `subscribeToPush` consulta `/push/config` primero. `main.jsx` solo
  registra el SW, sin pedir permiso.
- Al iniciar sesión, `syncPushSubscription` reenvía la suscripción al servidor:
  el servidor guarda a qué cuenta pertenece cada dispositivo, y sin reenviarla
  tras cambiar de usuario las llamadas sonarían en el teléfono equivocado. Al
  cerrar sesión, `detachPushSubscription` la desvincula **sin borrarla** del
  navegador, para que al volver a entrar se reasocie sola.
- **Límite real que no se arregla con código:** en iPhone el push web solo
  existe desde iOS 16.4 y **solo si la app está añadida a la pantalla de inicio**.
  En Safari normal, `PushManager` no existe. Android y escritorio funcionan con
  la app cerrada. La UI lo explica en Ajustes en vez de fallar en silencio.

## Verificación por correo/SMS en desarrollo

- Sin `SMTP_HOST` ni `SMS_PROVIDER` configurados, ningún código sale del
  servidor: solo se escribe en el log (`[MAIL:dev]` / `[SMS:dev]`) y el usuario
  no puede leerlo. El helper `devCode(code)` de `routes/auth.js` devuelve el
  código en la respuesta **solo** cuando `NODE_ENV !== 'production'`, y el
  frontend lo pinta en un `DevCodeBox` que lo autorrellena al pulsar.
- La guarda es sobre `isProduction`, **no** sobre "¿hay proveedor?". En
  producción devuelve `undefined` siempre: enviar el código en la respuesta
  dejaría que cualquiera con un email o teléfono ajeno tomase esa cuenta.
- `phone/start` puede responder `existingAccount: true` sin código. El frontend
  debe mostrar ese aviso; el formulario de teléfono tenía el `notice` sin
  renderizar, así que el mensaje era invisible y el usuario quedaba atascado.
  Al reintentar se limpia `notice` para no mostrar un aviso viejo junto a un
  resultado nuevo que lo contradice.

## Vincular un teléfono a una cuenta que ya existe

- Quien se registra por correo o con Google **no tiene teléfono**, y sin teléfono
  la cuenta no se puede llamar por número (el marcador resuelve números a cuentas
  por el campo `phone`) ni aparece en coincidencias de contactos. Por eso existen
  `POST /api/auth/phone/link/start` y `/link/verify`, **autenticados**: el número
  se adjunta a la cuenta de la sesión, nunca crea ni cambia de cuenta.
- Es el mismo flujo en dos pasos que el registro por teléfono (pedir código,
  verificar) pero con `purpose: 'link_phone'`. El código guarda `userId` en el
  `payload` y en la verificación debe coincidir con la sesión: sin eso, un código
  filtrado podría vincular el número a otra cuenta.
- `link/start` responde 409 si el número ya es de **otra** cuenta, y
  `alreadyLinked: true` si es de la propia y ya está verificado (no se gasta un
  SMS en algo ya hecho). Verificar prueba el control del número, así que nadie
  puede adjuntar un teléfono ajeno.
- El `save()` de `link/verify` puede chocar con el índice único si dos cuentas
  verifican el mismo número a la vez; el perdedor recibe 409, no un 500.
- En el frontend, `PhoneLink.jsx` es un componente reutilizable (Ajustes y el
  aviso de primer arranque). El modal de la primera vez es **opcional y
  descartable**, y se recuerda el descarte por cuenta en `localStorage`
  (`taktak_phone_prompt_<id>`): obligar a dar el teléfono para ver vídeos
  espantaría a quien solo quiere mirar.

## Verificación de edad y verificación de noticias (Fase 2)

### Verificación de edad

- El estado vive en `User.ageVerification` (`status`, `verifiedAt`, `provider`,
  `reference`). Los valores son `unverified`, `pending`, `verified`, `rejected`.
- `services/ageService.js` abstrae al proveedor externo. En producción, sin
  proveedor configurado, **falla cerrado**: `startVerification` lanza 503 en vez
  de dejar pasar. El proveedor `dev` (por defecto fuera de producción) **nunca
  auto-aprueba**: abre una sesión `pending` y solo un administrador la resuelve.
- **Proveedor real: Didit** (`AGE_PROVIDER=didit`, `services/diditService.js`).
  El flujo es hospedado: `POST /v3/session/` con `workflow_id` y `vendor_data`
  (el id del usuario) devuelve una `url` a la que se manda al usuario; el
  documento y la selfie los trata Didit, aquí solo se guarda `session_id` y
  veredicto. Hacen falta `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID` y
  `DIDIT_WEBHOOK_SECRET`; sin la API key y el workflow, `start` lanza 503.
  `DIDIT_API_BASE` permite apuntar los tests a un servidor falso.
- Didit devuelve estados con espacios (`Approved`, `Declined`, `In Review`,
  `Awaiting User`, `Expired`, `Abandoned`…). `diditService.mapStatus` traduce
  solo `Approved`→`verified` y `Declined/Expired/Abandoned`→`rejected`; **todo
  lo demás queda en `pending`**. Un mapeo optimista convertiría "In Review" en
  acceso, así que cualquier estado desconocido se trata como pendiente.
- El webhook (`POST /api/verification/didit/webhook`) va **antes** del `auth`
  (lo llama Didit, no el navegador) y se autentica con la firma HMAC
  (`X-Signature-V2` sobre el JSON canónico de claves ordenadas, o `X-Signature`
  sobre el cuerpo crudo). Se rechaza si el `X-Timestamp` tiene más de 5 minutos,
  para que un webhook capturado no se pueda reenviar. `verifyWebhook` **solo
  añade `req.rawBody` al JSON de la app** (ya estaba puesto para Stripe).
  `applyProviderVerdict` busca por `vendor_data` y **nunca degrada** una cuenta
  ya `verified`.
- **Declarar la fecha de nacimiento no verifica.** `PUT /api/verification/age/declaration`
  guarda `dateOfBirth` para la experiencia de edad, pero deja el estado como
  está. Si esa ruta tocase `ageVerification.status`, cualquiera se verificaría
  escribiendo una fecha. La fecha se rechaza si es futura.
- **Los dos caminos que pueden llevar a `verified`** son
  `POST /api/verification/age/refresh` (relee el veredicto del proveedor) y el
  webhook de Didit. Los dos escriben solo lo que decidió el proveedor. No
  escribas `verified` a mano en una ruta de usuario.
- El gating del contenido adulto es **404, no 403**, y se aplica en tres sitios
  (feed, listado y vídeo individual): un 403 confirmaría que el vídeo existe. El
  creador conserva acceso a su propia subida. La misma comprobación
  (`feedService.canViewAdultContent`) bloquea la subida de `isNSFW` sin verificar
  (ahí sí 403, porque el creador ya conoce su propio contenido).
- La ruta `GET /api/users/me` no debe exponer `dateOfBirth`: es dato personal y
  el panel de admin ya tiene su propia vista.

### Verificación de noticias

- El sello `newsVerified` **solo lo concede un administrador**
  (`POST /api/admin/news-claims/:id/approve`). El creador reclama la autoría de
  la fuente al subir; no puede sellarse solo.
- Una fuente (`NewsSource`) empieza en `pending` y no aparece en el catálogo
  público (`GET /api/videos/news-sources` filtra `status: 'verified'`). Se
  propone con `POST /api/verification/news-sources` (cualquiera con sesión puede
  proponer; solo el admin verifica).
- Al reclamar, `newsService.validateClaim` comprueba que el `sourceUrl` cuelga
  de uno de los dominios de la fuente. Un enlace de otro dominio se rechaza con
  **400**. La comprobación usa `hostnameOf` (no un `includes` de cadena, que
  aceptaría `malicioso-diario.test` para la fuente `diario.test`).
- **Revocar una fuente retira el sello en cascada** de todo lo ya publicado bajo
  ella (`Video.updateMany`). Si no, un medio desacreditado conservaría su
  credibilidad en contenido ya en vivo.
- El `Video.create` de la subida copia campo a campo, **nunca** con spread del
  body: un spread dejaría que el cliente enviase `newsVerified: true` y se
  saltase la revisión.

## Contrato de respuestas de la API (y el error "no es JSON")

- **La API responde JSON en todas las rutas, incluidos los errores.** El único
  servicio que puede devolver HTML es el *frontend*: en un hosting estático
  (o en el `try_files` de nginx) una ruta desconocida devuelve `index.html` con
  **200**, no un 404. Por eso `/api/...` nunca debe quedar fuera del proxy: si el
  proxy no reenvía `/api`, el cliente recibe el HTML de la SPA.
- Ese HTML con 200 es la causa de
  `Unexpected token '<', "<!DOCTYPE" ... is not valid JSON`: el cliente parseaba
  la respuesta como JSON sin mirar el `Content-Type`. `frontend/src/api/client.js`
  ahora rechaza cualquier respuesta que no sea JSON antes de que un componente
  lea campos de ella, y muestra un texto comprensible en vez del error del
  parser. `frontend/src/api/response.js` tiene los mensajes y los predicados.
- **No basta con ocultar el mensaje**: si aparece, es que la petición no llegó a
  la API. Revisa el proxy (`nginx.conf`, `vite.config.js`) y que el backend esté
  arriba. Las pruebas `frontend/test/api-response.test.js` fijan este contrato.
- Los componentes siguen comprobando la forma del cuerpo (`Array.isArray(...)`)
  porque un JSON válido puede venir incompleto si el backend y el frontend van
  desincronizados.

## Comentarios

- Un comentario es un **documento propio** (`models/Comment.js`), no un array
  dentro de `Video`: un array crecería sin límite y obligaría a cargar el hilo
  entero para pintar una página.
- **Un solo nivel de anidamiento.** Responder a una respuesta cuelga del
  comentario raíz (`parent.parent`). No hay árbol.
- **El contador `comments` del vídeo solo cuenta comentarios de primer nivel.**
  Una respuesta incrementa `replyCount` del padre, no el contador del vídeo, que
  es lo que la UI muestra. El servicio y el panel aplican la misma regla; si
  cambias una, cambia la otra.
- **Borrado suave.** La fila queda con `deletedAt` y `text: ''`, sin autor, para
  que las respuestas no pierdan su sitio. El borrado se hace con `updateOne`, no
  con `save()`: `text` es `required` y guardar un documento vaciado fallaría la
  validación. La validación sigue protegiendo la creación.
- **La visibilidad del hilo sigue la del vídeo.** `assertVideoVisible` aplica
  las mismas reglas que la ruta del vídeo (aprobado, y NSFW solo con edad
  verificada o para el propio creador). Un vídeo restringido responde 404 en sus
  comentarios: no se confirma que exista.
- Borrar un vídeo retira su hilo en cascada (`commentService.removeForVideo`).
- Los me gusta de un comentario usan el mismo patrón que los del vídeo: el
  conjunto `likedBy` es la fuente de verdad, así que tocar dos veces no infla el
  contador.
- El panel (`frontend/src/components/Comments.jsx`) es `position: fixed` dentro
  del feed para que el vídeo de detrás siga reproduciéndose y no se pierda la
  posición del scroll al cerrarlo.

## WhaTaka: contacto contextual desde el reel

Lo que se pidió como "extensión WhaTaka" (chat, voz y vídeo desde el feed) se
apoya en la mensajería y las llamadas que ya existían. **No hay un segundo
sistema en paralelo**: `CreatorSheet` solo abre lo que ya hay.

- **Por qué no se usó libp2p.** El diseño original proponía señalización por
  libp2p con `@libp2p/tcp`. Ese transporte **no existe en el navegador** (así lo
  documenta libp2p: `@libp2p/tcp (not available in browsers)`), y un navegador
  tampoco puede *escuchar* en un WebSocket, solo marcar. Un `listenAddrs` como
  `/ip4/0.0.0.0/tcp/0` lanzaría en el cliente. Además, "cero servidores
  centrales" no es alcanzable en una app web: alguien tiene que presentar a los
  pares (un nodo bootstrap, un relay o un servidor de señalización), y WebRTC ya
  necesita STUN y, tras NAT estricto, TURN. La señalización actual por socket.io
  cumple esa función y ya está probada.
- **`CreatorSheet.jsx`** es la acción contextual: se abre tocando el nombre del
  creador en el reel y ofrece Mensaje, Llamada de voz, Videollamada y Seguir.
  Es una hoja inferior, no una pantalla: el vídeo sigue detrás y al cerrarla el
  scroll no se mueve.
- Toda acción de contacto exige sesión. Sin usuario la hoja avisa ("Inicia sesión
  para contactar con el creador") en vez de no hacer nada.
- **"Mensaje" reutiliza la ruta de conversaciones.** `App` guarda el creador en
  `chatTarget` y `Messages` lo consume una sola vez (`onConsumeInitialUser`)
  para abrir el hilo; si no se consumiera, volver a Mensajes lo reabriría.
- **`onCall` acepta `id` o `_id`.** El feed entrega el creador tal cual viene del
  vídeo (`_id`), mientras el chat usa `id`. `callPeer` normaliza los dos; sin eso
  una llamada desde el reel no arrancaría.

### Burbuja flotante de llamada (picture-in-picture)

- `CallContext` expone `minimized` y `toggleMinimize`. Minimizar **solo** se
  ofrece con la llamada activa: una entrante debe verse entera para poder
  aceptarla o rechazarla, y durante el timbrado hay que ver a quién se llama.
- La burbuja es un `<button>` que devuelve a la pantalla completa. **No lleva
  `muted`**: es una llamada en curso y silenciarla al minimizar cortaría al
  interlocutor, que es justo lo contrario de lo que se pide.
- El efecto que engancha el stream remoto depende también de `minimized`: al
  pasar de pantalla completa a burbuja el `<video>` es otro elemento, y sin esa
  dependencia la burbuja se quedaría negra.
- `cleanup` restablece `minimized` a `false`. Si no, la siguiente llamada
  nacería minimizada.
- `z-index` 88: por debajo del overlay de llamada (90) y de la pantalla de
  bienvenida (100), por encima del resto. Se coloca sobre la barra inferior.

### Cómo se negocian las llamadas (y por qué el orden importa)

La negociación tiene un orden estricto que costó encontrar, porque el fallo era
silencioso: la pantalla se quedaba en "Llamando…" para siempre.

1. A llama: `call:invite`. **No** manda la oferta todavía.
2. B acepta: `call:accept`. Aquí B **no** puede esperar la oferta para
   contestarla, porque A aún no la ha mandado: A espera el `accept` para mandarla
   y B esperaba la oferta para aceptar. Ese abrazo mortal dejaba la llamada
   colgada sin ningún error. B solo avisa de que acepta y pide permisos.
3. A recibe `call:accept` y manda la oferta. Si B ya aceptó, B contesta en el
   momento con `answerOffer`.
4. Los candidatos ICE van sueltos con `call:ice`, y se encolan si llegan antes
   que la conexión (`pendingIceRef`), o se pierden en silencio.

Reglas que no se deben romper:

- **En llamada de voz hace falta un `<audio>` remoto.** El `<video>` remoto solo
  existe con `kind === 'video'` y `status === 'active'`. Sin un elemento de audio
  propio, una llamada de voz conectaba (los dos lados "En llamada") pero no se
  oía nada. `CallOverlay` monta `<audio ref={remoteAudioRef}>` fuera del bloque
  condicional, para que exista desde el primer render y no se desmonte.
- **`answerOffer` no debe montar una segunda conexión.** Una oferta duplicada
  (reenvío o carrera) se ignora si ya hay `pcRef`.
- **No se puede llamar sin socket conectado.** `startCall` y `acceptCall`
  comprueban `connectedRef`. Si el socket aún no conectó, la invitación se
  perdería sin aviso y la pantalla quedaría en "Llamando…" para siempre. Mejor
  un error claro ("Sin conexión…") que una llamada fantasma. Ese aviso es la
  razón de que exista `connectedRef`: se lee dentro de `startCall` sin recrear la
  función en cada reconexión.
- **El aviso de TURN es informativo, no un error.** Si la lista ICE del servidor
  no trae `turn:`, `hasTurn` es falso y la primera llamada avisa de que puede
  cortarse fuera de la red local. Va en `notice`, no en `error`: la llamada sigue
  en pie y no debe parecer rota.

### Cómo se probó de verdad

Hay **dos** caminos, y conviene saber cuál se está usando:

- Los harness de `scripts/e2e-*.js` usan **Chromium del sistema en
  `/usr/bin/chromium`** con `puppeteer-core` (que no descarga navegador).
- Los tests de `frontend/test/e2e-*.mjs` usan **Playwright**, que hay que
  instalar una vez por entorno (`npx playwright install chromium`). Ojo: el
  navegador de Playwright vive en `~/.cache/ms-playwright`, **fuera de
  `/workspace`**, así que un reinicio del contenedor se lo lleva y los e2e
  fallan con "Executable doesn't exist". No es un fallo de la app: se reinstala
  y sigue.

Con cualquiera de los dos se lanzan **dos navegadores con cámara y micrófono
falsos** y se hace una llamada real entre ellos:

- Flags imprescindibles: `--use-fake-ui-for-media-stream` (concede permisos sin
  diálogo) y `--use-fake-device-for-media-stream` (cámara y micro sintéticos).
  Sin el primero, `getUserMedia` se queda esperando un permiso que nadie pulsa.
- El test **no se fía de la UI**: comprueba `video.srcObject.getTracks()` y que
  el audio esté `playing`, es decir, que llegan pistas de audio (y de vídeo en
  videollamada). Eso es lo que distingue "conectó" de "funciona".
- **Cuidado con el límite de registro.** `authLimiter` permite 20 registros cada
  15 minutos. Una tanda de rondas que registre cuentas nuevas se agota y falla
  por 429, no por la llamada. Reutiliza cuentas (login como respaldo) o reinicia
  el backend, que limpia el limitador en memoria.
- Resultado: 6/6 en voz y 4/4 en vídeo, con audio (y vídeo) remotos confirmados.

#### Trampa: los enganches `window.__taktak*` solo existen en desarrollo

`CallContext` y `SocketContext` exponen `window.__taktakCall` y
`window.__taktakSocketConnected` **solo bajo `import.meta.env.DEV`**. El puerto
de la app (`SERVE_MODE=single`, el que se despliega) sirve el **build de
producción**, donde esos objetos no existen.

Un test que los use pasa en el servidor de Vite y falla entero contra el build
real, con un síntoma que engaña: parece que "las llamadas no funcionan" cuando
lo único roto es el atajo del test. `frontend/test/e2e-call.mjs` cayó en esto
—daba 11 fallos y ni una sola llamada se establecía— y se reescribió para
iniciar y aceptar **por la interfaz** (botones `.thread-call`, `.call-btn.accept`
y `.call-btn.end`) y leer el estado de la pantalla (`.call-overlay .call-info
span`). Regla: **un e2e debe manejar la UI, no un enganche que solo existe en
desarrollo**, o deja de probar lo que se despliega.

### Verificación funcional integral (prueba de humo y UI)

- `scripts/smoke-api.sh` recorre la API completa con `curl` sobre una pila ya
  levantada: auth (registro, verificación de correo, login, 401 sin sesión),
  subida y feed, like idempotente, comentarios, social, economía (regalos,
  retiro, monetización abierta), mensajería, creators, salud, analítica, catálogos,
  admin y ICE. Son ~48 comprobaciones; salir en verde es la señal de que la API
  no se ha roto. Registra usuarios nuevos cada vez, así que reinicia el backend
  antes si has agotado el `authLimiter`.
- Dos detalles del script que no son de la app: hay que declarar
  `-F "video=@archivo;type=video/mp4"` (curl no adivina el MIME de un archivo sin
  extensión reconocible y el filtro del servidor lo rechaza) y `/wallet/transactions`
  devuelve un **array plano**, no `{ transactions: [...] }`.
- Para la UI hay tres harness con **Chromium real** (`puppeteer-core` sobre
  `/usr/bin/chromium`, sin descargar navegador), en `scripts/`:
  - `node scripts/e2e-ui.js` recorre feed (comprueba que el `<video>` se
    reproduce, `readystate` y `paused`), registro, like, comentario, wallet
    (incluido enviar un regalo y ver bajar el saldo), squads, salud y perfil.
    Sin sesión la app abre en la **portada de acceso**, así que el harness
    entra por "Explorar sin cuenta" antes de esperar el feed; el alta exige
    repetir la contraseña y aceptar los términos, y termina en la pantalla de
    verificación del correo (se sale con "Lo verificaré más tarde").
    `waitText` **lanza** al agotar el tiempo: para comprobaciones que se
    registran con `check` hay que usar `sawText`, que devuelve booleano; si no,
    el `check` sale siempre en falso aunque la pantalla sea la correcta.
    `e2e-upload-optimize.js` necesita `ffmpeg` en el host para que el vídeo
    quede optimizado; `scripts/dev-up.sh` lo instala al arrancar, así que en
    este contenedor ya no hay fallos ambientales.
  - `node scripts/e2e-calls.js` lanza **dos navegadores** y hace una llamada de
    voz y otra de vídeo reales entre ellos, comprobando que llegan pistas
    remotas de audio (y vídeo) y que colgar cierra la llamada en el otro lado.
  - `node scripts/e2e-messaging.js` lanza **dos navegadores** y verifica lo que no
    se ve desde la API: presencia ("en línea" / "última vez…"), aviso de
    "escribiendo…", llegada del mensaje en vivo, ticks que pasan a leído y el
    contador de no leídos en la bandeja.
  - `bash scripts/check-messaging.sh` es una comprobación rápida por API de los
    recibos (`sent` → `read`) y la presencia, útil para depurar sin navegador.
  - `puppeteer-core` se declara en el `package.json` raíz (utilidades de
    desarrollo, no forma parte de la app) y los scripts lo resuelven desde
    cualquier `node_modules` del repo. El fixture de vídeo lo genera el propio
    harness con ffmpeg en `.data/` (ignorado por git).
  - Ojo: muchas etiquetas se muestran en mayúsculas por CSS, así que
    `innerText` las devuelve transformadas; compara sin distinguir mayúsculas.

#### El proxy de `/uploads` en desarrollo (bug real)

Los vídeos subidos se sirven desde el backend en `/uploads/...`. En producción
nginx ya proxea esa ruta, **pero el servidor de desarrollo de Vite no lo hacía**:
la petición caía en el fallback del SPA y devolvía `index.html` con
`Content-Type: text/html`. Resultado: cualquier vídeo recién subido fallaba en el
reproductor (`DEMUXER_ERROR_COULD_NOT_OPEN`, `readyState=0`) y el feed parecía
roto. Arreglado añadiendo `/uploads` al `proxy` de `frontend/vite.config.js`.
Si vuelves a ver ese error, comprueba que el proxy sigue ahí.

- Otra trampa al probar: el **Chromium de código abierto no trae el códec H.264**.
  Un fixture `.mp4` válido da `readyState=0` por el códec, no por la app. Genera
  el vídeo de prueba en **WebM** (`ffmpeg -c:v libvpx`).

### Persistencia de datos en el contenedor de desarrollo

- **Lo único que sobrevive a un reinicio del entorno es `/workspace`.** Docker,
  los volúmenes (`/var/lib/docker`) y `/tmp` viven en la capa del contenedor y
  se borran. Un reinicio deja el enlace en 502 y la base de datos vacía.
- Por eso los datos de Mongo van a `<repo>/.data/mongo` (bind mount) y no a un
  volumen con nombre. `scripts/dev-up.sh` detecta un contenedor viejo que aún
  apunte a un volumen y lo recrea solo; `docker-compose.yml` monta el mismo
  directorio. Los ficheros subidos van a `.data/uploads` por el mismo motivo.
- Si ves el feed vacío tras un reinicio, es esto: la app está bien, se perdió la
  base. No busques el fallo en el código.
- Recuperar el enlace sin perder nada: `bash scripts/dev-up.sh` (idempotente).
  Para que se relance solo, el vigilante `scripts/dev-watch.sh`. Comprueba la
  pila cada `WATCH_INTERVAL` segundos (15 por defecto) y relanza `dev-up.sh` si
  el backend o el frontend no responden.
- **El vigilante mira `"db":"connected"`, no solo el 200.** `/health` responde
  200 aunque Mongo esté caído, así que vigilar el puerto dejaba la app colgada en
  el splash durante minutos sin que nadie la levantara: el 200 tapaba la avería.
  `api_ok()` exige la base conectada; si no, es una caída más y se relanza.
- **Si el contenedor sigue arriba pero su puerto no responde, hay que
  reiniciarlo.** El síntoma real que se vio: `docker-proxy` (el que publica el
  27017 al host) murió, el contenedor seguía "Up", y `dev-up.sh` lo daba por
  bueno. Antes de relanzar, el vigilante hace `docker restart` de Mongo, que
  vuelve a levantar el proxy.
- **La API se localiza por su respuesta, no por `SERVE_MODE`.** El vigilante
  busca `"service":"TAK TAK API"` en el 4000 y el 12000. Depender de la variable
  era frágil: un vigilante relanzado sin ella miraba el 12000 (Vite devuelve
  HTML, no la API) y reiniciaba la pila en falso.
- **`serverSelectionTimeoutMS: 5000` en `mongoose.connect`.** Sin esto, con
  Mongo caído cada consulta espera 30 s (el valor por defecto) antes de fallar y
  la app se queda en el splash todo ese rato. Con 5 s falla rápido y el cliente
  puede reaccionar.

### Modo de servicio: `single` (por defecto) contra `split`

`dev-up.sh` sirve la web y la API **desde un solo proceso Node** por defecto
(`SERVE_MODE=single`): el backend escucha en el puerto público y sirve además
`frontend/dist` con `PUBLIC_DIR`. Antes eran dos procesos (Vite en el frontend
proxeando `/api` y `/socket.io` al backend) y cada uno era una pieza más que
resucitar tras una caída.

Por qué importa: con dos procesos, si Vite muere y el backend no, el enlace
sigue dando 502 y hay que levantar los dos. Con uno solo, o está arriba o no lo
está, sin estados a medias. Además el frontend llama a `/api` y al socket con
rutas relativas, así que en un solo origen no hace falta proxy ninguno.

- El bundle vive en `frontend/dist`, dentro de `/workspace`, que es lo único
  persistente: **sobrevive al reinicio** y arrancar no depende de que Vite
  compile. `dev-up.sh` lo construye solo si falta (`REBUILD_FRONTEND=1` para
  forzarlo).
- Para desarrollo con recarga en caliente: `SERVE_MODE=split bash scripts/dev-up.sh`.
  Ahí sí hacen falta los dos procesos y el proxy de Vite.
- El vigilante entiende los dos modos: en `single` comprueba un solo puerto
  (`/api/gifts`); en `split`, los dos.

Los procesos se lanzan con `setsid ... </dev/null`, no con un `nohup` a secas.
Un `nohup` sigue en la misma sesión, y cuando la shell que lo lanzó cierra (o el
agente corta la herramienta por tiempo), el proceso se va con ella. `setsid` lo
pone en su propia sesión y sobrevive. Comprobado: tras un `pkill` del servicio,
el vigilante lo restaura en ~16 s; matando además Docker (simulacro de reinicio
completo), la pila entera vuelve en ~12 s con los datos intactos.

### Lo que NO se puede arrancar solo

Tras un **reinicio del contenedor** el vigilante también muere, y no hay forma
de relanzarlo desde dentro: PID 1 es el agente, no hay `cron`, `systemd` está
`offline` y no existe `rc.local` ni gancho de arranque en el entorno. En ese
caso hay que ejecutar `bash scripts/dev-up.sh` una vez (deja la app arriba y
además enciende el vigilante). Para no depender de un contenedor que se borra,
el camino es el push a GitHub, que sigue pendiente del permiso de escritura.

## Audio: sonido del feed y altavoz de llamadas

- **El vídeo del feed estaba siempre mudo.** `VideoCard` llevaba el atributo
  `muted` fijo, así que nunca se oía nada. Ahora el silencio lo decide
  `isMuted(active, soundOn)` (`frontend/src/lib/sound.js`): suena solo la tarjeta
  visible y solo si la persona activó el sonido.
- **Autoplay con sonido:** los navegadores lo bloquean hasta que hay un gesto.
  Por eso el estado por defecto es **silenciado** (el vídeo se reproduce solo) y
  el sonido es una acción explícita. Si el `play()` con sonido se rechaza, se
  reintenta en silencio para no congelar el vídeo y se muestra
  `.reel-sound-hint`; el primer toque sobre el vídeo o el botón levantan el
  bloqueo.
- **Control de sonido:** botón `.reel-sound` arriba a la derecha del feed.
  La preferencia se guarda en `localStorage` (`taktak_sound`) y sobrevive a la
  recarga.
- **Altavoz en llamadas:** `CallContext` ya pedía `audio: true`, así que el
  micrófono funcionaba; lo que faltaba era elegir la salida. `CallOverlay` usa
  `setSinkId` (helpers `listAudioOutputs`/`applySink`) y muestra el botón de
  altavoz **solo si el navegador lo soporta** (Firefox y parte de Safari no).
  Con el altavoz apagado se busca una salida que no sea el altavoz externo
  (auricular del teléfono).
- Si añades clases nuevas (`.reels-wrap`, `.reel-sound`, `.reel-sound-hint`),
  mantén sus reglas en `App.css`: no hay comprobación automática de que existan.

### Formatos de vídeo aceptados al subir

El filtro vive en `backend/src/lib/videoUpload.js` (`isAcceptedVideo`), no
dentro de la ruta, para poder probarlo sin levantar el servidor
(`backend/test/video-upload.test.js`).

- **Acepta el MIME de vídeo habitual** (`video/mp4`, `video/webm`,
  `video/quicktime`, `video/x-matroska`…) y también el **3GP/3G2** que graban
  los Android y el AVI/MKV que exportan los editores.
- **Cuando el MIME es genérico** (`application/octet-stream`, `application/mp4`)
  **o no viene, decide por la extensión.** Esto es lo que rompía las subidas:
  hay navegadores y grabadores que no etiquetan bien el archivo, y mirar solo el
  MIME rechazaba vídeos válidos con "Formato de video no soportado". La
  extensión es lo único que queda en ese caso.
- **Un MIME de otro tipo sigue rechazando aunque la extensión sea de vídeo**
  (`image/png` con nombre `.mp4` no pasa): la allowlist no se ha vuelto un
  coladero.
- El límite de tamaño es `MAX_VIDEO_BYTES` (50 MB por defecto); al superarlo
  `errorHandler` responde 413 con un mensaje claro en vez de un 500.

### El vídeo se ve pero no suena: se subió en H.265/HEVC

Un `.mp4` grabado con un iPhone en modo "Alta eficiencia" es H.265/HEVC. El
fichero **sí trae pista de audio**, pero Chrome y Firefox de escritorio no traen
el códec, así que el `<video>` falla con `MEDIA_ELEMENT_ERROR: Format error`
(código 4): ni imagen ni sonido. No es un problema del micrófono ni del altavoz;
es de formato.

La solución es el HLS: `transcodeService` reencoda a **H.264/AAC**, que sí es
universal. Para que eso ocurra hacen falta dos cosas:

1. **`ffmpeg` instalado.** El servicio lo detecta en el PATH y, si no está,
   sirve el original tal cual y avisa por consola:
   `[transcode] ffmpeg no disponible...`.
   - En desarrollo, `scripts/dev-up.sh` **lo instala al arrancar** si falta
     (`apt-get install -y ffmpeg`). Hace falta porque apt vive en el sistema de
     archivos del contenedor, no en `/workspace`: un reinicio del entorno se
     lleva ffmpeg y, sin esta comprobación, la optimización se rompía en
     silencio (la subida seguía funcionando y el creador veía "No se pudo
     optimizar" sin más pista).
   - En producción viene en la imagen (`backend/Dockerfile`), no del host.
   - `hasFfmpeg()` **cachea** el resultado en el proceso, así que instalar
     ffmpeg con el servidor ya arriba no basta: hay que reiniciarlo.
2. **`TRANSCODE_ENABLED=true`** en `backend/.env` (por defecto está en `false`).

Comprobación rápida de qué códec trae un fichero, sin ffprobe:

```bash
strings -n 4 archivo.mp4 | grep -oiE "hvc1|hev1|avc1|SoundHandler|mp4a"
# hvc1 = H.265 (no reproducible en navegador) / avc1 = H.264 (sí)
```

- **Vídeos ya subidos:** `cd backend && node scripts/backfill-hls.js` regenera
  el HLS de todos los que no lo tengan (`--all` los rehace todos). Los que ya
  tienen `hlsUrl` y su `.m3u8` en disco se saltan por diseño.
- **Reintento desde la app:** `POST /api/videos/:id/retranscode` (dueño o admin,
  responde 202 y procesa en segundo plano; 503 si falta ffmpeg). Es la vía para
  que el creador arregle un vídeo antiguo sin pasar por el servidor.
- **Comprobación del HLS generado:**
  `ffprobe -v error -show_entries stream=codec_name,codec_type -of csv=p=0 backend/uploads/<id>/480p/index.m3u8`
  debe listar `h264,video` y `aac,audio`.
- Los `.webm` VP8 de los tests ya se reproducen; el problema es solo de los
  `.mp4` con HEVC.

### Aviso de progreso al subir y botón "Reprocesar"

La conversión a HLS corre después de responder al upload, así que antes el
creador no tenía forma de saber si su vídeo iba a reproducirse. Ahora:

- **Al publicar** (`Upload.jsx`): no navega de inmediato. Muestra
  `OptimizePanel` con "Optimizando tu vídeo…" y sondea `GET /videos/:id/status`
  cada 3 s (máximo ~5 min) hasta `ready`, `failed` o `timeout`, con los botones
  adecuados en cada caso (Ir al feed / Reintentar / Subir otro). El sondeo se
  cancela al desmontar la pantalla.
- **En el perfil** (`Profile.jsx`): los vídeos se ven en una **rejilla estilo
  TikTok** (tres columnas de miniaturas verticales) y el estado y las acciones
  viven dentro del reproductor a pantalla completa, no en una lista aparte. Al
  abrir un vídeo se ve su `⏳ Optimizando…` / `⚠️ Sin optimizar` y, si está en
  `failed` o no tiene `hlsUrl`, un botón "🔄 Reprocesar" que llama a
  `POST /videos/:id/retranscode`.
- **`GET /api/videos/:id/status`** es un endpoint ligero y sin efectos
  secundarios: **no** incrementa el contador de vistas (a diferencia de
  `GET /:id`), que es justo lo que permite sondearlo sin inflar las métricas.
  El detalle de `transcodeError` solo se devuelve al dueño.
- Clases nuevas de CSS: `.optimize-panel`, `.optimize-title`, `.optimize-actions`,
  `.video-actions`, `.profile-grid`, `.profile-thumb*`, `.profile-player*` en
  `App.css`.

### La rejilla de vídeos del perfil (estilo TikTok)

Antes el perfil listaba los vídeos como filas de texto (título, métricas y
botones). Ahora son **miniaturas verticales en tres columnas**, como la pestaña
de vídeos de un perfil de TikTok:

- **Rejilla** (`VideoGrid` en `Profile.jsx`, `.profile-grid`): cada miniatura
  mantiene la proporción 9/16 con `aspect-ratio`, para que la rejilla no salte de
  altura mientras cargan las imágenes. Lleva el contador de vistas abreviado
  (`formatCount`, en `lib/format.js`: "1,2 mil", "3 M") y un aviso si el vídeo
  sigue optimizándose o falló.
- **Sin miniatura, el propio vídeo hace de cartel**: muchos vídeos recién subidos
  aún no tienen `thumbnailUrl`, y sin esta reserva la rejilla saldría vacía. Se
  pinta un `<video>` mudo con `preload="metadata"`.
- **Reproductor a pantalla completa** (`ProfilePlayer`): al tocar una miniatura
  se abre a pantalla completa, con desplazamiento por vídeo (snap) para pasar de
  uno a otro, botón de cerrar y de sonido. **Arranca en silencio** a propósito:
  el navegador bloquea el autoplay con audio, así que empezar mudo garantiza que
  el vídeo se vea y el usuario activa el sonido cuando quiere.
- **Solo el vídeo visible se carga**: cada diapositiva es su propio componente
  (`PlayerSlide`) y solo la activa monta la fuente; las demás muestran su
  miniatura. Sin esto, abrir el perfil descargaría todos los vídeos a la vez.
- **Exportar y Reprocesar viven en el reproductor**, junto al vídeo que se está
  viendo, en lugar de en una fila de la lista.
- **La lógica de reproducción se comparte** (`lib/video.js`, `attachVideoSource`)
  entre el feed y el perfil: preferir el HLS y caer al original si no existe, sin
  duplicar el import dinámico de hls.js.

Verificación: `npm run e2e:profile-grid` (rejilla de tres columnas, cartel de
reserva sin miniatura, contador, apertura del reproductor, salto entre vídeos y
cierre) y `npm run e2e:upload` (las acciones de exportar y reprocesar dentro del
reproductor).

### Compartir y descargar vídeos (propios o de otras personas)

En el feed, cada vídeo tiene una **flecha curva de compartir** (➦) en la barra de
acciones, al estilo TikTok. No es un menú de tres puntos: es el icono de
compartir de TikTok, y al pulsarlo abre una **hoja de compartir** desde abajo con
las salidas habituales:

- **Compartir** — Web Share API del sistema (`navigator.share`), que abre
  WhatsApp, correo, etc. Si no está disponible (escritorio, HTTP sin localhost),
  cae a copiar el enlace.
- **Copiar enlace** — copia `/?video=<id>` al portapapeles, con respaldo
  `execCommand('copy')` para contextos no seguros.
- **Descargar** — baja el archivo original, sin marca de agua (ver abajo).
- **Mensaje** — abre un chat de WhaTaka con el creador.
- **Enviar a** — fila de contactos recientes (bandeja de WhaTaka); al tocar uno
  se abre/crea el hilo y se publica el enlace con su texto.
- **No me interesa** / **Ocultar a @creador** — las señales negativas que antes
  vivían en su propio menú de tres puntos, ahora al final de la hoja.

Detalles de implementación:

- **Componente:** `frontend/src/components/ShareSheet.jsx` (hoja inferior, mismo
  telón y animación que `CreatorSheet`). El estado `shareFor` vive en `Feed.jsx`
  y la hoja se monta dentro del feed, para que el vídeo siga detrás y el scroll
  no se pierda al cerrar.
- **Helper:** `frontend/src/lib/share.js` — `videoShareUrl`, `shareMessage`,
  `copyToClipboard`, `shareWithSystem`. Son funciones puras con dependencias
  inyectables (origen, portapapeles, `document`), por eso se prueban sin DOM.
- **Enlace profundo:** el enlace apunta a `/?video=<id>` (la portada con un
  parámetro, no a `/video/<id>`, porque el servidor sirve una única página y una
  ruta desconocida daría 404). `App.jsx` lee el parámetro al arrancar, lo pasa a
  `Feed` como `focusVideoId`, y el feed trae ese vídeo con `GET /videos/:id` y lo
  coloca el primero. Se hace en un efecto aparte para no chocar con la carga
  asíncrona del feed y sin volver a saltar al principio al pulsar "Cargar más".

Descarga (la opción **Descargar** de la hoja):

- **Endpoint:** `GET /api/videos/:id/download` (con `auth`). Devuelve
  `{ downloadUrl, filename, watermark: false, reencoded: false }`. La URL apunta
  al original en `/uploads/...`, así que no hay reencode.
- **Mismas puertas que `GET /:id`:** un vídeo `rejected` responde 404, y uno
  `isNSFW` responde 404 (no 403, para no confirmar que existe) si quien lo pide
  no ha verificado su edad. El creador sí puede bajarse el suyo.
- **Contador `downloads`** en el modelo `Video`: sube solo cuando la descarga se
  concede. Es una señal de interés distinta de la vista y el "me gusta".
- **El frontend pide el fichero como blob** (`frontend/src/lib/download.js`),
  no con un enlace directo al `/uploads`. El motivo: `express.static` sirve ese
  endpoint con su propia cabecera `Content-Disposition` (nombre interno del
  archivo), y el navegador le da prioridad sobre el atributo `download`, así que
  el archivo se guardaba con el nombre feo del servidor. Con un blob el nombre
  legible (`Titulo-<id>.ext`) es el que gana.
- **Avisos:** la hoja de compartir confirma "Descargando «…»" o muestra el error
  en `.share-notice`; un fallo general del feed usa el aviso flotante
  `.reel-toast` (solo errores, y se retira solo a los 4 s).
- Tests: `backend/test/transparency.test.js` (autorización, moderación, NSFW,
  contador), `frontend/test/download.test.js` (helper de descarga),
  `frontend/test/share.test.js` (helper de compartir) y
  `frontend/test/e2e-download.mjs` (un usuario baja el vídeo de otro desde la
  hoja de compartir, con descarga real del navegador, y comprueba que el enlace
  `?video=` abre ese reel).

### Limpieza de rastro ajeno y marca TAK TAK

Un vídeo bajado de otra red (TikTok y similares) llega con el nombre, el autor,
el enlace y la herramienta en los **metadatos**, y a veces con la marca pegada
en los píxeles. Al subirlo, `transcodeService.processVideoToHLS` hace dos cosas
antes de generar el HLS:

1. **Borra los metadatos** (`-map_metadata -1` + `+bitexact`). Se aplica a tres
   sitios, porque el rastro vive en los tres: el **archivo original** servido
   (`cleanMetadata`, que reescribe el contenedor con `-c copy`, sin recodificar,
   y por eso no pierde calidad), **cada variante HLS** y la **miniatura**.
2. **Estampa la marca** `@usuario` + `TAK TAK` abajo a la izquierda, con
   `drawtext`, sobre una placa **casi opaca** (`boxcolor=0x140826@0.95`, el fondo
   oscuro de la app). Va abajo a la izquierda porque es donde la otra red pone su
   sello: así la placa **tapa** la marca ajena en vez de dejarla ver a través. El
   texto va en un fichero `brand.txt` dentro de la carpeta del vídeo (`textfile`),
   no incrustado en la cadena de filtros, porque un `:`, una coma o un `%` en el
   nombre romperían el comando. El tamaño de letra se calcula para que la línea
   más larga quepa en el 70% del ancho: con el nombre de usuario más largo
   permitido, un tamaño fijo se saldría del cuadro.

**Qué no se puede hacer.** Si la marca ajena está quemada en los píxeles y el
vídeo no es vertical (o la marca se mueve, como la de TikTok), la placa solo la
tapa si cae dentro de su zona. Quitarla de verdad no es posible: `delogo` y
`removelogo` dejan un manchurrón y necesitan que el logo esté siempre quieto.
Por eso la estrategia es tapar con la marca propia, no borrar.

- **`username`** se pasa desde la ruta: en la subida es `req.user.username`; en
  el reproceso se consulta el del **creador**, no el de quien reprocesa (un
  admin puede reprocesar el vídeo de otra persona y la autoría no cambia).
- **Sin fuente instalada** (`resolveBrandFont` prueba DejaVu/Liberation/FreeSans)
  el vídeo se limpia igual pero sin marca, y se avisa por consola.
- **Comprobación de extremo a extremo:** `bash scripts/e2e-video-hls.sh`
  (acepta `API_BASE=...`). Sube un clip vertical de fondo liso con un recuadro
  rojo (la marca ajena) y metadatos que dicen "tiktok", y verifica: (0) el
  original servido no tiene rastro, (1) el segmento HLS tampoco, (2) la marca
  está abajo a la izquierda (tinta clara en esa mitad), (3) la miniatura también
  la lleva, y (4) **el recuadro rojo ajeno desaparece** (de 8400 píxeles rojos a
  0). El fondo liso es a propósito: con una imagen de colores, el rojo y el
  blanco están por todas partes y las comprobaciones de píxeles no miden nada.
- **Tests unitarios** de los ayudantes puros (saneado del nombre, posición del
  filtro, opciones de limpieza): `backend/test/transcode-brand.test.js`. El
  pipeline con ffmpeg real se prueba en `scripts/`, no en los tests de la API,
  para que la suite no dependa de que ffmpeg esté instalado.
- Verificación con navegador real: `npm run e2e:upload` (sube un webm, comprueba
  el aviso "Optimizando → ¡Listo!" y la visibilidad del botón Reprocesar).


## Navegación y pantallas

- La barra inferior (`.tabbar`, `Navigation.jsx`) tiene **dos filas de cinco**.
  Arriba, las pestañas de siempre: Inicio, Juegos, Subir, Bandeja y Perfil. Abajo,
  cinco paneles emergentes: Explorar, Avisos, Tienda, Facetak y Live. Cada
  sección es su propia pantalla. TAK TAK es una sola aplicación con tres
  secciones grandes, cada una inspirada en una app conocida: el feed vertical
  (como TikTok), el chat WhaTaka (como WhatsApp) y Facetak (como Facebook). El
  resto de accesos (Ajustes, Monedero, Verificación, Salud de la cuenta) van
  dentro del perfil, que es donde TikTok los esconde.
- **La barra superior (`.app-topbar`) solo lleva la billetera.** La lupa y la
  campana se quitaron a petición del producto: ya eran "Explorar" y "Avisos" en
  la barra de abajo, y dos copias del mismo acceso hacían dudar de cuál tocar.
  No las devuelvas arriba. El contador de avisos sin leer vive ahora en el botón
  "Avisos" (`.nav-badge`), que lo relee al cambiar de pantalla o de panel porque
  abrir Avisos los marca leídos.
- **Explorar tiene dos grupos de pestañas**, no una tira única: «En TAK TAK»
  (Todo, Personas, Vídeos, Etiquetas) y «De internet» (Música, Vídeos web). Sin
  escribir nada enseña cinco puertas y las tendencias del día, que salen de
  `GET /api/search/trending` (etiquetas más usadas + vídeos con más likes). El
  campo se lleva el foco al abrir: la lupa existe para escribir.
- **No hay pestaña "Explorar" en la fila de arriba**: se entra por el botón
  **Explorar** de la segunda fila de la barra inferior. También llegan ahí las
  etiquetas del feed (`onOpenTag`), que abren el buscador ya con la consulta.
- **No añadas más botones a la barra.** Con estos siete, las etiquetas largas
  ocupan dos líneas en pantallas de 320–360px: `.tabbar-label` usa
  `font-size: 0.55rem`, `line-height: 1.05`, `text-align: center` y
  `overflow-wrap: anywhere`, y `.tabbar-btn` lleva `min-width: 0` para que los
  botones se repartan el ancho en vez de desbordarlo (sin `min-width: 0` un
  flex-item nunca baja de su contenido y la barra se salía de la pantalla). Si
  algo nuevo no es una app en sí, va al perfil.
- La **campana de Notificaciones** va la primera en la barra. No es una sección
  más sino una acción con estado (el contador), y tiene que estar visible desde
  cualquier pantalla: escondida en el perfil, un aviso de regalo pasaría
  desapercibido, que es justo el fallo que se corrigió. Si añades otra cosa a la
  barra, pregúntate si de verdad necesita estar siempre a la vista; si no, va al
  perfil.
- **Inicio tiene dos pestañas por dentro**, no una: `Vídeos | Publicaciones`
  (`Home.jsx`, selector flotante `.home-switch` dentro de `.home-topbar`). El
  feed de vídeo manda y va primero; Publicaciones pinta Facetak ahí mismo, sin
  cambiar de pestaña en la barra. La barra superior flota **sobre** el vídeo en
  vez de empujarlo hacia abajo a propósito: `.reels` mide
  `calc(100dvh - var(--tabbar-h))` y restarle altura descuadraría el encaje de
  cada tarjeta con el snap. Es el mismo recurso que usa TikTok con su
  "Para ti / Siguiendo". El contenedor es `pointer-events: none` y solo sus hijos
  (lupa y selector) lo reactivan, para no bloquear el vídeo de debajo.
- Al cambiar a Publicaciones el feed **no se desmonta, se pausa** (`Feed` acepta
  `paused`): si se desmontara, el vídeo seguiría sonando por detrás y al volver
  cada uno habría perdido su sitio. Con `paused`, `active` se apaga en todas las
  tarjetas y el efecto de reproducción pausa y rebobina la que estaba puesta.
- La barra es `position: fixed`. El alto vive en la variable `--tabbar-h`
  (`index.css`, 72px) y tanto `.app` como `.reels`/`.reel` lo descuentan para que
  el feed no quede tapado. Con las etiquetas en dos líneas la barra mide ~69px,
  de ahí el presupuesto de 72. Si cambias el padding de `.tabbar` o el tamaño de
  `.tabbar-label`, actualiza `--tabbar-h` o el último reel se cortará por abajo.
- El feed es la única vista sin `padding` ni `max-width` (clase `app-feed`): el
  reel ocupa toda la pantalla y la barra flota encima.
- La barra se **pliega en las salas**. Al entrar en cualquier pantalla que no
  sea el panel principal (`isRoomView` en `lib/rooms.js`), `.tabbar` recibe
  `.tabbar--hidden`: baja fuera de la pantalla en 0,26 s, deja de recibir toques
  y se oculta también para el teclado (`visibility: hidden` retrasada lo justo
  para que la transición se vea). La flecha de regreso de la sala la vuelve a
  subir. Mientras está plegada, `.app-room` devuelve su hueco al contenido (deja
  18 px + área segura), así que la sala gana altura en vez de quedar tapada. Los
  feeds (Inicio y Facetak) no se pliegan: son la misma superficie que el panel
  principal y, sin barra, no habría forma de salir de ellos. Si añades una vista
  nueva, clasifícala en `lib/rooms.js` y comprueba que tiene su flecha de
  regreso: `test/rooms.test.js` cubre la lista.
- Las pantallas que cuelgan del perfil (Ajustes, Monedero, Verificación, Salud)
  reciben `onBack` y pintan su cabecera con `.screen-head`. Respeta ese patrón:
  sin botón de volver, el usuario queda atrapado (no hay historial de router).

## Seguridad del usuario: bloquear y reportar

Dos caras del mismo problema, en `backend/src/services/safetyService.js` y
`frontend/src/components/ReportDialog.jsx` / `BlockDialog.jsx`.

- **Bloquear es mutuo, y en las dos direcciones.** `getBlockedCreatorIds`
  (`feedService.js`) devuelve los que bloqueé **y** los que me bloquearon: el
  feed filtra por los dos lados. El chat (`isBlockedBetween`) ya lo hacía así.
  Si el feed mirara solo "a quién bloqueé", quien bloquea desaparecería del otro
  pero seguiría viendo al que lo bloqueó, que es justo lo contrario de lo que
  espera cualquiera que pulse "bloquear". Al bloquear también se corta el
  seguimiento en ambos sentidos.
- **Reportar dos veces lo mismo no crea dos filas.** Hay un índice único
  `{reporter, targetType, targetId}` y `createReport` hace `upsert`: la segunda
  vez actualiza el motivo y devuelve el estado a `open`. Un doble toque no debe
  inflar la cola de moderación.
- **No se puede reportar el propio contenido.** Lo corta el servicio, no la
  ruta, porque los diálogos de vídeo y de perfil comparten esa puerta.
- **El reporte es anónimo para el reportado:** `listMyReports` filtra por
  `reporter`, así que solo ve los suyos.
- **La cola de reportes se ve en el panel de administración** (`AdminPanel.jsx`,
  sección "Reportes", con filtro por estado). Antes el reporte llegaba a la base
  de datos y no a ninguna pantalla: un agujero negro.
- Los motivos son una lista cerrada (`REASONS` en `routes/safety.js`, el mismo
  enum en el esquema). Un motivo inventado se rechaza en la validación y en el
  modelo, para que la cola se pueda agrupar.
- Regresión: `backend/test/safety.test.js` (18 casos) y el recorrido con
  navegador real `npm run e2e:explore`.

### Huellas de contenido bloqueado (`BlockedHash`)

- La subida calcula el SHA-256 del archivo en streaming
  (`moderationHashService.hashFile`) y lo guarda en `Video.contentHash`. Se
  consulta contra `BlockedHash` **antes** de cualquier otra comprobación:
  reenviar el mismo archivo falla con 403 y el temporal se borra, así que no
  queda ni un vídeo a medias ni un archivo ocupando disco.
- **Rechazar un vídeo en el panel añade su huella a la lista.** Ese es el bucle
  que hace útil el filtro: sin él, el mismo contenido volvía a entrar con otro
  título o desde otra cuenta y había que revisarlo otra vez.
- La lista se administra en `/api/admin/blocked-hashes` (GET/POST/DELETE): sirve
  para cargar contenido conocido de fuera y para deshacer un bloqueo.
- `contentHash` **no sale en la API**: se borra en el transform del modelo y en
  `feedService` (el feed viene de `aggregate` y no pasa por el transform).
- Regresión: `backend/test/moderation-hash.test.js`.

## Ranking del feed: `rankingBonus` no es un contador

- La afinidad por etiquetas se suma al ranking como likes-equivalentes. Antes se
  inyectaba sobre el campo `likes`, y como el bonus es `TAG_BONUS / weights.like`
  (no entero), la API devolvía likes fraccionarios —el feed llegó a mostrar
  `333.3333333333333`—. Ahora viaja en `rankingBonus`, el ranker lo suma en
  `computeEngagement`, y `feedService` lo elimina antes de responder. Si añades
  otra señal de ranking, dale su propio campo y bórralo al salir del servicio.

## Precarga del feed: solo la ventana caliente descarga

- `frontend/src/lib/video.js` expone `attachVideoSource(el, video, { autoLoad })`,
  que devuelve `{ setLoading, destroy }`. El reproductor se crea una vez por
  fuente y **sin pedir nada**: con `autoLoad: false` no sale ni el manifiesto ni
  los segmentos hasta que el feed dice que la tarjeta está cerca. Encender pide
  el manifiesto la primera vez (`loadSource` + `attachMedia`) y reanuda
  (`startLoad`) las siguientes; apagar llama a `stopLoad`.
- `isWarm(index, activeIndex)` define la ventana: la tarjeta visible, la de atrás
  y las `PRELOAD_AHEAD` (2) siguientes. Fuera de ella la tarjeta se queda con su
  miniatura (`preload="none"`).
- Por qué: el feed monta todas las tarjetas a la vez y hls.js, por su cuenta,
  bajaba segmentos de todas. Medido con 8 tarjetas y HLS real: al cargar solo
  piden v0–v2; al bajar a la tercera entran v3–v5; las de más abajo no piden
  nada.
- Regresión: `frontend/test/video-hls.test.js` (sustituye hls.js por un doble
  con `module.register`) y `frontend/test/video.test.js`.

## Que una llamada se note (tono, burbuja y aviso)

Una llamada que solo cambia de pantalla no sirve: si nadie mira, no se entera.
Tres piezas, en `frontend/src/lib/ringtone.js`, `CallOverlay.jsx` y
`NotificationPrompt.jsx`:

- El tono se genera con Web Audio, sin ficheros de audio que descargar. Suena en
  `incoming` (entrante) y `ringing` (saliente), y para en cualquier otro estado.
  El efecto vive en `CallContext` y depende solo de `status`, así que colgar,
  rechazar o contestar lo apaga sin casos especiales.
- **El navegador bloquea el audio hasta el primer gesto.** Sin `unlockAudio()` en
  el primer `pointerdown`/`keydown`, el timbre sonaría mudo justo cuando más
  falta hace. El desbloqueo se engancha una sola vez y se quita solo.
- `startRingtone` es idempotente y `stopRingtone` cancela sus temporizadores: dos
  arranques no apilan dos tonos ni dejan un intervalo vivo. `isRinging()` y el
  evento `taktak:ringtone` existen para observarlo desde las pruebas (Vite sirve
  el módulo con sufijo de versión, así que un `import` desde el test obtendría
  una segunda copia con estado propio: hay que escuchar el evento, no importar).
- La **burbuja** (`minimized`) mantiene el `<audio>` remoto montado. Sin él, al
  minimizar se desmontaría el elemento y una llamada de voz quedaría muda; el
  efecto que engancha el stream depende de `minimized` justo por eso.
- El **aviso de notificaciones** (`NotificationPrompt`) es una tarjeta flotante,
  no un modal: se puede seguir usando la app sin atenderlo. El descarte se
  recuerda por cuenta. En iOS sin la app en la pantalla de inicio no se muestra,
  porque ahí el push no existe y el aviso solo confundiría.
- **Una llamada con la app cerrada REPICA, no suena una vez.** Un push suelto se
  queda en un pitido; WhatsApp repica hasta que contestas. Para imitarlo hacen
  falta las dos mitades, y con una sola no funciona:
  - El servidor **reenvía** el aviso cada pocos segundos mientras la llamada
    siga viva (`startRinging` en `liveSockets.js`, intervalo
    `CALL_RING_INTERVAL_MS`, 5 s por defecto). Se para al aceptar, rechazar,
    colgar, al caducar (mismo TTL que la invitación pendiente) y cuando el
    receptor vuelve a la app (ahí ya suena el tono de dentro y el push sobraría).
  - El payload lleva `renotify: true` **y** el service worker lo reenvía a
    `showNotification`. Sin `renotify`, Android reemplaza la notificación con el
    mismo `tag` **en silencio**: el teléfono se queda mudo tras el primer pitido
    y parece que el arreglo no funcionó. `renotify` sin `tag` tampoco hace nada.
  - El `sw.js` se sirve con `max-age=0` (revalida en cada visita), así que la
    corrección llega al teléfono sin reinstalar nada. Si un arreglo del timbre
    "no llega", mira primero que el `sw.js` servido lo incluya.
- Sin suscripción push no hay forma de despertar un dispositivo dormido; esa era
  la causa real de que la app no estuviese "activa" para llamadas entrantes. El
  aviso es la vía para conseguir esa suscripción sin pasar por Ajustes.

## Que la llamada responda al volumen

En una llamada por navegador la voz remota es un `MediaStream` que se reproduce
en un `<audio>`. En varios móviles los botones de volumen del teléfono no bajan
ese flujo, así que bajar el volumen durante una llamada parecía no hacer nada.
Tres piezas lo resuelven:

- **Control propio** (`CallOverlay.jsx`, `.call-volume`): un deslizador que
  escribe el volumen del elemento de audio. Es el arreglo que siempre funciona,
  porque no depende del sistema. El valor vive en `CallContext` (`volume`) y se
  acota en `clampVolume` (`lib/sound.js`) para que nunca salga de `[0, 1]`; un
  dato ausente se resuelve al máximo, no a cero.
- **Sesión de audio** (`applyAudioSession`): mientras hay llamada se declara
  `navigator.audioSession.type = 'play-and-record'`. Es lo que hace que el móvil
  trate el audio como una conversación y no como música de una pestaña, de modo
  que los botones del teléfono sí la regulen. La API solo existe en Safari; si
  falta, la función no hace nada y la app sigue igual. Al colgar se vuelve a
  `'auto'` para no retener el canal de comunicación.
- **El feed se calla durante la llamada** (`shouldPauseFeed` en `lib/sound.js`,
  usado por `Home.jsx`): sin esto el vídeo de fondo seguiría sonando y los
  botones de volumen acabarían regulando el vídeo en vez de la voz. El feed se
  pausa con cualquier estado de llamada, no solo con la llamada activa.

Además, el `<video>` remoto va siempre `muted`: el stream lleva audio, pero se
reproduce en el `<audio>` para que el control de volumen no tenga que perseguir
dos copias del mismo sonido.

Verificación: `npm run e2e:calls` (dos navegadores reales; tono entrante y
saliente, parada al aceptar, audio remoto, control de volumen que baja de verdad
el volumen del audio, vídeo remoto silenciado, burbuja con vídeo y audio vivos) y
`npm run e2e:notifications` (el aviso aparece, explica que sonará con la app
cerrada y desaparece con el permiso concedido).

## Actividad: avisos de regalos, seguidores, me gusta y comentarios

Antes, un regalo desde el vídeo movía las monedas en silencio: `sendGift` no
emitía nada y no existía modelo de avisos, así que el creador no se enteraba de
que le habían regalado hasta que abría el monedero. Lo mismo con seguidores,
me gusta y comentarios. Está en `models/Notification.js`,
`services/notificationService.js`, `routes/notifications.js`, y en el frontend
`components/Activity.jsx` más la campana de `Navigation.jsx`.

- **Un único punto de entrada, `notificationService.notify()`.** Crea el aviso,
  lo entrega por socket a `userRoom(recipientId)` como `notification:new` y, si
  el destinatario no está conectado, manda un push. Los cuatro emisores (regalo
  en `routes/wallet.js`, follow en `routes/user.js`, me gusta en
  `routes/video.js`, comentario y respuesta en `services/commentService.js`)
  llaman a esa función en vez de hablar con el socket directamente.
- **Nunca se avisa a uno mismo.** El filtro está en el servicio, no en cada
  emisor: darle me gusta a tu propio vídeo o comentarte es normal y no debe
  llenar tu propia campana.
- **El aviso va después del efecto, nunca antes.** En el regalo se llama cuando
  el dinero ya se movió, y el importe que se enseña es el `result.amount` que
  devolvió `sendGift`, no lo que pidió el cliente. Si el aviso falla, el regalo
  sigue hecho; al revés se anunciaría un regalo que quizá no se cobró.
- **Al quitar un me gusta no se avisa.** Solo en el `liked` (alta); el `unlike`
  no emite. Avisar de un "ya no me gusta" sería ruido.
- **En las respuestas, el destinatario es el autor del comentario padre**, no el
  creador del vídeo: es con quien se está hablando. Por eso `commentService`
  selecciona también `author` al cargar el padre.
- **El contador de la campana se siembra del servidor** (`GET
  /api/notifications/unread-count`) y luego sube con cada `notification:new`. No
  se incrementa a ciegas con cada evento: si el usuario lee desde otro
  dispositivo, al volver a la pestaña el número se recalcula.
- **`?view=activity` abre la pantalla directamente.** Es la URL que lleva el
  push de un aviso, y se lee una sola vez al arrancar (en `App.jsx`). Sin esto,
  tocar la notificación abriría el feed y el usuario tendría que buscar el aviso
  a mano; el push de llamadas ya dependía de que el frontend leyese la URL, así
  que este era un hueco real, no una comodidad.
- El push de un aviso **no es una llamada**: usa `type: 'activity'` y el título
  es el nombre de quien actuó. `pushService` reserva `incomingCallPayload` para
  las llamadas; no mezcles ambos formatos o el service worker mostraría el aviso
  equivocado.

Verificación: `backend/test/notifications.test.js` cubre los cuatro tipos, el
filtro de uno mismo, el contador, el marcado como leído, el aislamiento entre
cuentas, la paginación por cursor y la entrega en vivo por socket con clientes
reales (`socket.io-client`).

## Facetak (la sección estilo Facebook, antes "Muro")

TAK TAK es una sola aplicación con tres secciones grandes, cada una inspirada
en una app conocida: el feed vertical (como TikTok), el chat WhaTaka (como
WhatsApp) y **Facetak** (como Facebook, antes llamado "Muro"), una sección social de publicaciones con
adjuntos, me gusta y comentarios. Facetak es `models/Post.js`,
`models/PostComment.js`, `services/postService.js`, `routes/posts.js`
(`/api/posts`) y, en el frontend, `components/Wall.jsx` con su pestaña en
`Navigation.jsx`.

- **Facetak tiene dos pestañas: Publicaciones y Marketak.** `Wall.jsx` monta un
  selector (`.wall-sections`) y renderiza `components/Marketak.jsx` en la
  segunda. Publicaciones es lo de siempre; Marketak se describe más abajo.
- **Facetak es de lectura pública.** `GET /api/posts` y los comentarios no piden
  sesión: un visitante puede leer Facetak sin cuenta, como el feed. Publicar,
  dar me gusta, comentar y borrar sí requieren sesión. Sin ella, `Wall.jsx`
  enseña Facetak pero esconde la caja de publicar y muestra `.wall-login-hint`.
- **`?view=wall` es el enlace de Facetak.** Los avisos de Facetak apuntan ahí, igual
  que `?view=activity`. Se lee una sola vez al arrancar, en `App.jsx`.
- **Los adjuntos se suben a `uploads/wall/`** por `POST /api/posts/attachments`
  (multipart, campo `file`), con la misma allowlist de `lib/attachments.js` que
  el chat: imagen o vídeo. El archivo se sube **al elegirlo**, no al publicar,
  para poder ver la vista previa y para que publicar no dependa de una subida
  lenta. El adjunto que se guarda en la publicación tiene que ser de nuestra
  propia subida (`/uploads/wall/`), no una URL externa: si no, Facetak sería un
  escaparate de contenido ajeno.
- **El me gusta es idempotente** (`$addToSet` sobre `likedBy` y `$inc` sobre
  `likes` en la misma operación). Repetir el toque no infla el contador. Mismo
  patrón que los me gusta de vídeo.
- **Los avisos de Facetak son tipos propios**: `post_like` y `post_comment`, no
  los `like`/`comment` del vídeo. El texto de un aviso es fijo por tipo ("le
  gustó tu publicación"), así que reusar el del vídeo diría "le gustó tu vídeo"
  cuando fue una publicación, que es falso. `Activity.jsx` tiene que conocer los
  tipos nuevos o caen en el genérico "hizo algo".
- **Al tocar un aviso de Facetak se abre Facetak**, no el vídeo ni el perfil: la
  publicación no tiene pantalla propia. `Activity` recibe `onOpenWall` para eso.
- **Borrar es lógico y solo del autor o un admin**, y conserva el hueco en el
  hilo igual que en los comentarios de vídeo.

Verificación: `backend/test/posts.test.js` (publicar texto y adjunto, lectura
pública, me gusta idempotente, comentar, avisos propios, borrado por autor y por
admin) y `frontend/test/e2e-wall.mjs` (dos navegadores reales: publica texto y
foto, el otro la ve, da me gusta —que no se infla al repetir—, comenta, llegan
los avisos, el autor borra y un visitante sin cuenta no puede publicar).

## Marketak (el mercado de segunda mano, dentro de Facetak)

Marketak es el mercado de segunda mano de TAK TAK, como el Marketplace de
Facebook: se publica un anuncio con fotos, precio y zona, y el comprador
contacta al vendedor por WhaTaka. Vive **dentro de Facetak** como una segunda
pestaña, no como sección propia. Es `models/Listing.js`,
`services/listingService.js`, `routes/listings.js` (`/api/listings`) y, en el
frontend, `components/Marketak.jsx` (que monta `Wall.jsx`) con sus helpers en
`lib/market.js`.

- **El precio va en TTC**, la moneda que ya existe en toda la app. Marketak **no
  cierra el pago**: el comprador escribe al vendedor por WhaTaka y acuerdan la
  entrega. Guardar el dinero en depósito exigiría un arbitraje de disputas que
  el producto todavía no tiene, así que no se finge que exista.
- **Marketak es de lectura pública.** `GET /api/listings` y el detalle no piden
  sesión, igual que Facetak. Publicar, marcar como vendido y borrar sí la piden.
- **Las fotos se suben a `uploads/market/`** por `POST /api/listings/photos`
  (multipart, campo `file`), con la allowlist de `lib/attachments.js` y **solo
  imágenes**. La foto que se guarda tiene que ser de nuestra subida
  (`/uploads/market/`); una URL externa se rechaza (400) para que Marketak no sea
  un escaparate de contenido ajeno. Máximo 8 fotos por anuncio.
- **La categoría es un `enum`, no texto libre.** `Listing.CATEGORIES`
  (`electronica`, `ropa`, `hogar`, `vehiculos`, `servicios`, `mascotas`, `otros`)
  lo comparte el modelo y el servicio; `lib/market.js` pone las etiquetas en
  español. Con texto libre, "celulares" y "celu" acabarían siendo categorías
  distintas y el filtro dejaría de servir.
- **La búsqueda usa una expresión regular escapada**, no `$text`: `$text` exige
  un índice de texto y no busca por subcadenas, que es lo que espera quien
  escribe "bici" y quiere ver "bicicleta". El patrón se escapa para que un `.*`
  escrito por el usuario no recorra la colección entera.
- **`sold` no borra el anuncio:** queda visible como vendido, para que el
  vendedor no tenga que republicarlo y quien lo buscaba sepa que se cerró. Solo
  el vendedor o un admin pueden marcarlo o borrarlo; la comprobación va en el
  servicio, no solo en la interfaz.
- **El detalle cuenta una visita** (`views`) al abrirlo, no al pintarlo en la
  cuadrícula: contar cada aparición inflaría el número sin que nadie lo mire.
- **"Escribir al vendedor" abre WhaTaka** con esa persona. `Marketak` recibe
  `onMessage`, que en `App.jsx` es `messageCreator` (el mismo que usa el feed), y
  `Wall.jsx` lo reenvía. Sin ese cableado el botón no haría nada.

Verificación: `backend/test/listings.test.js` (lectura pública, validaciones de
título/precio/categoría, foto propia vs externa, filtro por categoría, búsqueda,
contador de visitas, marcar vendido, permisos de borrado) y
`frontend/test/e2e-marketak.mjs` (dos navegadores reales: Ana publica con foto,
Beto lo encuentra buscando, abre el detalle, escribe al vendedor y Ana lo marca
vendido).

## Inicio de sesión con Facebook

Además de Google y el correo, la portada ofrece **"Continuar con Facebook"**,
siguiendo el mismo patrón que el botón de Google.

- **El SDK del navegador entrega un token de acceso opaco, no un JWT.** Por eso
  `services/facebookService.js` **verifica el token contra el Graph API**
  (`debug_token`) antes de fiarse de él. Un token sin verificar sería una puerta
  abierta: cualquiera podría mandar el token de otra app.
- **La comprobación clave es `data.app_id` igual a nuestro App ID.** Es el
  equivalente al `aud` de Google: impide que un token emitido para *otra*
  aplicación sirva para entrar aquí. Además se exige `data.is_valid`.
- **El perfil se lee del Graph API**, no del cliente: el navegador no decide
  quién eres. El correo solo llega si la app tiene el permiso `email` y la
  persona lo autorizó, así que su ausencia es normal.
- **Enlazar con una cuenta existente exige el correo verificado.** Igual que con
  Google: si Facebook no devuelve el correo, no se toca una cuenta que ya exista
  con esa dirección. Se identifica por `User.facebookId` (id estable de
  Facebook), no por el correo.
- **Cierre si no está configurado.** Sin `FACEBOOK_APP_ID`/`FACEBOOK_APP_SECRET`
  el endpoint responde 503 y `/auth/providers` lo marca como no disponible, así
  que el botón no se ofrece. El CSP permite `connect.facebook.net` (script),
  `graph.facebook.com` y `www.facebook.com` (conexión); sin eso el botón falla
  en el navegador aunque el backend esté bien.
- **El Graph API se puede apuntar a un servidor falso** con
  `FACEBOOK_GRAPH_BASE`, igual que Stripe, para probar la ruta de extremo a
  extremo sin salir a internet.

Verificación: `backend/test/facebook.test.js` (cerrado sin configurar, token
inválido, token de otra app, alta nueva, enlace con cuenta existente, providers)
y `frontend/test/auth-form.test.js` para las reglas de la portada.

## Directo del creator (SFU con mediasoup, reserva a malla)

El directo de un TAK Creator es audio **y vídeo** en grupo, con la rejilla al
estilo de TikTok Live: se ve al anfitrión en una ventana algo más grande arriba
y a los invitados repartidos debajo, hasta veinte. Está en
`VoiceRoomContext.jsx`, `LiveStage.jsx`, `VoiceRoomBar.jsx`, `VoiceRoomAudio.jsx`,
`frontend/src/lib/sfuClient.js`, `frontend/src/lib/liveGrid.js`,
`backend/src/services/sfuService.js` y la sección `voice:*` de
`backend/src/services/liveSockets.js`.

- **Es un SFU, no una malla.** Cada participante sube UN flujo de audio y otro de
  vídeo, y el servidor (`mediasoup`) los reenvía a quien los pida. El coste de
  subida no crece con el número de personas, así que aguanta salas de cientos.
  Una malla haría que cada móvil subiera un flujo por cada uno de los demás (con
  20 personas, 19 flujos por tipo), que es lo que no escala.
- **El anfitrión es el dueño del creator**, no quien entra primero. Al montar la
  sala se fija `voiceRoomHosts` y `voice:joined` lo entrega como `hostId`; el
  aforo de invitados viaja como `guestLimit`. El anfitrión no cuenta para el
  aforo: si la sala está llena y él vuelve, entra igual. El cliente pinta su
  ventana con `.live-tile.host` (más grande, arriba) y la marca "Anfitrión".
- **El modo es de la sala, no del participante.** El primero que entra decide
  (`sfu` si el servidor lo tiene disponible, `mesh` si no) y los demás se
  adaptan; el modo viaja en `voice:joined.mode`. Si cada uno eligiera por su
  cuenta, una sala mixta quedaría sorda: quien espera ofertas de malla no las
  recibe y quien espera productores del SFU tampoco. La cabecera del directo y la
  barra muestran el modo ("grupo" o "directo").
- **La malla sigue existiendo como reserva.** Si `mediasoup` no está instalado o
  el worker no se descargó, `sfuService.isAvailable()` es `false` y la sala cae
  a malla sin más. Degradar es mejor que romper. El cliente puede pedir malla
  explícitamente (`voice:join { mesh: true }`), que es lo que usan los tests.
- **Un solo sentido de negociación en malla.** Quien entra es siempre quien
  ofrece, a cada uno de los que ya estaban (`voice:joined` trae `peers`). Los que
  ya estaban esperan la oferta. Sin esta regla, dos ofertas simultáneas se pisan.
- **La autorización va contra la base de datos**, igual que el feed REST: el
  handler `voice:join` busca el squad por `slug` y comprueba la membresía si es
  privado. El nombre de la sala sale de `squad.voiceRoom` (fijado en el servidor
  al crear), nunca de un string del cliente. La señalización de malla
  (`voice:offer`/`answer`/`ice`) solo se reenvía a alguien de la misma sala y
  solo si la sala está en modo malla. Los eventos del SFU usan acuse de recibo y
  operan sobre la sala del socket, así que un socket no puede tocar los
  transportes de otra.
- **El SFU se apaga solo cuando nadie está dentro**: al quedar vacía, la sala
  cierra su router. Al desconectar, el socket libera sus transportes y
  productores (`sfuService.removeParticipant`), o quedarían consumiendo puertos.
- **El audio vive en su propio componente** (`VoiceRoomAudio.jsx`, montado en
  `App.jsx` junto a `CallOverlay`). No puede colgar ni de la barra (que se oculta
  al abrir la rejilla) ni de la rejilla (que se cierra al minimizar): en los dos
  casos el `<audio>` se desmontaría y la voz se cortaría. Por eso se puede seguir
  en el feed mientras hablas.
- **La rejilla se abre al entrar y se minimiza a la barra** (`LiveStage` +
  `stageOpen` en el contexto). Al minimizar, la barra flotante queda con los
  controles de cámara, micro, reabrir y salir. El vídeo se pinta en las ventanas;
  el sonido, en los `<audio>` ocultos (`.voice-audio`).
- **`frontend/src/lib/user.js` normaliza el id del usuario** (`_id` ?? `id`). Sin
  esto `user.id` es `undefined` y el anfitrión no se reconocería a sí mismo en la
  rejilla (ni funcionarían los avisos de una vez por cuenta).

Configuración del SFU (`backend/src/config/env.js`, todas por variable de
entorno): `SFU_ENABLED`, `SFU_ANNOUNCED_IP` (en producción TIENE que ser la IP
pública o los clientes no conectan), `SFU_LISTEN_IP`, `SFU_RTC_MIN_PORT` /
`SFU_RTC_MAX_PORT` (hay que abrirlos en el cortafuegos), `SFU_WORKERS`,
`SFU_MAX_PARTICIPANTS` y `LIVE_GUEST_LIMIT` (tope de invitados, por defecto 20).

Verificación: `npm run e2e:voice-room` (navegadores reales; con SFU prueba tres
participantes: entran al directo, se abre la rejilla con la ventana del anfitrión
marcada, todos oyen y **ven** a todos, el audio sobrevive al minimizar y al
cambio de pestaña, el silencio se propaga y al salir el par desaparece) y
`backend/test/voice-room.test.js` (autorización, host y aforo, modo de la sala,
señalización SFU con acuse de recibo, códec de vídeo, aislamiento entre salas y
limpieza al desconectar). La disposición de la rejilla se prueba aparte, sin
navegador, en `frontend/test/liveGrid.test.js`.

## Métodos de pago guardados (tarjeta)

El usuario registra su tarjeta una vez y luego paga en un toque. Pantalla:
`frontend/src/components/PaymentMethods.jsx`, vista `metodos-pago` en `App.jsx`,
alcanzable desde Monedero y desde la tienda.

- **El número de tarjeta NUNCA entra en TAK TAK.** Stripe.js lo manda del
  navegador directo a Stripe con la clave publicable (`/api/payments/config` la
  sirve); al backend solo llega un `pm_...`. De la tarjeta se guardan marca,
  últimos 4 y caducidad, y siempre leídos de Stripe
  (`stripeService.retrievePaymentMethod`), nunca del cliente. Guardar el número
  metería al proyecto en PCI-DSS y un vuelco daría tarjetas usables.
- **Cobrar y acreditar están separados.** `POST /methods/:id/pay` lanza el cargo
  (`chargeStoredPaymentMethod`) pero NO acredita monedas:
  eso lo hace el webhook del proveedor. Acreditar en la respuesta regalaría
  monedas si el banco rechaza el cargo después.
- **El importe sale del catálogo del servidor** (`env.coinPackages`), nunca del
  cliente, igual que en el checkout.
- **Clave de idempotencia** por (usuario, método, paquete, minuto) en cabecera
  (`Idempotency-Key` en Stripe): un doble clic no cobra dos veces.
- **Propiedad**: todas las consultas filtran por `user`; conocer el id de otro no
  permite ver, cobrar ni borrar (test de aislamiento).
- **Baja**: primero se revoca en Mongo y luego se intenta desvincular del
  proveedor. Si esa llamada falla, el método ya no se puede cobrar y la limpieza
  se reintenta después.
- **Cliente de Stripe**: se crea perezosamente en `paymentRefs.stripeCustomerId`
  (campo `select: false`). Un cobro `off_session` exige que la tarjeta cuelgue de
  un cliente; sin él Stripe lo rechaza.

Config (`backend/.env`): `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`,
`STRIPE_WEBHOOK_SECRET`, `STRIPE_API_BASE` (para tests).

Tests: `backend/test/payment-methods.test.js` contra un servidor falso real
(`backend/test/fakeProviders.js`) que se levanta en localhost y al que se apunta
`stripeApiBase`. Es un HTTP de verdad, no un doble de funciones,
así que ejercita form-encode, cabeceras y parseo. `stripeApiBase` se lee en cada
llamada (`apiBase()`), no al cargar el módulo, para que el test pueda
redirigirlo. Frontend: `frontend/test/stripe.test.js` sobre la lógica de
`saveCardWithStripe`, que recibe el cliente de Stripe por parámetro para poder
probarla sin descargar Stripe.js.


## La CSP no puede quedarse en la de helmet por defecto

`app.js` monta `helmet()` con una CSP a medida y `useDefaults: false`. **No la
cambies por `helmet()` a secas**: la CSP por defecto trae `default-src 'self'`
sin excepciones y eso rompe dos cosas que la app sí usa.

- **`media-src` necesita `blob:`.** hls.js no reproduce HLS con un
  `<video src="algo.m3u8">`: descarga los segmentos y los inyecta en el elemento
  mediante un Blob (MSE). Con la CSP por defecto el navegador bloquea `blob:` y
  **ningún vídeo transcodificado se ve**, aunque el `.m3u8` y los segmentos se
  sirvan con un 200. El síntoma engaña: el reproductor queda mudo en
  `readyState 0` y `error.code 4` sin ningún error de red, porque la petición
  sí llegó bien; lo que se bloquea es el Blob.
- **`script-src` necesita `js.stripe.com` y `accounts.google.com`.** Sin eso no
  se carga Stripe (comprar monedas) ni el botón de alta con Google. Se veía en
  consola como "Failed to load Stripe.js".
- `connectSrc` lleva `wss:` porque el chat y las llamadas van por WebSocket.

Lo que **no** se relaja: nada de `unsafe-eval`, `object-src 'none'`,
`frame-ancestors 'self'` y `data:` solo para imágenes y fuentes, nunca para
scripts. Tres pruebas en `security.test.js` fijan esto; si alguien vuelve a la
CSP por defecto, fallan y explican por qué.

Esto no se detectó durante mucho tiempo porque los vídeos de prueba eran
archivos falsos de un byte: sin un vídeo real, el reproductor fallaba igual con
CSP y sin ella y la causa quedaba tapada.

## Un icono sin importar deja la pantalla en blanco

Vite no avisa de un identificador libre: `<IconCoin />` sin importar compila y el
fallo aparece en el móvil al abrir esa pantalla ("IconCoin is not defined" y la
pantalla entera en blanco, que es como se rompió la mesa de POKERTAK una vez).
`npm test` incluye `test/icons-imported.test.js`, que recorre los componentes y
comprueba que cada `<IconX>` está importado y que existe en `icons.jsx`. Antes de
tocar iconos, ejecuta `node --test test/icons-imported.test.js` y, después de
desplegar, abre la pantalla tocada: el build en verde no prueba nada.

## POKERTAK: la mesa es una sala de caras

La mesa reutiliza la sala de voz del creator (`useVoiceRoom`) y pinta la cara de
cada jugador con `localStreamRef` (la tuya) y `remoteVideoStreamsRef` (las de los
demás). Consecuencia práctica: **si la sala se abrió sin cámara, la mesa no
tiene nada que enseñar**. Por eso:

- `enableCamera()` (en `VoiceRoomContext`) pide la cámara si la sala se abrió
  solo con micrófono, la añade al stream local y la publica: productor nuevo en
  SFU y `addTrack` + oferta de renegociación en la malla. `toggleCamera()` no
  sirve para esto, porque solo enciende una pista que ya existe.
- La mesa llama a `enableCamera()` una vez al abrirse si la cámara estaba
  apagada, y la cabecera lleva micro y cámara de 44 px con el estado en rojo.
- La fase y el bote salieron de la cabecera: ya están en el tapete y en el pie,
  y el hueco es justo el que necesitan los dos botones en un móvil de 390 px.
- La mesa de prácticas no abre sala de voz ni pide permisos: no lleva estos
  botones.
- **Tira de cámaras (`PokerFaces`, `.ptak-faces`)**: encima del tapete, una fila
  con la cara de cada persona de la sala (tú primero, luego los sentados por
  orden de asiento y al final quien mira sin asiento). Es la "PokerFace" de la
  maqueta nueva y la forma de verse sin dejar de mirar las cartas. Se desplaza
  en horizontal; no se pinta en la mesa de prácticas.
- **Ningún `<video>` de la mesa ni de la rejilla del directo lleva sonido.** La
  voz la reproduce `VoiceRoomAudio` (un `<audio>` por par, montado en `App`). Si
  la ventana también sonara, el par se oiría dos veces con un desfase de milisegundos:
  se probó con dos navegadores y salían dos pistas de audio para la misma persona.
- Los errores de la sala (`Creator no encontrado`, `El directo está lleno`, `Sin
  cámara: entras solo con voz`) se pintan en la mesa: antes se perdían y el
  jugador veía los asientos sin cara sin saber por qué.

## Despliegue (Docker y Render)

Las imagenes de `backend/` y `frontend/` construyen y arrancan. Trampas que ya
costaron tiempo, por si reaparecen al tocar los Dockerfiles:

- La base del backend es Debian (`node:20-slim`), no Alpine. `mediasoup` no
  publica binario para musl, asi que npm intentaba compilarlo desde fuente y el
  build moria con `python: not found`.
- Los `COPY` llevan `--chown=node:node`. El repo deja los fuentes en 660 y el
  usuario `node` no podia leerlos (`EACCES` al abrir `src/index.js`).
- `/app/uploads` se crea y se cede a `node` antes de bajar privilegios, o el
  disco persistente no es escribible.

nginx usa plantilla (`envsubst`) para que la misma imagen sirva en Compose y en
Render. `PORT` es el puerto de escucha, `BACKEND_URL` la URL completa del
backend y `RESOLVER` el DNS que resuelve ese nombre: `127.0.0.11` en Docker (el
unico que conoce el nombre del servicio) y `1.1.1.1` en Render. El destino se
guarda en una variable (`$backend_upstream`) para que nginx lo resuelva en cada
peticion; con la forma directa lo resuelve al arrancar y, si la API aun no
existe, el frontend no levanta. Al usar variable hay que declarar `resolver`, y
si el DNS no conoce el nombre el proxy devuelve 502.

Render se define en `render.yaml` (dos servicios, plan gratuito). La base de
datos no esta ahi: la app usa transacciones y eso exige un replica set, asi que
Mongo va en Atlas y su cadena se pasa en `MONGODB_URI`. En el plan gratuito no
hay disco persistente, por eso no se declara: los videos subidos se pierden en
cada despliegue. Con `SFU_ENABLED=false` (Render no da UDP) las llamadas usan el
modo malla. El frontend apunta a la URL publica de la API porque su nginx
resuelve con DNS publico.

### GitHub Pages no puede ejecutar esta app

`taktakmessenger.github.io` sirve la rama `gh-pages`, que es solo el build
estatico. No hay servidor: las llamadas a `/api` no tienen a quien llegar, asi
que la pantalla de entrada se queda parada. No es un fallo que se arregle ahi,
es que Pages no ejecuta backend. La app necesita un servicio como el de Render.

### Metodos de entrada

`GET /api/auth/providers` decide que botones funcionan. Con todo apagado
(`google:false`, `facebook:false`, `sms:false`, `email:false`) la pantalla de
entrada sigue ofreciendo correo y telefono: el registro por correo funciona y el
codigo de verificacion se imprime en consola (`MAIL:dev`) y se muestra en
pantalla si no hay proveedor de SMS. Para activarlos: `GOOGLE_CLIENT_ID`,
`FACEBOOK_APP_ID`/`FACEBOOK_APP_SECRET` (login con Facebook), `SMS_PROVIDER=twilio`
con `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN`/`TWILIO_FROM_NUMBER`, y el correo
con las variables SMTP.

## Keep-alive: por que el servicio no se duerme

Render duerme un servicio web gratuito tras 15 minutos sin trafico de entrada y
la siguiente visita espera cerca de un minuto. `scripts/keepalive.js` pide la
aplicacion cada 10 minutos para que cuente actividad.

Va como **worker aparte**, no como un temporizador dentro de la API, y la razon
es que Render apaga la instancia que duerme: un `setInterval` dentro de ese
proceso muere con el y jamas podria despertarlo. El worker vive en otro
contenedor, sigue haciendo peticiones y es quien la despierta. Un worker
gratuito no se duerme.

### Cobrar el minado necesita POL, y se dice antes de intentarlo

Los TKC viven en Polygon (chainId 137) y el cobro es una transaccion normal: la
comision la paga la cartera del usuario. Sin POL, MetaMask/Trust rechaza la
firma con "insufficient funds for gas", que no dice cuanto falta ni que el
minado sigue pendiente.

`claimGasCost` (en `frontend/src/lib/takcoin.js`) calcula lo que cuesta el cobro
en ese momento: `eth_gasPrice` de la propia cartera x 150.000 de gas, con
`MIN_GAS[chainId]` como suelo. No se usa `getFeeData()` porque para Polygon
consulta gasstation.polygon.technology, que la CSP bloquea (dejaba un error en
consola en cada carga). Con el precio en la mano el panel enseña el saldo de
POL, avisa si no llega y **no** pide el vale ni abre la cartera: el vale se
gasta igual y el usuario se queda sin saber que hacer.

El precio del gas de Polygon baila entre 30 y 300 gwei el mismo dia: a 275 gwei
un cobro son ~0,041 POL; a 40 gwei, ~0,006. Por eso el numero se calcula, no se
fija. Si se quiere que el usuario no necesite POL nunca, la salida es un relé
(el backend manda la transaccion y paga el gas): el vale firmado ya lo permite.

### Barra inferior: dos filas y pestañas emergentes

La barra tiene diez botones en dos filas de cinco:

  Inicio  Juegos  Subir  Bandeja  Perfil        (destinos, pantalla completa)
  Explorar  Avisos  Tienda  Facetak  Live       (pestañas emergentes)

La primera fila cambia de vista como siempre. La segunda abre un `.app-sheet`
encima de la pantalla actual: el feed sigue montado detrás y al cerrar (X o la
flecha de vuelta de la propia pantalla) se vuelve donde se estaba, sin recargar
ni perder el vídeo. `App` guarda el panel abierto en `sheet` y reutiliza las
pantallas que ya existen; lo que abre otra sección cierra el panel antes de
navegar para no apilar capas. Las que piden cuenta (Avisos, Tienda, Live) abren
el acceso en vez de un panel vacío.

`--tabbar-h` (index.css) es la altura real de las dos filas: 124 px. El feed y
el relleno de las pantallas la usan para no quedar tapados, así que si cambian
las filas hay que volver a medirla. El overlay del reel suma además la cola de
las etiquetas (1,15 rem por debajo del disco) o "Compartir" desaparece detrás
de la barra.

### La BILLETERA vive en la barra superior

El boton esta en `AppTopBar` (`WalletButton`): en el feed con el nombre a la
vista, en Explorar y Actividad en icono, porque ahi la barra va a la derecha y
no cabe sin echarse encima del titulo. Conecta con `connectWallet` y lleva a la
tienda, que es donde estan el saldo, el minado y los enlaces de las carteras de
movil. El punto verde es que hay cuenta conectada (`eth_accounts`, sin pedir
permiso otra vez).

Facetak y TAK Live Creator salieron de la barra para hacerle sitio: siguen en el
menu del perfil, y Facetak tambien en la pestaña "Publicaciones" del feed.

### Arranque en frio: se espera, no se dice "no hay conexion"

Sin keep-alive el servicio se duerme a los 15 minutos y la primera visita espera
cerca de un minuto. Durante ese rato las peticiones no reciben respuesta, y la
app lo contaba como "no hay conexion con el servidor: comprueba tu red", que
manda al usuario a revisar su red por algo que se arregla esperando.

`frontend/src/lib/wake.js` pregunta por `/health` (publico, sin cache) al
arrancar. `ServerWakeGate` envuelve la app: si contesta, entra directa; si no,
enseña "Iniciando el servidor" y reintenta cada 2,5 s hasta dos minutos, con
estado aparte para "sin conexion" (cuando el propio movil esta offline). Las
pruebas de `frontend/test/wake.test.js` levantan servidores de verdad que fallan
las primeras peticiones: no hay dobles de `fetch` que digan nada del caso real.

### El limite de 750 horas decide la arquitectura

El plan gratuito da 750 horas de instancia al mes por espacio de trabajo. Dos
servicios encendidos 24/7 son unas 1440 horas: se agotan hacia el dia 15 y
Render suspende **todos** los servicios gratuitos hasta el mes siguiente. Por
eso hay **un solo servicio web** que sirve la web y la API juntas (unas 720
horas al mes) y no dos. El keep-alive cuesta ademas cerca de 1 hora al mes.

Consecuencia: el frontend y la API comparten origen. Encaja con como esta
escrito el frontend, que llama a `/api` y a Socket.IO con rutas relativas.

### Un solo servicio sirve la web y la API

`backend/src/middleware/serveFrontend.js` monta el build del frontend desde el
mismo proceso. Se activa con `PUBLIC_DIR` y sin esa variable no hace nada, asi
que el desarrollo y las pruebas siguen igual.

El comodin del SPA tiene dos exclusiones que costaron un fallo cada una:

- `/api`, `/socket.io`, `/uploads` y `/assets` no lo usan. Si lo hicieran, una
  ruta inexistente devolveria la pagina con un 200. En `/uploads` el
  reproductor intentaba leer HTML como video.
- Cualquier ruta con extension tampoco lo usa. Sin esto un asset que falta se
  servia como la pagina con un 200 y el navegador intentaba ejecutar el HTML
  como JavaScript.

El `index.html` y `sw.js` se sirven con `max-age=0`, que obliga a revalidar en
cada visita: un service worker cacheado deja al navegador pegado a una version
vieja de la app. Los assets llevan hash en el nombre, asi que se cachean un ano
con `immutable`.

El contexto de build del backend es la **raiz del repositorio**, no `./backend`,
porque la imagen construye y copia el frontend. Por eso `backend/Dockerfile`
referencia `backend/package.json`, `backend/src` y `frontend/`, y por eso el
`.dockerignore` que se aplica es el de la raiz.

El frontend se compila **dentro de la imagen**, en una etapa `web` aparte, y el
`dist` se copia de ahi con `COPY --from=web`. Asi un clon recien bajado compila
con un solo `docker build`, sin ejecutar `npm run build` a mano antes. La etapa
usa `node:20-slim` y no Alpine para no arrastrar dos bases distintas, ya que el
backend necesita Debian por mediasoup.

Pruebas: `backend/test/serve-frontend.test.js` levanta la app en un proceso hijo
por caso, porque `config/env` lee `PUBLIC_DIR` al importarse. Usa archivos de
verdad en disco: un doble de `express.static` no diria nada sobre cabeceras ni
sobre el comodin, que es donde estaban los fallos.

## AVISO: el repositorio remoto tiene dos versiones distintas de TAK TAK

`main` en `taktakmessenger/taktakmessenger.github.io` y esta rama de trabajo **no
comparten ni un commit**. Son dos proyectos separados, no dos ramas del mismo:

- `main` (267 archivos): app React con `src/` y `server/`, Capacitor y Android,
  Firebase, su propio `render.yaml`. Sin `backend/` ni `frontend/`.
- Esta rama (186 archivos): `backend/` (Express, Socket.IO, Mongo, mediasoup) y
  `frontend/` (Vite + React). Es la que sirve la web y la API en un solo proceso.

Consecuencia practica: **no hacer `git push --force` a `main`**. Un push directo
falla por historias no relacionadas, y forzarlo borra la otra app. Antes de
tocar `main` hay que decidir cual de las dos es TAK TAK. Lo mismo con
`git merge origin/main`: intentaria fusionar dos arboles de archivos sin
relacion y saldria un desastre.

El token de GitHub del entorno es de una GitHub App con permiso **solo de
lectura** (`Resource not accessible by integration` en cualquier escritura, y
403 al hacer push). La API miente en `permissions` y reporta `admin: true`; el
permiso real de la instalacion manda. Para desbloquearlo hay que dar a la App
`Contents: Read and write`, o usar un token con permiso `repo`.

## La economia de monedas: por que un regalo con bono NO da diamantes

Hay tres saldos y confundirlos lleva a "arreglar" lo que ya esta bien:

- `ttcC` (coins): monedas **pagadas** con dinero real.
- `bonusC` (bonusCoins): monedas de regalo (bienvenida, promos). Se gastan en
  regalos, pero **nunca** se convierten en dinero.
- `ttcR` (diamonds): diamantes **retirables**. Solo nacen de monedas pagadas.

Un regalo paga primero `ttcC` y luego `bonusC`. Si se paga con `bonusC`, el
creador recibe `bonusC` (monedas de bono), **no** diamantes. Es deliberado: sin
ese corte, N cuentas gratis se regalan entre si y retiran dinero que la
plataforma nunca recibio. Cualquier prueba que espere diamantes de un regalo con
el bono de bienvenida esta midiendo la economia vieja.

Para probar el 60/40 de verdad hace falta saldo pagado. En local, la via sin
pasarela es `POST /api/admin/users/:id/credit` con `{"amount":1000,"bucket":"ttcC"}`
y un token de admin. Comprobado: regalo de 300 pagado -> creador recibe 180
diamantes (60% exacto).

## Los limitadores de peticiones son la causa de "fallos" fantasma

`authLimiter` permite **20 intentos cada 15 minutos** por IP, y hay un limite
base de 300 req/min en `/api`. Al ejecutar `scripts/smoke-api.sh` varias veces
seguidas, las llamadas empiezan a devolver 401 "Token de autenticacion
requerido" y parece que el login o la mensajeria se han roto. No se han roto:
es el limitador. Se arregla reiniciando el backend (el contador vive en memoria)
y ejecutando el smoke **una sola vez**.

## smoke-api.sh necesita SMOKE_ADMIN_TOKEN para probar el dinero

El reparto 60/40 requiere monedas pagadas, que en local solo concede un admin.
Sin el token, esa seccion se omite con un aviso en vez de fallar. Para
ejecutarla entera:

```bash
ADM=$(curl -s -X POST http://127.0.0.1:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"<admin>@example.com","password":"<clave>"}' | \
  python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
SMOKE_ADMIN_TOKEN="$ADM" bash scripts/smoke-api.sh
```

Ultima ejecucion: **51/51 en verde** (backend 308/308, frontend 48/48).

## Un aviso flotante puede dejar WhaTaka "muerta" sin dar ningun error

Los avisos anclados abajo (el de notificaciones, `.notif-prompt`) son tarjetas
`position: fixed` que se dibujan **encima** de lo que queda debajo. Si no se
limita su `pointer-events`, se comen el toque de lo que tapan: en pantallas
bajas (360x640) tapaban el compositor del chat, el boton de llamar y la lista de
paises del marcador.

El sintoma engana porque **no hay error de consola**: el boton "Enviar" parece
muerto, el mensaje "no sale" y el selector de pais "no abre". Se diagnostica con
`document.elementFromPoint()` en el centro del control: si devuelve otro
elemento, ese es el que roba el toque.

Reglas que quedan de esto:

- Un aviso flotante no bloqueante lleva `pointer-events: none`, y sus propios
  botones `pointer-events: auto`. Un modal real (`.modal`) si bloquea a
  proposito.
- El aviso de notificaciones no se dibuja en la vista `messages`: ahi choca con
  el compositor y el teclado del marcador. Se sigue ofreciendo sobre el feed.
- `frontend/test/e2e-whataka-taps.mjs` cubre esto: comprueba con
  `elementFromPoint` que el campo de mensaje, "Enviar", el boton de pais y el de
  llamar reciben el toque, a 360x640. Es la regresion del fallo.

### Los harness de la interfaz se desincronizan con el tiempo

Al cambiar textos o marcado, los scripts de `scripts/e2e-*.js` fallan por
selectores viejos y parece que la app esta rota. Dos trampas ya vistas:

- La pestana se llama **WhaTaka**, no "Mensajes".
- `.thread-composer input` es el **input de archivo oculto** (el del clip `📎`);
  el campo de texto es `.thread-composer input[type="text"]`. Teclear en el
  primero no envia nada y el harness daba "el mensaje no llega".

Antes de culpar a la app, comprobar que el selector del harness sigue existiendo.

Otras trampas vistas al probar Explorar y la seguridad
(`scripts/e2e-explore-safety.js`):

- **Los avisos de entrada interceptan los clics.** Al abrir la sesión saltan dos
  modales de pantalla completa (añadir teléfono y activar notificaciones). Un
  `click` sobre un elemento que hay debajo no llega y parece que el botón "no
  funciona". Hay que descartarlos antes de tocar nada (ver `dismissPrompts`).
- **Esperar por texto da falsos positivos.** `waitText(page, '@beto')` daba por
  abierto el perfil cuando `@beto` ya estaba en la lista de resultados de
  Explorar. Para saber si una pantalla se abrió, esperar un selector suyo
  (`.public-profile-safety`), no un texto que pueda estar en la pantalla previa.
- **Comprobar el estado con la API, no con el texto de la pantalla.** El feed
  pinta una tarjeta a la vez y la base de datos de desarrollo acumula vídeos de
  ejecuciones anteriores con títulos parecidos. Comparar por `_id` contra
  `/feed/for-you` es determinista; buscar el título en `innerText` no lo es.

## La lista de países se perdía al reiniciar la app

Sintoma: se reinicia TAK TAK y el marcador de WhaTaka se queda sin codigos de
area (el boton muestra `🌐` y el selector sale vacio), hasta recargar la pagina.

Causa: `Dialer.jsx` pedia `/auth/providers` **una sola vez** al montar y su
`.catch(() => {})` se tragaba el error **sin reintentar**. Ese es justo el primer
momento de la sesion, asi que si el backend aun arrancaba (un 502 del proxy
mientras levanta) la lista se perdia para siempre. El mismo patron estaba en
`AuthForm.jsx` (registro) y `PhoneLink.jsx` (enlazar telefono): un solo intento,
error silenciado.

Arreglo: `frontend/src/lib/providers.js` centraliza la carga con **reintentos de
espera creciente** (1, 2, 4 y 8 s) y `shouldAbort` para no seguir reintentando si
el componente se desmonto. Lo usan los tres. Sin el `shouldAbort`, un reintento
programado seguiria vivo despues de salir de la pantalla.

- Regresion con navegador real: `npm run e2e:area-codes` (necesita
  `E2E_BASE_URL`). Intercepta `/auth/providers` para que falle 8 s y comprueba
  que el marcador **se recupera solo** (pasa de `🌐` a `+1` con 245 paises) sin
  recargar. Antes de medir se espera hasta 25 s: los reintentos tardan, y medir a
  los pocos segundos da un falso negativo.
- Tests unitarios del reintento (sin esperas reales): `frontend/test/providers.test.js`.

## "Se caia la senal": el token caducaba y nadie lo renovaba

Sintoma: con la app abierta un rato (o al volver al dia siguiente), dejan de
llegar mensajes y llamadas y la app parece "sin senal", sin ningun error claro.

Causa (cadena completa):
1. La sesión se apoya en un token de **7 dias**. El de refresco (30 dias) se
   guardaba en `localStorage` (`taktak_refresh`) pero **nunca se canjeaba**: no
   habia ninguna llamada a `/auth/refresh` en el frontend. (El backend tambien
   emite un `accessToken` de 1 h, pero el frontend usa `token`, el de 7 dias, y
   es el que valida el socket con `env.jwtSecret`.)
2. Al caducar el token, cada peticion recibia 401 y el interceptor **borraba la
   sesion entera** (`clearSession`), echando al usuario sin intentar renovar.
3. El socket se autentica **solo al conectar**. Con el token caducado el
   servidor rechaza el handshake con `Token invalido` y socket.io reintentaba
   para siempre con el mismo token muerto: no habia recuperacion posible sin
   recargar y volver a entrar.

Arreglo:
- `frontend/src/lib/session.js` (NUEVO): `refreshSession()` canjea el refresco
  (una sola peticion en vuelo, aunque lleguen varios 401 a la vez), guarda el
  token nuevo y avisa por `onSessionChange`. Distingue **definitivo** (`null`:
  4xx del refresco, hay que volver a entrar) de **pasajero** (`undefined`: red
  caida o 5xx, no se cierra la sesion). `tokenExpiry()` lee el `exp` del JWT.
- `frontend/src/api/client.js`: en un 401 renueva y **reintenta** la peticion
  una vez (`__retried`) en lugar de cerrar sesion. Un fallo pasajero no borra
  nada.
- `frontend/src/contexts/AuthContext.jsx`: escucha `onSessionChange` (asi el
  token renovado llega al estado y al socket) y **renueva por adelantado** 1
  minuto antes de caducar. El arranque ya no cierra sesion si `/users/me` falla
  por red (solo si de verdad no queda token).
- `frontend/src/contexts/SocketContext.jsx`: en `connect_error` por token,
  renueva y reconecta con el token nuevo (`instance.auth.token = fresh`).
  Reconexion sin limite.
- `frontend/src/components/ConnectionBanner.jsx` (NUEVO): aviso "Sin conexion.
  Reconectando…" (con 3 s de gracia, para no parpadear en cortes normales).

- Regresion con navegador real: `npm run e2e:session-renewal` (necesita
  `JWT_SECRET` y `E2E_BASE_URL`). Arranca con un token **caducado** y un refresco
  valido, y comprueba que la app se recupera sola: renueva el token y el socket
  vuelve a conectar. **Verificado que falla sin el arreglo** (0 conexiones, el
  socket se queda reintentando).
- Tests unitarios (servidor HTTP real, sin dobles): `frontend/test/session.test.js`
  y los casos nuevos de `frontend/test/api-response.test.js`.

### Un WebSocket no genera eventos `response` en Puppeteer

Al diagnosticar esto, las sondas de red veian **0** handshakes de socket.io
aunque el socket conectaba perfectamente. La razon: el cliente usa
`transports: ['websocket', 'polling']` y el WebSocket (upgrade 101) **no** emite
eventos `response`/`requestfailed` de Puppeteer. Para verlo hay que usar
**CDP**: `page.target().createCDPSession()` + `Network.enable` y escuchar
`Network.webSocketCreated` y `Network.webSocketFrameReceived`. El servidor manda
un fotograma que empieza por `40` cuando el namespace conecta (sesion aceptada) y
`44` (connect_error) cuando rechaza el token: asi se distingue exito de rechazo.
No confundir con `window.__taktakSocketConnected`, que solo existe en DEV (el
build de produccion no lo define).

### Las llamadas van por cuenta, no por teléfono

Las llamadas WebRTC (voz y vídeo) se invitan por **id de cuenta**
(`call:invite { to: <id> }` en `backend/src/services/liveSockets.js`). El
teléfono no interviene: `startCall` solo necesita `target.id`. Por eso una
cuenta registrada **con correo** (sin teléfono) sí puede recibir y hacer
videollamadas.

La trampa está en el **marcador**: `/api/users/lookup-phone` busca en el campo
`phone`, así que una cuenta de correo nunca se encuentra por ahí y la
videollamada quedaba inalcanzable desde esa pantalla. El marcador ahora acepta
también `@usuario` y resuelve con `GET /api/users/:username`. Si vuelve a
reportarse "no me deja videollamar a X", comprobar primero si X se registró con
correo: su teléfono estará vacío y hay que buscarle por `@usuario`.

`frontend/test/e2e-call-email-account.mjs` cubre esto de extremo a extremo con
dos navegadores (una cuenta de correo recibe y acepta la videollamada).

### Las suites e2e esperan la app en 13000

El valor por defecto de `E2E_BASE_URL` en los `frontend/test/e2e-*.mjs` es
`http://127.0.0.1:13000`. En este entorno la app corre en 12000, así que hay que
pasar la variable: `E2E_BASE_URL=http://127.0.0.1:12000 node test/e2e-home.mjs`.
Sin ella el fallo es `ECONNREFUSED 127.0.0.1:13000` y parece que la app está
rota.

### Playwright puede perder sus navegadores

Si `chromium.launch()` falla con "Executable doesn't exist ... chrome-headless-shell",
no es un fallo del test: hay que reponerlos con
`cd frontend && npx playwright install chromium`.


## Traducción de WhaTaka: dónde vive cada pieza

La traducción tiene tres sitios y conviene no confundirlos, porque cada uno
resuelve un caso distinto:

- **Mensajes de texto** — `frontend/src/components/TranslateButton.jsx`, uno por
  burbuja del otro. Se apoya en `frontend/src/lib/translateClient.js`, que lleva
  la caché por sesión y la deduplicación de peticiones en vuelo.
- **Notas de voz** — `frontend/src/components/VoiceTranscript.jsx`. Intenta
  primero `POST /api/messages/transcribe` (servidor, si hay `STT_PROVIDER`);
  si no, cae al reconocimiento del navegador, que obliga a reproducir la nota en
  alto para que el micrófono la oiga. Traduce con el mismo `translateText` del
  chat, así que funciona sin configurar nada: con solo MyMemory, una nota en
  chino se lee en español (y al revés) sin tocar ajustes. El botón se ofrece
  siempre en las notas ajenas porque el cliente no sabe si el servidor tiene
  proveedor de STT; la comprobación se hace al pulsar (503 → respaldo local).
- **Llamadas** — `frontend/src/lib/speech.js` (lógica pura) enganchado en
  `frontend/src/contexts/CallContext.jsx`, con la interfaz en
  `frontend/src/components/CallOverlay.jsx`.

### En una llamada cada lado reconoce su propia voz

El modelo es emisor/receptor y no "traducir el audio del otro": cada lado
reconoce **su** micrófono, manda el TEXTO por `call:speech`, y el receptor lo
traduce a su idioma y lo sintetiza. Nadie reproduce el audio del otro para
volver a capturarlo. Las razones, por si alguien quiere cambiarlo:

- Mi voz se oye limpia en mi dispositivo; el audio que llega del otro viene
  comprimido y con eco, y reconocerlo da peor transcripción.
- Reproducir en alto para capturar con el micrófono falla con auriculares, que es
  justo cuando más se usa una llamada.
- El texto no gasta ancho de banda y el otro lo dice con la voz de **su**
  sistema, que es la que suena bien en su dispositivo.

`call:speech` es el único evento de llamada que el servidor NO reenvía a ciegas:
valida que sea cadena y lo recorta a 1000 caracteres en
`backend/src/services/liveSockets.js`, porque el otro lado lo va a decir en voz
alta. Los demás (`call:offer`, `call:answer`, `call:ice`) sí son opacos.

### La traducción automática del hilo se pide en lote

Al encender el interruptor del hilo, `Messages.jsx` pide **un** lote
(`POST /api/translate/batch`) con los últimos 30 mensajes en vez de dejar que
cada burbuja pida el suyo: veinte burbujas serían veinte peticiones y saltarían
el límite por minuto del servidor. El lote deja las traducciones en la caché de
`translateClient` y las burbujas las recogen cuando `translateReady` avisa. El
endpoint acepta 30 como máximo, así que el `slice(-30)` no es decorativo.

### La traducción funciona sin contratar nada

`backend/src/services/translationService.js` tiene un proveedor **sin clave**,
MyMemory (`mymemoryProvider`). Es el que hace que la app traduzca recién
instalada, sin que nadie configure una cuenta: `auto` elige deepl → google →
libretranslate y, si no hay ninguno, cae en MyMemory. Dos detalles que no son
opcionales:

- **Corta a 500 caracteres** (403 por encima). El proveedor trocea el texto en
  trozos de 450 y vuelve a unir la traducción; sin eso, todo mensaje largo se
  quedaría sin traducir.
- **Contesta 200 con un aviso dentro** cuando se agota la cuota diaria
  (`responseStatus: 403`). Ese aviso en inglés no puede acabar en la burbuja como
  si fuera la traducción, así que se detecta y se lanza un 502.
- El chino se pide como `zh-CN`/`zh-TW`: el servicio no conoce `zh-Hans` y, si se
  mandara tal cual, no traduciría.

Los tests lo ejercitan contra un servidor falso (`test/fakeTranslator.js`, ruta
`/mymemory`), nunca contra internet. En `NODE_ENV=test` el proveedor sin clave
queda apagado salvo que un test lo pida con `{ provider: 'mymemory' }`.

### La traducción en vivo es solo de las llamadas de WhaTaka

`CallOverlay` se pinta en toda la app, así que sin una marca explícita la
traducción de llamada aparecería también en las que salen del feed. El origen
viaja con la llamada y se decide en un solo sitio:

- `startCall(target, kind, origin)` (`CallContext`) fija el origen **al empezar**
  y no cambia en toda la llamada. `callPeerFromChat` en `App.jsx` es el único que
  pasa `'whataka'`; los demás puntos de llamada (feed, perfil, marcador fuera del
  chat) pasan `'app'` por defecto.
- El servidor **normaliza** el origen en `call:invite`: lo que no sea exactamente
  `whataka` es `app`. Un cliente no puede etiquetar su llamada como del chat para
  colar la traducción donde no toca. Lo reenvía en `call:incoming`.
- El receptor **no se fía de lo que reciba**: vuelve a comprobar que sea
  `whataka` antes de ofrecer la traducción.

El idioma de cada parte sale del **perfil** (`preferredLanguage`), no de lo que
diga el cliente. El llamante lo manda en `call:incoming` y el servidor lo
devuelve en `call:ringing`. Con los dos idiomas, `CallContext` calcula
`needsTranslation` (idiomas distintos) e `isWhatakaCall`, y `CallOverlay` ofrece
un aviso de un toque para traducir en vez de esperar a que el usuario encuentre
el botón. Si falta el idioma del otro, `needsTranslation` es falso: es preferible
callar a sugerir una traducción que puede no hacer falta.

`cleanup` limpia origen e idioma al colgar. Sin eso, la siguiente llamada
heredaría el "es de WhaTaka" de la anterior y ofrecería traducir donde no toca.

### Una llamada traducida es semi-dúplex, y sin eso entra en bucle

El motor de la traducción en vivo son tres piezas en `frontend/src/lib/speech.js`:
un reconocedor de mi voz (`createRecognizer`), un altavoz de la traducción
(`createSpeaker`) y los dos extremos que las unen (`createSpeechSender` y
`createSpeechReceiver`). El fallo que hay que entender antes de tocar esto es el
**eco**, porque no se ve leyendo el código y hace la función inservible en cuanto
se usa sin auriculares:

1. Ana dice algo; el reconocedor de Ana lo convierte en texto y lo manda.
2. A Li le llega, lo traduce a su idioma y su altavoz lo dice en alto.
3. **Ese altavoz lo oye el micrófono de Li**, que está abierto. Lo reconoce como
   si fuera Li hablando y lo reenvía a Ana.
4. Ana lo traduce y lo dice, y su altavoz lo vuelve a capturar. La llamada repite
   frases cada vez más deformadas.

Se corta en dos sitios, y los dos hacen falta:

- **El altavoz cierra el micrófono mientras habla.** `createSpeaker` avisa por
  `onStart`/`onEnd`, y `CallContext` los engancha a `sender.pause()`/`resume()`.
  Es semi-dúplex a propósito: en una llamada traducida no se puede hablar y oír
  la síntesis a la vez.
- **El emisor descarta lo que llegue con el altavoz aún en la boca.** Cerrar el
  micrófono no basta: el reconocedor tarda un poco en cerrar un resultado final,
  así que una frase que oyó del altavoz puede llegar después de que este termine.
  Por eso `createSpeechSender` recibe `isSpeaking` y `pause` deja `paused = true`
  hasta el `resume`.

Tres detalles que son trampas:

- `stop()` del emisor pone `active = false`. Al apagar la traducción se para
  primero el emisor y luego el altavoz; el `onEnd` del altavoz llama a `resume`,
  y sin ese distintivo el micrófono se reabriría justo cuando el usuario acaba de
  pedir que se cierre.
- El altavoz lleva un **vigilante** (`setTimeout` al doble de lo que tardaría una
  persona en decir la frase). Algunos navegadores no disparan `onend`; como
  `speaking` cierra el micrófono, quedarse en `true` dejaría al usuario mudo el
  resto de la llamada.
- Mientras habla la síntesis, `CallOverlay` baja la voz del otro al 15 % en vez
  de callarla: si se cortara, se perdería el principio de la frase que el otro
  empieza mientras termina la traducción.

El e2e que cubre todo esto es `frontend/test/e2e-call-translate-live.mjs`.
Chromium headless no tiene motor de voz, así que instala dobles de
`webkitSpeechRecognition` y `speechSynthesis` con `addInitScript` (antes de que
cargue la app, para que `canRecognize`/`canSynthesize` los vean) y comprueba lo
que sí es real: el cableado de `CallContext`, el envío por `call:speech`, el relay
del servidor, la traducción de verdad contra la API y la pausa del micrófono.

### La transcripción no deja leer el audio de otro

`POST /api/messages/transcribe` recibe una **ruta relativa** de un adjunto del
chat, no una URL. `transcriptionService.resolveAttachmentPath` la resuelve
dentro de la carpeta de adjuntos y rechaza cualquier cosa que se salga de ahí,
que es lo que cierra el SSRF. Además,
`messageService.attachmentBelongsToUser` comprueba que el audio está en un
mensaje de una conversación del que pregunta: sin eso, la ruta del audio se ve en
el DOM y cualquiera podría transcribir la nota de voz de otro con solo copiarla.
Los tests de esto están en `backend/test/transcription.test.js`.

### Un participante borrado no puede dejar el hilo sin interlocutor

`populate` **elimina del array** a los participantes cuyo documento ya no
existe. Si la otra cuenta se borra (por ejemplo, un `reset-data`), la
conversación llegaba con `with: []`: el hilo se quedaba sin `peer`, los botones
de llamada se deshabilitaban en silencio y la bandeja pintaba `@undefined`. Un
token de una cuenta ya borrada sobrevive hasta su caducidad, así que el teléfono
puede seguir "dentro" con una **sesión fantasma** (el `/users/me` da 404 pero el
resto responde 200).

Dos defensas, y ninguna basta sola:

- `messageService.listConversations` marca `peerMissing` cuando una conversación
  directa se queda sin interlocutor, para que la UI lo explique ("Cuenta
  eliminada") en vez de mostrar botones muertos.
- `AuthContext` cierra la sesión cuando `/users/me` responde **404** (no un fallo
  de red). Para poder distinguirlo, el interceptor de `api/client.js` adjunta el
  `status` al error: el mensaje solo no bastaba.

La búsqueda por `@usuario` es **insensible a mayúsculas** (`User.findByUsername`,
`User.existsByUsername`). El índice de `username` sí distingue mayúsculas, así
que `@elmalayaso` respondía 404 con `Elmalayaso` registrado, y desde el marcador
eso dejaba la llamada inalcanzable. Por lo mismo, el alta rechaza un nombre que
solo cambie la caja: sin ello quedarían dos cuentas que casan con la misma
búsqueda. Los tests están en `backend/test/username-case.test.js` y
`backend/test/messages.test.js`.

Para recuperar una cuenta borrada por accidente, el alta sigue en el oplog
(`local.oplog.rs`, `ns: 'taktak.users', op: 'i'`) durante la ventana de retención:
se puede reinsertar el documento tal cual (mismo `_id` y hash de contraseña) y la
sesión del teléfono vuelve a valer. Una copia de `.data/backups/` sirve igual si
es anterior al borrado.

## Android / PWA (junio 2026)

- La app se entra **siempre por el feed** (`App.jsx` → `useState('feed')`); sin sesión
  navega como invitada y las pestañas protegidas abren `AuthForm` en ese momento.
- `frontend/public/manifest.webmanifest`: `id`, `display_override`, 3 iconos
  (192, 512, 512 maskable) y 4 atajos (`/?ir=feed|upload|poker|messages`).
  Los atajos los resuelve `App.jsx` en el estado inicial y limpia la URL.
- `frontend/src/components/InstallApp.jsx`: barra de instalación. Usa
  `beforeinstallprompt` en Android; en iOS muestra las instrucciones de Safari.
  Descarte guardado 7 días en `localStorage['taktak:instalar-descartado']`.
- Iconos generados desde `public/taktak-app-icon.png` con Pillow (192, 512, 1024,
  maskable al 70 % sobre negro). No hay ImageMagick en el entorno.
- Verificación móvil: Playwright en `frontend/node_modules` (Chromium ya instalado
  en `~/.cache/ms-playwright`). Probar a 390x844 y 360x780 y comprobar
  `document.documentElement.scrollWidth === innerWidth`.

## Dominio taktak.vip (Render)

- DNS en Porkbun (nameservers `*.ns.porkbun.com`): `A @ → 216.24.57.1` y
  `CNAME www → taktak-y7k2.onrender.com`. Render sirve a través de Cloudflare,
  así que el `A` apunta a una IP de Cloudflare: es lo esperado, no un error.
- Si tras cambiar el DNS aparece **Cloudflare error 1000 «DNS points to
  prohibited IP»**, el problema está en Render, no en el DNS: su *custom
  hostname* no está activo. Se arregla borrando y volviendo a crear el dominio
  en el servicio (API v1: `DELETE` y `POST /v1/services/{id}/custom-domains`).
  Al recrearlo, Render reemite el certificado (Google Trust Services) en ~1 min.
- El sitio de GitHub Pages sigue en `main` (solo una redirección a taktak.vip).
  La app vive en la rama por defecto `mejoras-mensajeria-taktak`, que es la que
  despliega Render. Las dos ramas no comparten historial: no se pueden fusionar.

## Navegación: una sola entrada por sala

Facetak tiene una única pantalla: la pestaña **Publicaciones** de Inicio. Todos los
accesos (barra superior, índice del perfil, Actividad, `/?view=wall`) pasan por
`goTo('wall')` en `App.jsx`, que pone `homeTab='posts'` y abre el feed. Antes existía
además una vista `wall` suelta y el mismo muro se veía en dos sitios.

La flecha de vuelta es **histórica**: `App.jsx` apila la sala anterior en
`historyRef` y `goBack(fallback)` devuelve a ella. No hay destinos fijos, así que
entrar a Administración desde el perfil y volver lleva al perfil, no a Ajustes.

Todas las ventanas llevan flecha de vuelta (`button[aria-label="Volver"]`) en su
cabecera: perfil, bandeja, Facetak embebido no (es una pestaña de Inicio), TAK Live
Creator, Explorar, Billetera, Tienda, Actividad, Juegos, Verificación, Salud,
Bloqueados, Ajustes, Administración y Subir. El índice de secciones del perfil
(`.profile-sections` en `Profile.jsx`) es la lista completa de pantallas.

## Regalos: catálogo y diseño

El catálogo vive en `backend/src/services/giftService.js` (`DEFAULT_GIFTS`) y se
siembra al arrancar con `$setOnInsert`, así que añadir un regalo es añadir una
entrada ahí y su SVG en `frontend/public/gifts/`. El precio lo manda el servidor.

Los iconos son SVG propios en la paleta de la marca (cian, violeta y oro).
`GiftIcon` pinta `iconUrl` y cae al emoji si el archivo falta, para que el panel
nunca quede con huecos.

## Directo (TAK Live Creator)

La sala es `LiveStage.jsx` y se abre desde un creator (`Squads.jsx`): "Entrar al
directo" pide cámara y micro; "Ver como espectador" entra sin permisos. En Render
el SFU está apagado (`SFU_ENABLED=false`, no hay UDP), así que el vídeo va en
malla entre navegadores.

Los controles y las herramientas de la cabecera son SVG (`components/icons.jsx`),
no emoji: en equipos sin fuente de emoji salían cuadros vacíos. Si añades un
botón ahí, usa un icono del mismo juego.

Comprobación rápida de la sala sin cuentas reales: crear un creator público con
`POST /api/squads` y entrar con dos sesiones (anfitrión y espectador) para ver
los dos asientos y probar el envío de regalos.

## Casinotak: la sala de juegos

La pestaña **Juegos** (vista interna `poker`, no se renombra para no romper
atajos ni enlaces) abre **Casinotak**, en `components/casino/CasinoTak.jsx`.
POKERTAK es la mesa principal y conserva su vestíbulo (`PokerLobby`, que acepta
`embedded` para no repetir cabecera), sus torneos y su mesa. Alrededor hay
cuatro juegos de tablero: Monopolygon, ParchisTak, AjedrezTak y Dominó Tak.

- **El emblema es una ruleta** (`components/casino/CasinoTakLogo.jsx`) y es lo
  que se toca para entrar: en la pestaña Juegos y en la cabecera de la sala. Al
  pulsarla la rueda gira (`casino-wheel-spin`) y salen fuegos artificiales con
  `celebrate()` de `Fireworks.jsx`, desde el propio botón. Si añades otro punto
  de entrada, dispara ahí el mismo gesto; no animes el logo por su cuenta.
- **Los juegos de tablero no tocan el monedero.** Las fichas de Monopolygon y
  los puntos del dominó son de práctica, en local, contra un bot. Ningún
  componente de `casino/` llama a `/wallet` para escribir, ni a `sendGift`. El
  único uso del saldo es informativo (la ficha "TTC" de la cabecera).
- **La lógica va en `lib/casino/`, no en el componente.** `monopoly.js`,
  `parchis.js`, `chess.js` y `domino.js` son funciones puras y se prueban en
  `test/casino.test.js`. Si cambias una regla, cambia su test: es lo único que
  fija que el ajedrez no deje mover una pieza clavada o que el dominó no acepte
  una ficha que no encaja.
- **La cámara de la barra lateral es local y solo se enciende al pulsarla.**
  En la pestaña de POKERTAK no se monta: la mesa abre su propia cámara y dos
  `getUserMedia` a la vez pelean por el dispositivo. Se apaga al desmontar.
- **El chat de la sala es real**, no un juguete local: usa `LiveChat` con la
  sala `casino-tak`, que viaja por el canal `live:*` (el mismo del directo). Un
  invitado sin sesión puede leer la sala pero no escribir; la UI lo dice en vez
  de dejar un formulario mudo.
- **Nada de Tailwind ni Material Symbols.** La CSP de la app no carga el CDN de
  Tailwind ni `script-src-attr` permite `onclick=`; los iconos salen de
  `components/icons.jsx` (`IconChips`, `IconDice`, `IconChess`, `IconDomino`,
  `IconBuilding`). Las maquetas de Stitch usan las dos cosas: sirven de
  referencia de diseño, no se copian al código.
- **Las piezas son figuras, no glifos.** `components/casino/figures.jsx` dibuja
  en SVG el ajedrez (`ChessFigure`: el Ejército patriota en azul y oro contra el
  Imperio español en rojo y plata, cada tipo con su silueta) y el parchís
  (`ParchisPawn`: granjeros con sombrero de paja, peto del color de su ficha y
  una herramienta en la mano). Se dibujan con `viewBox` y se escalan con el
  contenedor: no hay imágenes ni fuentes de símbolos, y a 40 px lo que se lee es
  el contraste, no el detalle. Son personajes de época y de granja, no el
  parecido de personas reales.
- **Movimiento 3D con CSS, no con WebGL.** `.fig-3d` pone la perspectiva y
  `.fig-svg` inclina la figura; `useHop` (`components/casino/useHop.js`) mide
  los rectángulos de las casillas (`data-cell`) y deja en `--hop-x/--hop-y` el
  salto, que `.fig-hop` anima. Al comer, la pieza que gana se sacude con
  `.fig-clash`. Si añades un tablero nuevo, marca sus casillas con `data-cell` y
  usa el hook: nada de calcular distancias con el ancho del tablero.
- **Pantallas arriba, tablero debajo.** En los cuatro juegos de mesa la tira de
  cámaras (`CasinoScreens`) va encima del tablero y el chat al final
  (`CasinoChat`), para que la mesa se mire primero y el tablero después. En
  POKERTAK no se aplica: conserva su barra lateral (`CasinoMedia`). La cámara
  vive en un hook (`useCasinoMedia`) para que las dos disposiciones compartan
  lógica y solo haya un `getUserMedia` a la vez.
- **Hay una vista previa sin cuenta: `preview.html`.** Compila junto a la app
  (entrada extra en `vite.config.js`) y monta los cuatro tableros sin sesión, sin
  cámara y sin chat, para enseñar los juegos desde el móvil aunque el despliegue
  esté parado. Vive en `src/preview.jsx`; si cambias la maqueta de la sala,
  revísala también.
- **Publicarla en Pages.** `npx vite build --config vite.preview.config.js`
  deja en `dist-preview/` solo esa página (unos 350 KB). Se copia
  `preview.html` → `preview/index.html`, más `assets/` y `favicon.svg`, a la
  rama `main` (que es la que sirve Pages) y queda en
  `https://taktakmessenger.github.io/preview/`. `main` no ejecuta CI: es el
  sitio estático.
- **Vista 3D / 2D.** El botón `casino-3d` de la cabecera pone `.casino--flat`,
  que apaga la perspectiva y los saltos sin tocar el juego. No lo escondas en
  POKERTAK: ahí no tiene sentido y por eso solo se pinta en los tableros.
- **Orden de cada juego.** Cabecera, ventanas de los jugadores arriba (mano,
  marcador o registro), tablero, y la barra `.ct-under` pegada al borde inferior
  del tablero con los botones de acción (tirar, comprar, reiniciar). El registro
  va debajo de la barra. Todo el bloque del tablero vive en `.ct-board`, que fija
  el ancho y recorta el radio inferior para que la barra quede unida.
- **Geometría de los tableros.** Los tres son cuadrados y declaran filas y
  columnas explícitas (`repeat(n, 1fr)`), así que cada casilla mide exactamente
  un enésimo del tablero: ajedrez 8×8, parchís 6×6 con las 20 casillas en el
  anillo y la casa/meta en el centro, monopoly 5×5 con las 16 casillas en el
  anillo. Sin `grid-template-rows` las filas se dimensionan por el contenido y
  las casillas salen más altas que anchas. Las figuras se dimensionan contra la
  casilla, no contra la pantalla; medido con `getBBox()`, el dibujo queda al
  ~70 % del alto de la casilla en ajedrez y parchís y al ~45 % en monopoly (ahí
  la casilla también lleva nombre y precio).
- **Un color de marca, dos tonos.** Los tableros usan violeta (`--primary`) en
  superficies y turquesa (`--turquoise`) en lo que hay que leer de un vistazo
  (precios, turnos, extremos). El rojo queda para `--danger`.
- **Los estilos viven en `styles/casino.css`** y se cargan en `App.jsx` después
  de `premium.css`. Mantén los nombres de clase: los e2e y los tests no los
  cubren, pero renombrarlos deja la sala sin maquetar en silencio.

## Maquetas de diseño (`/maquetas/`)

Son HTML estático servido por el backend, `noindex`, y **no** son la app. Hay dos
juegos: las 16 láminas antiguas en `frontend/public/maquetas/` y las 18 de Stitch
en `frontend/public/maquetas/stitch/` (índice propio en `stitch/index.html`).

Tres cosas que hay que respetar al tocar esa carpeta:

- **CSP propia.** La de la app lleva `script-src-attr 'none'`, y estas láminas
  usan `onclick="..."`: sin la excepción de `/maquetas/` en `backend/src/app.js`
  se abren como una imagen fija, sin avisar. `security.test.js` lo vigila.
- **Tailwind local.** Usan `../tailwind.js` (el build de navegador, 451 KB) en vez
  de `cdn.tailwindcss.com`, que la CSP bloquea. El archivo se cachea una vez.
- **Nada de imágenes externas.** Las fotos que traía el export de Stitch
  (`lh3.googleusercontent.com`) ya devuelven 403; en `stitch/img/` hay
  sustitutos locales. Si se añade una lámina nueva, se copia el patrón: Tailwind
  local, `./img/...`, `<link rel="icon" href="../../favicon.svg">` y `noindex`.

En un teléfono las tres láminas de escritorio (panel de administración, campaña y
web) no cabían: se salían entre 70 y 600 px. `stitch/telefono.css` las adapta
—barra lateral convertida en tira arriba, encabezados que se parten en dos
líneas, accesos secundarios ocultos (`.solo-escritorio`) y barra inferior que
cabe en 320 px— sin tocar la vista de escritorio, porque todo va en consultas
de ancho.

## Distribución del dinero (dónde sale cada euro)

Cuatro repartos distintos conviven en la app y es fácil confundirlos. Todos se
leen de `backend/src/config/env.js`; ninguno está escrito a mano en la UI.

| Qué | Reparto | Dónde |
| --- | --- | --- |
| Compra de monedas | 60% bóveda · 20% incentivos · 20% admin | `vaultService.split` |
| Regalo | 60% creador · 20% incentivos · 20% administración | `walletService.sendGift` |
| Póker (mano) | 1% del bote a la casa | `pokerService` + `POKER_RAKE` |
| Torneo | 10% casa · 40/30/20 a los tres primeros | `games/poker/prize.js` |
| Referidos | 10% de lo comprado, en monedas de regalo, pagado con el fondo de incentivos | `referralService` |
| Minado TKC | 1 TKC/vídeo, tope 20 TKC y 20 vídeos al día, 10% de mantenimiento | `miningService` |

Trampas que ya están resueltas y no conviene deshacer:

- **Las monedas pagadas se gastan antes que el bono** (`debitSpendable`). Hay un
  test que lo fija: quien paga recibe Diamantes retirables, no monedas de regalo.
- **El bono nunca se convierte en Diamantes.** Regalar con bono devuelve bono al
  creador; si se pagara en Diamantes, crear cuentas sería fabricar dinero.
- **El 40% del regalo son monedas, no dólares.** El dinero real se parte al
  comprar (60/20/20). Por eso el margen real de la administración sobre una
  venta es menor que el 20% que enseña el panel: la bóveda se queda con la
  diferencia entre el 60% del importe y los Diamantes que se retiran a 0,01 USD.
- **El fondo de incentivos es presupuesto, no ganancia.** Lo que entra por el
  20% se gasta en referidos, premios y regalos promocionales (`incentive_spend`);
  no respalda retiros ni se suma a la ganancia del dueño.
- **Ningún paquete puede venderse por debajo de `TTC_USD_RATE`**, o comprar y
  retirar daría beneficio. Se comprueba al arrancar (`assertPackagesCoverPayout`).
- **Las mesas de POKERTAK se guardan en `PokerEscrow`.** La entrada se cobra al
  sentarse, así que las fichas son dinero: cada `sitDown`, `standUp`, `showdown`
  y `closeTable` escribe una foto de la mesa, y al arrancar
  `pokerEscrow.recoverOrphanTables()` devuelve lo que quedó en el tapete. Si
  añades un movimiento de fichas, persiste después: sin foto, el reinicio
  devuelve la pila de antes de la mano.
- **`platform` es ingreso y `platform_transfer` es una salida.** El corte de los
  regalos se apunta como `platform` (monedas) y el traspaso a la app madre como
  `platform_transfer` (dólares). Cuando compartían tipo, sacar dinero restaba del
  "ingreso" del panel. `getPlatformEarnings` devuelve el desglose por fuente y
  por moneda; no vuelvas a sumarlo todo en un número.
- **La cuota de mantenimiento del minado se enseña antes de firmar.** El contrato
  la cobra (`maintenanceBps`, inmutable, 0–2000) y el backend publica la misma
  cifra en `/api/mining/config`; si divergen, la app miente al usuario. Se
  cambian `MAINTENANCE_BPS` (despliegue) y `MINING_MAINTENANCE_BPS` (backend)
  juntos.

## Anuncios embebibles (`/embed`, `/api/public`)

Una web de terceros puede poner TAK TAK dentro de su página para que sus
visitantes creen un vídeo publicitario sin cuenta. Piezas:

- `ApiKey` (hash SHA-256, prefijo visible, `allowedOrigins`, `dailyQuota`).
  El secreto se enseña **una sola vez**; la lista solo devuelve el prefijo.
- `AdVideo` aparte de `Video`: un anuncio no tiene likes, comentarios ni entra
  en el feed. Si se publica en TAK TAK se crea un `Video` y se guarda su id.
- `adVideoService` compone el MP4 (720×1280, 10 s) con ffmpeg y `drawtext`
  desde ficheros de texto, y sube el resultado a R2 o a `/uploads`.
- `routes/embed.js` sirve el widget con `frame-ancestors` propio: la CSP global
  prohíbe enmarcar la app, y el widget **sí** tiene que poder ir en otro dominio.

Decisiones que no conviene deshacer:

- **La cuota se cobra al crear el vídeo, no en cada petición.** El widget
  consulta el estado cada 2 s; si el sondeo contara, la cuota se agotaría sola.
- **Un render a la vez** (cadena de promesas en `adVideoService.enqueue`): dos
  ffmpeg en el plan de 512 MB matan la instancia.
- **En `drawtext`, `y` usa `h`/`w`, no `ih`/`iw`.** La expresión de `drawtext`
  no conoce `ih` y falla con "Undefined constant"; el error sale como "Could
  not open encoder", que despista.
- **Con foto de fondo las capas van con alfa.** Opacas, el dibujo tapa la
  imagen y el vídeo sale idéntico al de fondo liso (mismo tamaño de archivo).
- **Sin ffmpeg el endpoint responde 503 antes de gastar cuota**, para no cobrar
  un vídeo que no se va a crear.
- **El widget llama a la API desde su propio iframe**, así que el `Origin` que
  llega es el nuestro, no el de la web anfitriona. `assertOrigin` deja pasar ese
  caso: los dominios permitidos se aplican de verdad en `frame-ancestors`
  (navegador) y en las llamadas directas, no en el `fetch` del iframe.
- **helmet pone `Cross-Origin-Resource-Policy: same-origin`** y eso impide
  cargar `/embed/widget.js` desde otra web (`ERR_BLOCKED_BY_RESPONSE`). Las
  rutas de `embed` la sobrescriben a `cross-origin`.
- **El banner se cobra por registro, no por impresión ni clic.** 0,05 € por
  cuenta creada (`env.ads.pricePerSignupCents`). El enlace `GET /r/:id` deja la
  cookie `tt_ad` y el alta la lee: si se cobrara por clic, un bot haría la
  factura sin dar un solo usuario.
- **La atribución es idempotente por usuario** (`AdVideo.attributedUsers`): un
  reintento del alta o un registro repetido no puede facturar dos veces.
- **El programa de referidos paga el 20 % de lo comprado** (`REFERRAL_PERCENT`),
  en monedas de regalo. Es el incentivo de crecimiento; el banner es el canal.
- **Un despliegue no está listo porque la transacción salga bien.** El fallo caro
  es que la clave del oráculo del servidor no sea la que el contrato reconoce:
  todos los cobros se rechazan y el usuario paga el gas para nada. Por eso
  `npm run check-deploy` compara clave ↔ `reportSigner()` on-chain, y
  `preflight` imprime los 8 argumentos del constructor en orden (uno fuera de
  sitio compila igual y hace otra cosa).
- **`MAINTENANCE_BPS` por defecto 1000**, igual que `MINING_MAINTENANCE_BPS`: si
  el contrato cobra 0 y la app anuncia 10 %, la pantalla miente.
- **Contrato vivo en Polygon (137):** `0x3961922dA67Cd8eDf0065E687035Ee933611bEe5`
  (2026-12-10, 100 M TKC en el fondo, cuota 10 %, oráculo `0x249e5B75…6b9F`,
  tesorería `0xb8AE…54fc`). El anterior `0x4DD676…08f8` declara 100 M y tiene 0:
  no puede pagar y no se usa.
- **Comprobar un despliegue antes de anunciarlo:** `npm run preflight` (imprime
  los 8 argumentos del constructor), `npm run check-deploy` (contrato, oferta,
  reglas, oráculo) y `npm run verify-claim` (firma un vale real y lo simula
  contra el contrato; es lo único que prueba que el cobro pasará).
