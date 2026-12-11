# TAK TAK

Plataforma de video con economía de tokens **TTC**. Los usuarios suben videos,
se siguen entre sí, se envían regalos y los creadores acumulan tokens
retirables.

Este repositorio mejora el prototipo original corrigiendo varios problemas de
corrección y seguridad (ver [Mejoras sobre el prototipo](#mejoras-sobre-el-prototipo)).

## Stack

| Capa | Tecnología |
|------|------------|
| Backend | Node.js 20+, Express 4, Mongoose 8 |
| Base de datos | MongoDB 6 (replica set de un nodo) |
| Frontend | React 18 + Vite 5 |
| Auth | JWT + bcrypt |
| Infra | Docker + docker-compose |

## Economía TTC

Tres saldos por usuario:

- **Monedas (TTC-C)** — compradas con dinero real. Gastables en regalos.
- **Monedas de regalo (bonusC)** — promocionales: bono de bienvenida y créditos
  de soporte. Gastables en regalos, **nunca retirables**.
- **Diamantes (TTC-R)** — retirables. Los creadores los ganan con regalos.

En la API se exponen ambos nombres: `coins`/`diamonds` (de cara al usuario) y
`ttcC`/`ttcR` (los buckets internos), para no romper clientes existentes. Se
añade `bonusCoins` y `spendable` (la suma gastable de `coins + bonusCoins`).

Flujo de un regalo:

```
emisor Monedas compradas --(débito atómico)--> 60% -> Diamantes del creador
                                               20% -> fondo de incentivos
                                               20% -> administración
emisor Monedas de regalo --(débito atómico)--> 60% -> Monedas de regalo
                                               20% -> fondo de incentivos (bonus)
                                               20% -> administración (bonus)
```

La diferencia entre las dos filas es la que protege el dinero. Un regalo pagado
con el bono acredita al creador **más bono**, no Diamantes, así que las monedas
gratis solo pueden recircular como monedas gratis. Sin esa frontera, N cuentas
gratis regalando a una sola convertían el bono en dinero real que la plataforma
nunca recibió (100 cuentas ≈ $300 retirables). El bucle cerrado corta la fuga sin
quitarle nada al usuario: el bono sigue sirviendo para regalar.

Dentro del saldo del emisor, **lo comprado se gasta antes que el bono**, para que
un usuario que paga nunca vea su regalo degradado a no-retirable para el creador.

El reparto es **60 % usuarios · 20 % incentivos · 20 % administración** y se
configura con `USER_SHARE` / `INCENTIVE_SHARE` / `ADMIN_SHARE`. Los tres deben
sumar 1 o el proceso se niega a arrancar (un desajuste crearía o destruiría
tokens). Cada parte se registra como asiento propio: `platform` (administración)
e `incentive` (fondo de incentivos), así los ingresos son auditables y se agregan
en `GET /api/admin/stats` como `platformEarnings` e `incentiveCoins`. El corte de
un regalo pagado con bono se registra aparte (`platform_bonus`, `incentive_bonus`)
y **no** cuenta como ingreso: es moneda promocional, no dinero cobrado.

El 20 % de incentivos no es ganancia: es presupuesto para referidos, premios y
regalos promocionales. Cada premio de referido se apunta como `incentive_spend`,
así el panel puede enseñar cuánto queda disponible (`incentiveAvailable`).

### Precios y tasa de retiro

`TTC_USD_RATE` es lo que vale 1 TTC al retirar o convertir ($0,01 por defecto).
Es el techo de lo que la plataforma puede desembolsar por una moneda, y por eso
fija el suelo de los precios: **ningún paquete puede vender el TTC por debajo de
esa tasa**. Si lo hiciera, comprar monedas, convertirlas a Diamantes y retirar
daría beneficio, y el NAV de la empresa (base del precio de la acción) se hundiría
con el uso.

El suelo es `TTC_USD_RATE` entero, no `CREATOR_SHARE × TTC_USD_RATE`. El regalo
solo paga el 60%, pero el retiro paga el 100%, y es el retiro el que marca el
techo del desembolso.

El proceso lo comprueba al arrancar (`assertPackagesCoverPayout`). El catálogo
por defecto, con el precio por TTC bajando al subir de paquete:

| Paquete | TTC | Precio | $/TTC | Margen sobre retiro |
|---|---|---|---|---|
| starter | 500 | $6,99 | $0,013980 | 28,5% |
| popular | 1.000 | $12,99 | $0,012990 | 23,0% |
| value | 5.000 | $59,99 | $0,011998 | 16,7% |
| mega | 20.000 | $219,99 | $0,011500 | 13,0% |

Se cambian con `COIN_PACKAGES` (JSON). Si algún paquete queda por debajo del
suelo, el arranque falla con un mensaje que dice cuál y por qué.

Cada paquete deja además un colchón sobre el retiro, así que ninguna operación
—ni regalar ni convertir— puede dar pérdida:

| Paquete | Pagas | Si lo retiras | Resultado |
|---|---|---|---|
| starter | $6,99 | $5,00 | −$1,99 |
| popular | $12,99 | $10,00 | −$2,99 |
| value | $59,99 | $50,00 | −$9,99 |
| mega | $219,99 | $200,00 | −$19,99 |

## Funciones diferenciales frente a TikTok

| Función | Endpoint | Punto de dolor que resuelve |
|---|---|---|
| Monetización abierta | `GET /api/wallet/monetization` | TikTok exige 10k seguidores y 100k vistas. Aquí `eligible: true` desde el primer video. |
| Exportar limpio | `GET /api/videos/:id/export` | Descarga sin marca de agua ni logo, sin webs externas. |
| Panel de salud | `GET /api/health` | Muestra exactamente qué limita tu alcance. Sin shadowban opaco. |
| Actividad visible | `GET /api/notifications` + WS `notification:new` | Un regalo no cae en saco roto: el creador lo ve al instante, sin abrir el monedero. |
| TAK Creators | `POST /api/squads`, `/:slug/join`, `/:slug/feed` | Comunidad privada con código de invitación, contenido exclusivo y sala de voz. |
| Minado real | `GET /api/mining/config`, `POST /api/mining/voucher` | Ver vídeos paga TKC de un contrato en Polygon, no un saldo que la app puede inventar. |
| Póker con dinero real | `POST /api/poker/tables`, `WS poker:*` | Fichas pagadas y de regalo separadas, y el bote sobrevive a un reinicio del servidor. |

### TAK Creators

- `POST /api/squads` — crea un creator. El creador queda como `owner` y se genera
  un `voiceRoom`.
- `GET /api/squads` — creators públicos + aquellos donde ya eres miembro.
- `POST /api/squads/:slug/join` — los públicos entran directo; los privados
  requieren `joinCode`. Unirse dos veces no duplica al miembro.
- `DELETE /api/squads/:slug/leave` — el `owner` no puede salir de su propio creator.
- `GET /api/squads/:slug/feed` — contenido exclusivo, solo para miembros.

El `joinCode` nunca se devuelve al cliente.

### Sala de voz

Cada creator tiene una sala de voz de grupo, dentro de la app. El audio pasa por
un SFU (mediasoup): cada miembro sube un solo flujo y el servidor lo reparte, así
que la sala aguanta cientos de personas sin que el móvil de nadie tenga que subir
un flujo por cada participante. Si el SFU no está disponible, la sala cae a malla
WebRTC (audio de par a par) sin dejar de funcionar. Se entra desde el contenido
del creator y una barra flotante mantiene el audio mientras sigues navegando, e
indica el modo ("grupo" con SFU, "directo" en malla). Los eventos de malla son
`voice:join`, `voice:offer`, `voice:answer`, `voice:ice`, `voice:mute` y
`voice:leave`; el SFU añade `voice:create-transport`, `voice:connect-transport`,
`voice:produce`, `voice:consume` y `voice:resume-consumer` (con acuse de recibo).
La membresía se valida contra la base de datos, igual que el feed.

El SFU se configura por entorno: `SFU_ANNOUNCED_IP` (la IP pública por la que los
clientes alcanzan el servidor de media), `SFU_RTC_MIN_PORT`/`SFU_RTC_MAX_PORT`
(el rango UDP/TCP a abrir en el cortafuegos), `SFU_WORKERS` y
`SFU_MAX_PARTICIPANTS`.

### Minado de TakCoin (TKC)

Ver un vídeo al 90 % o más acredita TKC. Lo que se cobra no es un número de la
base de datos: el backend firma un vale y el contrato `TakCoin` (Polygon) paga
del fondo. El contrato reconstruye el mensaje con su propio `chainid` y su
propia dirección y recupera al firmante con `ecrecover`, así que un vale vale
solo para esa red, ese contrato y ese usuario, y solo una vez (`reportHash`).

- `GET /api/mining/config` — red, contrato, recompensa por vídeo, topes y la
  cuota de mantenimiento, que la app enseña antes de firmar.
- `GET /api/mining/me` — minado pendiente y lo minado hoy.
- `POST /api/mining/voucher` — firma el vale del minado pendiente.
- `POST /api/mining/claimed` — apunta el vale liquidado.

Todo el minado es **moneda de regalo**: sirve para enviar regalos y comprar en
la tienda, no se retira como dinero. Si el servidor no tiene `MINING_CONTRACT` y
`REPORT_SIGNER_KEY`, los endpoints responden 503 y la app oculta la pantalla.

Los valores de lanzamiento están pensados para que el fondo dure: **10 M TKC**
de suministro, **1 TKC por vídeo**, tope de **20 TKC al día** y **20 vídeos**,
**20 TKC por cobro** y **15 minutos** de espera entre cobros de la misma wallet.
El 10 % de cada cobro va a la cartera del dueño (mantenimiento). El tope y la
espera los aplica el contrato, no solo el relé: si la clave del oráculo se
filtra, el daño por transacción queda acotado. Ver `DESPLIEGUE-TAKTAK.md` para
cómo llega ese dinero a MetaMask y por qué el TKC no es USDT.

### POKERTAK: fichas y escrow

Cada mesa guarda una foto de sus asientos (`PokerEscrow`) en cada cambio. Si el
servidor se reinicia a mitad de partida, las fichas vuelven a su dueño en vez de
desaparecer. Al cerrar la mesa se devuelve lo que cada uno puso: la parte pagada
se devuelve como retirable y la de regalo como monedas de regalo, para que una
mesa no convierta fichas de regalo en dinero. La comisión de la casa se cobra al
llegar al showdown.

### Casinotak: los juegos de tablero

La pestaña **Juegos** abre **Casinotak**. POKERTAK sigue siendo la mesa
principal (vestíbulo, torneos y mesa) y a su lado se sientan cuatro juegos:
Monopolygon, ParchisTak, AjedrezTak y Dominó Tak (clásico doble 6 y cubano
doble 9). Los cuatro se juegan en local contra un bot y **no tocan el
monedero**: las fichas de Monopolygon y los puntos del dominó son de práctica.

El emblema de la sala es una ruleta: al tocarla (en la pestaña **Juegos** o en
la cabecera) gira y estalla en fuegos artificiales. La barra lateral enciende
cámara y micrófono del dispositivo y comparte el chat de la sala (`casino-tak`)
por el mismo canal de comentarios del directo. La lógica de cada juego vive
aparte del componente, en `frontend/src/lib/casino/`, y se prueba en
`frontend/test/casino.test.js`.

## Requisitos

- Node.js >= 20
- Docker (para MongoDB, o una instancia propia)

## Inicio rápido (local)

La forma más simple es el script, que levanta la pila entera de una vez
(Docker + MongoDB + backend + frontend) y es idempotente:

```bash
bash scripts/dev-up.sh     # levanta todo y comprueba que responde
bash scripts/dev-down.sh   # lo para
```

En un contenedor que se reinicia solo (como el de desarrollo), añade el
vigilante para que la app se levante sola cuando se caiga:

```bash
setsid bash scripts/dev-watch.sh > /tmp/taktak-watch.log 2>&1 < /dev/null &
```

Comprueba cada 30 s que backend y frontend respondan; si alguno no responde,
vuelve a ejecutar `dev-up.sh`. Se para con `pkill -f dev-watch.sh`.

Si prefieres hacerlo a mano:

```bash
# 1. MongoDB como replica set de un nodo (habilita transacciones)
docker run -d --name taktak-mongo -p 27017:27017 mongo:6 \
  mongod --replSet rs0 --bind_ip_all
docker exec taktak-mongo mongosh --quiet --eval \
  'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'

# 2. Backend
cd backend
cp .env.example .env          # ajusta JWT_SECRET
npm install
npm run dev                   # http://localhost:4000

# 3. Frontend (otra terminal)
cd frontend
npm install
npm run dev                   # http://localhost:3000
```

El frontend hace proxy de `/api` hacia `http://localhost:4000`.

## Inicio rápido (Docker)

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build
# Frontend: http://localhost:3000
# API:      http://localhost:4000
```

## Tests

Los tests corren contra un MongoDB real (no mocks), porque las garantías de
atomicidad del wallet solo se pueden verificar con la base de datos de verdad.

```bash
cd backend
TEST_MONGODB_URI=mongodb://localhost:27017/taktak_test npm test
```

Cobertura actual: **833 tests de backend** y **279 de frontend**. Incluye
autenticación, videos, wallet (con un test de regresión de doble gasto con
peticiones concurrentes), squads, póker (escrow tras reinicio), minado, compras
y moderación.

Los contratos se prueban aparte, sobre una EVM local:

```bash
cd contracts
npm run compile
npm test    # despliegue real en ganache, vale firmado, anti-replay, caducidad y quema
```

## API

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/api/auth/register` | — | Crear cuenta |
| POST | `/api/auth/login` | — | Iniciar sesión |
| GET | `/api/users/me` | ✅ | Perfil propio |
| PATCH | `/api/users/me` | ✅ | Editar perfil |
| GET | `/api/users/:username` | — | Perfil público + videos |
| POST/DELETE | `/api/users/:username/follow` | ✅ | Seguir / dejar de seguir |
| GET | `/api/videos` | — | Feed paginado |
| GET | `/api/videos/:id` | — | Ver video (incrementa vistas) |
| POST | `/api/videos` | ✅ | Publicar por URL |
| POST | `/api/videos/upload` | ✅ | Subir archivo (multipart) + HLS |
| POST | `/api/videos/:id/like` | ✅ | Alternar like (idempotente) |
| GET | `/api/videos/:id/export` | ✅ | Exportar sin marca de agua |
| DELETE | `/api/videos/:id` | ✅ | Borrar (dueño o admin) |
| GET | `/api/feed/for-you` | — | Feed personalizado por retención |
| GET | `/api/feed/interests` | — | Etiquetas que el sistema infiere de ti |
| POST | `/api/feed/hide-creator` | ✅ | "No me interesa" este creador |
| DELETE | `/api/feed/hide-creator/:id` | ✅ | Deshacer |
| POST | `/api/feed/hide-tag` | ✅ | Silenciar una etiqueta |
| POST | `/api/analytics/watch` | ✅ | Registrar retención de reproducción |
| GET | `/api/gifts` | — | Catálogo de regalos (precios del servidor) |
| GET | `/api/sounds` | — | Sonidos reutilizables |
| GET | `/api/payments/packages` | — | Paquetes de monedas |
| GET | `/api/payments/config` | — | Pasarelas activas y clave publicable |
| POST | `/api/payments/checkout` | ✅ | Abrir pago (Stripe Checkout) |
| POST | `/api/payments/webhook` | 🔑 | Webhook de compra (firma + idempotencia) |
| GET | `/api/payments/methods` | ✅ | Métodos de pago guardados |
| POST | `/api/payments/methods/card/setup` | ✅ | Abrir alta de tarjeta (SetupIntent) |
| POST | `/api/payments/methods/card` | ✅ | Guardar tarjeta tokenizada |
| POST | `/api/payments/methods/:id/default` | ✅ | Marcar método predeterminado |
| DELETE | `/api/payments/methods/:id` | ✅ | Borrar método guardado |
| POST | `/api/payments/methods/:id/pay` | ✅ | Cobrar paquete con método guardado |
| GET | `/api/verification/age` | ✅ | Estado de verificación de edad |
| POST | `/api/verification/age/start` | ✅ | Abrir sesión con Didit (devuelve la URL) |
| POST | `/api/verification/age/refresh` | ✅ | Releer el veredicto de Didit |
| POST | `/api/verification/didit/webhook` | 🔑 | Webhook de Didit (firma HMAC) |
| GET | `/api/wallet` | ✅ | Saldos |
| GET | `/api/wallet/transactions` | ✅ | Historial |
| GET | `/api/wallet/monetization` | ✅ | Monetización abierta |
| POST | `/api/wallet/gift` | ✅ | Enviar regalo (monto o `giftId`) |
| POST | `/api/wallet/withdraw` | ✅ | Solicitar retiro |
| GET | `/api/health` | ✅ | Panel de salud de cuenta |
| GET | `/api/notifications` | ✅ | Actividad (paginada por cursor) |
| GET | `/api/notifications/unread-count` | ✅ | Contador de la campana |
| POST | `/api/notifications/:id/read` | ✅ | Marcar un aviso como leído |
| POST | `/api/notifications/read-all` | ✅ | Marcar todo como leído |
| WS | `notification:new` | ✅ | Aviso en vivo (regalo, follow, like, comentario) |
| GET | `/api/squads` | ✅ | TAK Creators |
| WS | `live:join` / `live:message` / `live:gift` | ✅ | Chat y regalos en vivo |
| GET | `/api/admin/stats` | 🛡️ | Métricas |
| GET | `/api/admin/videos` | 🛡️ | Cola de moderación |
| PATCH | `/api/admin/videos/:id/moderate` | 🛡️ | Aprobar / rechazar |
| POST | `/api/admin/users/:id/credit` | 🛡️ | Ajustar saldo |
| GET | `/api/api-keys` | ✅ | Claves de API del usuario (solo prefijo) |
| POST | `/api/api-keys` | ✅ | Crear clave (devuelve el secreto una vez) |
| DELETE | `/api/api-keys/:id` | ✅ | Revocar clave |
| GET | `/api/api-keys/ads` | ✅ | Anuncios creados con esas claves |
| GET | `/api/public/me` | 🔑 | Uso y cuota de la clave |
| POST | `/api/public/ads` | 🔑 | Crear vídeo publicitario (202) |
| GET | `/api/public/ads/:id` | 🔑 | Estado del vídeo |
| GET | `/api/public/ads` | 🔑 | Últimos vídeos de la clave |
| GET | `/embed/frame` | 🔑 | Página del widget (va en iframe) |
| GET | `/embed/widget.js` | — | Cargador que se pega en la web del cliente |
| GET | `/api/ads/banner` | — | Banner publicitario del feed (uno al azar) |
| POST | `/api/ads/:id/click` | — | Clic en el banner (suma 1 y devuelve la web) |
| GET | `/r/:id` | — | Enlace del banner: cookie de atribución + redirección |
| PATCH | `/api/admin/ads/:id/publish` | 🛡️ | Publicar / retirar un anuncio del banner |
| GET | `/api/admin/ads` | 🛡️ | Anuncios con impresiones, clics y facturación |

### Anuncios en la web del cliente (clave de API + widget)

Un negocio que vende desde su propia página puede poner TAK TAK dentro de ella
sin que sus visitantes tengan cuenta: genera una clave en Ajustes → *Anuncios
para tu web*, y pega el widget.

```html
<div id="taktak-anuncio"></div>
<script src="https://taktak.vip/embed/widget.js"
        data-key="tkt_live_…"
        data-target="#taktak-anuncio"></script>
```

El visitante rellena nombre del negocio, frase, botón y (opcional) una foto; el
servidor compone un MP4 vertical 720×1280 de 10 s con ffmpeg y lo devuelve.

Cómo está protegido:

- La clave se guarda como hash SHA-256 y solo se enseña al crearla.
- `allowedOrigins` limita desde qué dominios se puede usar. Con esa lista se
  calcula `frame-ancestors`, que es lo que aplica el navegador: la app sigue sin
  poder enmarcarse y solo el widget se abre, y solo en los dominios del dueño.
  En llamadas directas a la API además se comprueba el `Origin`.
- Cuota diaria de vídeos por clave (`dailyQuota`, 20 por defecto). Se cobra solo
  al crear el vídeo: el sondeo del estado no consume.
- Un render a la vez: el plan gratuito de Render tiene 512 MB y dos ffmpeg en
  paralelo lo tumban.

API directa (servidor a servidor), sin widget:

```bash
curl -X POST https://taktak.vip/api/public/ads \
  -H "x-api-key: tkt_live_…" -H "content-type: application/json" \
  -d '{"business":{"name":"Panadería Sol","claim":"Pan caliente","cta":"Pide ya"},"style":"violeta"}'
# 202 {"ad":{"id":"…","status":"queued"}}
curl https://taktak.vip/api/public/ads/<id> -H "x-api-key: tkt_live_…"
```

### Banner publicitario en el feed (y qué se cobra)

Los anuncios que crean los negocios no se quedan solo en su web: un
administrador los publica y aparecen como banner flotante en el feed de TAK TAK,
encima de los reels y por debajo de la barra superior. El usuario puede cerrarlo,
y no vuelve a salirle en 12 horas.

El banner lleva el sello *Publicidad* porque un anuncio sin etiquetar es un
engaño, no publicidad.

Cómo se cobra, y por qué así:

- **Por usuario registrado, no por impresión ni por clic.** 0,05 € por cada
  cuenta que se crea después de tocar el banner (`AD_PRICE_PER_SIGNUP_CENTS`,
  por defecto `5`). Un clic que no acaba en cuenta no le sirve al anunciante, así
  que cobrarlo sería vender humo; y con CPM habría que pagar por gente que ya
  estaba registrada.
- **El techo del precio es el margen del usuario, no el mercado.** Con un ticket
  medio de ~7 $ y el 20 % del programa de referidos, 0,05 € por registro deja
  margen de sobra. Por encima de ~0,50 € habría que justificarlo con datos de
  retención.
- **Atribución con cookie de 30 días** (`AD_ATTRIBUTION_DAYS`): `GET /r/:id`
  cuenta el clic, deja `tt_ad=<id>` y redirige a la web del anunciante. Si esa
  persona se registra después, el alta apunta el registro al anuncio y lo
  factura. Es idempotente por usuario: nadie se cobra dos veces.
- **Solo se cobra lo que se publicó.** Un anuncio retirado deja de acumular
  registros y clics.

Lo que ve el anunciante en Ajustes → *Anuncios para tu web*: registros
conseguidos y euros facturados, para que sepa a qué está pagando.

### Programa de referidos: 20 %

Quien invita cobra el 20 % de lo que su invitado compra (`REFERRAL_PERCENT`, por
defecto `0.2`), en monedas de regalo: gastables dentro de la app, no
canjeables. Se paga sobre dinero real cobrado, no sobre monedas entregadas, así
que el premio sale del margen y no crea deuda.

## Mejoras sobre el prototipo

### Métodos de pago guardados (tarjeta)

El prototipo solo sabía cobrar de una vez: cada compra obligaba a escribir la
tarjeta otra vez. Ahora el usuario registra sus métodos una vez, en
**Ajustes → Monedero → Métodos de pago**, y después paga en un toque desde la
tienda.

La decisión que ordena todo esto: **el número de tarjeta nunca entra en TAK TAK**.
El formulario lo pinta Stripe con la clave publicable y el número va del navegador
directo a Stripe; a nuestro servidor solo llega un identificador (`pm_...`).
Guardar el número nos haría depositarios de datos de tarjeta (PCI-DSS) y
convertiría un vuelco de la base en un lote de tarjetas usables. De la tarjeta
solo guardamos lo que hace falta para pintarla: marca, últimos cuatro dígitos y
caducidad, y siempre leídos de Stripe, nunca aceptados del cliente.

Dos reglas más que se sostienen en los tests:

- **Cobrar y acreditar están separados.** Pagar con un método guardado lanza el
  cargo, pero las monedas las acredita el webhook del proveedor. Acreditar en la
  respuesta dejaría monedas regaladas si el banco rechaza el cargo después.
- **Un método pertenece a su dueño.** Todas las consultas filtran por usuario:
  conocer el identificador de la tarjeta de otro no permite verla, cobrarla ni
  borrarla.

### Fase 4: modelo de recomendación

El feed anterior ordenaba con `sort({ views: -1, likes: -1 })`. Eso optimiza un
solo objetivo, que es exactamente cómo un feed se convierte en un motor de
clickbait, y no deja entrar contenido nuevo. Se reemplazó por un modelo de dos
etapas, siguiendo la arquitectura que ByteDance publicó para su recomendador
(Monolith, ACM RecSys 2022) y la descripción pública del "Para ti" de TikTok:

1. **Recuperación (en Mongo):** filtra a un conjunto de candidatos — sin
   rechazados, sin lo ya visto, sin creadores ni etiquetas silenciados.
2. **Ranking (en `rankingService`):** la función de valor multi-objetivo.

Cuatro piezas concretas:

- **Función de valor multi-objetivo.** Cada señal se puntúa por separado con un
  peso explícito (compartir > regalo > comentario > like > vista), así que un
  share vale más que un like *a propósito*. Los pesos son configuración
  (`FEED_WEIGHT_*`), porque codifican intención de producto.
- **Compresión logarítmica** (`ln(1+x)`). Sin ella un solo video viral con un
  millón de vistas aplasta a todos los demás candidatos a cero.
- **Decaimiento por vida media.** La popularidad se multiplica por
  `0.5 ** (edad / FEED_HALF_LIFE_HOURS)`, así que un video del año pasado no
  puede ganarle a uno de esta mañana.
- **Arranque en frío por niveles.** Un video nuevo y poco expuesto recibe un
  impulso temporal de exploración (+60% por defecto) que se desvanece con la
  edad y con las impresiones. Es el paso de "distribuir primero a un público
  pequeño" descrito públicamente, y es lo que hace que un creador nuevo tenga
  oportunidad.

Además, **tope por creador** (`FEED_MAX_PER_CREATOR`, 2 por defecto): sin él una
cuenta prolífica ocupa la página entera. El tope es estricto — una página puede
volver más corta antes que repetir creador, porque rellenar desde el sobrante
anularía el tope (fue un bug real durante el desarrollo).

Y **señales negativas explícitas**: "no me interesa" por etiqueta y "ocultar
creador". Un recomendador las necesita tanto como las positivas; sin ellas, la
única forma de escapar de un tema es dejar de abrir la app.

### Fase 3: auditoría, HLS y funciones que estaban desconectadas

Una revisión archivo por archivo encontró código completo que nunca llegaba al
usuario, y varios fallos de dinero y de datos:

1. **Cuatro módulos huérfanos (crítico).** `feed.js`, `analytics.js`,
   `gifts.js` y `sounds.js` existían y tenían tests, pero `app.js` nunca los
   montaba: respondían 404 en producción. El feed personalizado, el catálogo de
   regalos y el registro de retención eran inalcanzables. Ya están montados.
2. **Likes inflables (crítico).** El endpoint decía ser idempotente pero hacía
   `$inc` sin condición: tres toques del mismo usuario daban `likes: 3`, inflando
   el contador con el que el feed rankea. Ahora
   `likedBy` con `$addToSet` condicional hace que sea una alternancia real.
3. **HLS nunca se activaba.** `hasFfmpeg()` comprobaba `fs.access('ffmpeg')`,
   que resuelve relativo al directorio de trabajo. Con la ruta por defecto
   (`ffmpeg`) siempre fallaba, así que el transcodificado estaba muerto en
   silencio. Ahora un nombre simple se busca en el PATH ejecutándolo.
4. **No había subida de archivos.** El formulario solo aceptaba una URL. Ahora
   `POST /api/videos/upload` recibe el archivo con `multer`, lo sirve en
   `/uploads` y lanza el HLS en segundo plano (el video es reproducible al
   instante; la calidad adaptativa llega después).
5. **El catálogo de regalos estaba vacío.** `sendGift` ya sabía leer el precio
   del servidor, pero no había dónde. Se siembran 8 regalos al arrancar y la
   ruta acepta `giftId`, así el cliente no puede elegir cuánto cuesta un regalo.
6. **No existía la compra de monedas.** Las monedas se ganaban, pero no se
   compraban. Se añadió `POST /api/payments/webhook` con firma de tiempo
   constante e idempotencia por `externalId` (índice único), de modo que un
   webhook reintentado no acredita dos veces.
7. **Socket.IO estaba instalado y sin usar.** Ahora hay chat y regalos en vivo,
   con el token verificado en el handshake: un socket anónimo puede mirar pero
   no publicar.

### Correcciones anteriores

Problemas corregidos respecto al código original:

1. **Doble gasto en regalos (crítico).** El prototipo leía el saldo, lo
   comparaba en JavaScript y guardaba el documento. Dos regalos concurrentes
   podían pasar la comprobación y dejar el saldo en negativo. Ahora el
   débito es una única actualización condicional atómica
   (`findOneAndUpdate` con `$gte`), y el crédito + asiento contable se aplican
   en una transacción (o con escritura compensatoria en MongoDB standalone).
2. **Secretos hardcodeados.** El `JWT_SECRET` tenía un valor por defecto
   inseguro usado también en producción. Ahora el arranque falla en producción
   si no se define `JWT_SECRET`.
3. **Sin validación de entrada.** Se añadió `express-validator` en todos los
   endpoints que reciben datos, y límites de tasa en auth y operaciones de
   dinero.
4. **Contraseñas.** El prototipo hasheaba manualmente en la ruta de registro.
   Ahora el hashing ocurre en un hook `pre('save')`, la contraseña es
   `select: false` y nunca se serializa.
5. **Panel de admin sin control de acceso.** `/api/admin/*` estaba abierto.
   Ahora exige token válido **y** rol `admin` (`requireAdmin`).
6. **Minería con condición de carrera.** Repartía con read-modify-write por
   usuario, perdiendo actualizaciones. Ahora usa `$inc` atómico y registra cada
   recompensa en el libro de transacciones.
7. **Transacciones inexistentes en el libro contable.** Los retiros no dejaban
   rastro. Ahora cada regalo, retiro y recompensa genera una entrada.
8. **Fuga de información en login.** Mensajes distintos para usuario
   inexistente y contraseña incorrecta. Ahora el mensaje es genérico.
9. **Manejo de errores inconsistente.** El prototipo devolvía 500 para todo y
   filtraba el stack. Ahora hay un manejador central que respeta el status y
   solo muestra el stack fuera de producción.
10. **Sin cierre ordenado.** Se añadió manejo de `SIGINT`/`SIGTERM`, healthcheck
    y `trust proxy`.

## Interfaz

El diseño sigue la identidad neón fosforescente de TAK TAK: fondo oscuro con
degradados radiales violeta/rosa/cian, superficies translúcidas con
`backdrop-filter`, botones en degradado y resplandores de acento.

- Los tokens de color y tipografía viven en `frontend/src/styles/index.css`
  (`--pink`, `--primary`, `--accent`, `--glow-*`). Cambiar la paleta es cambiar
  esas variables.
- La maquetación de cada vista está en `frontend/src/styles/App.css`.
- En pantallas pequeñas la barra de navegación baja al borde inferior, como en
  una app nativa.

## Estructura

```
backend/
  src/
    config/       env + conexión Mongo (con detección de transacciones)
    models/       User, Video, Transaction
    middleware/   auth, validación, errores
    routes/       auth, user, video, wallet, admin
    services/     walletService, giftService
  test/           tests de integración (node:test + supertest)
frontend/
  src/
    api/          cliente axios
    contexts/     AuthContext, SocketContext, CallContext, VoiceRoomContext
    components/   Navigation, Feed, Upload, Wallet, Profile, AdminPanel, AuthForm
    styles/       index.css (tokens de marca) + App.css (maquetación)
scripts/
  dev-up.sh       levanta Docker + Mongo + backend + frontend
  dev-down.sh     para la pila
  dev-watch.sh    vigilante: relanza la pila si se cae
  e2e-ui.js       recorrido de UI con navegador real
  e2e-calls.js    llamadas 1 a 1 (tono, audio y vídeo remotos)
  e2e-voice-room.js  sala de voz de un creator (SFU, tres navegadores)
```

## Notas de seguridad

- Ejecuta siempre sobre HTTPS en producción.
- `CORS_ORIGIN` debe apuntar al dominio del frontend, no a `*`.
- La subida de archivos está fuera de alcance: el API acepta URLs de video ya
  alojadas. Para subida directa, integra S3/MinIO y valida tipo y tamaño.
- Los retiros quedan en estado `pending`: el envío real del USDT a la billetera
  del usuario es responsabilidad del operador.
