# TAK TAK: cómo desplegar en Render

## Lo que ya está hecho y probado

Un solo servicio web sirve la web y la API juntas, y un worker aparte lo pide
cada 10 minutos para que Render no lo duerma. Todo verificado sobre la imagen
real:

- Web, rutas profundas del SPA y API: 200.
- Vídeo borrado y asset que falta: 404 (antes devolvían la página con un 200).
- Assets con hash: `immutable`. `index.html` y `sw.js`: revalidan cada visita.
- Keep-alive: 200 contra una URL HTTPS pública, y sigue insistiendo si la app
  no responde.
- Pruebas: backend 833/833, frontend 279/279 y contratos en ganache, en verde.

## Por qué no he podido subirlo yo

El token de GitHub que tengo es de una GitHub App con permiso **solo de
lectura**. Lo he comprobado petición a petición:

| Acción | Resultado |
| --- | --- |
| Leer el repositorio | 200 |
| Leer workflows | 200 |
| Crear un issue | 403 |
| Crear una rama | 403 |
| `git push` | 403 |

El mensaje exacto es `Resource not accessible by integration`. La API dice que
tengo `admin: true`, pero el permiso real de la instalación es `contents: read`,
y GitHub no deja ampliarlo por API. El token que venía guardado en el remoto
está caducado (devuelve 401).

## Dos versiones distintas de la app en el mismo repositorio

Esto es importante y conviene resolverlo a conciencia, porque `main` y el
trabajo que tienes aquí **no comparten ni un solo commit**:

- `main` (267 archivos): app React con `src/` y `server/`, Capacitor y Android,
  Firebase, `render.yaml` propio. Sin `backend/` ni `frontend/`.
- Este trabajo (186 archivos): `backend/` (Express, Socket.IO, Mongo,
  mediasoup) y `frontend/` (Vite + React), que es la que sirve la web y la API.

Son dos proyectos separados. Un push directo a `main` no fusiona nada: daría
error por historias no relacionadas, y forzarlo borraría la otra app. Por eso no
he tocado `main`.

**Decide qué quieres que sea TAK TAK antes de desplegar.** Las dos opciones
razonables:

1. Desplegar esta versión en su propia rama (`mejoras-mensajeria-taktak`) y
   apuntar Render ahí. `main` se queda como está.
2. Traer esta versión a `main` a propósito, asumiendo que sustituye a la otra.

Si eliges la 2, dímelo y lo preparo con cuidado para no perder la app que ya
está en `main`.

## Cómo desbloquear el despliegue

### Opción A: dar permiso de escritura a la App (lo más limpio)

En GitHub: `Settings` → `Applications` → la App instalada → `Configure` →
`Repository permissions` → `Contents` → **Read and write**. Luego avísame y
subo la rama.

### Opción B: un token con permiso

Crea un token clásico con permiso `repo` en
`https://github.com/settings/tokens` y pásamelo. Con eso subo la rama y te dejo
el enlace para desplegar. No lo pegues en un sitio público.

### Opción C: subirlo tú

El parche con los dos últimos commits está en `CAMBIOS-TAKTAK.patch`. Desde una
copia del repositorio:

```bash
git checkout -b mejoras-mensajeria-taktak
git am CAMBIOS-TAKTAK.patch
git push origin mejoras-mensajeria-taktak
```

## El enlace https://taktakmessenger.github.io/ no es la app funcional

Ese enlace está vivo, pero sirve **la versión de `main`**, y es una **maqueta
visual**: un único archivo HTML de ~106 KB, sin ninguna etiqueta `<script>` y sin
una sola llamada a una API o a Firebase. Se ve la interfaz (feed, perfiles,
monedas), pero **no hay backend detrás**: no se puede crear una cuenta de verdad,
ni subir un vídeo, ni enviar un regalo, ni retirar TTC. Es una demostración del
aspecto, no la app.

Dos consecuencias prácticas:

1. **GitHub Pages no puede ejecutar esta versión.** Pages solo sirve archivos
   estáticos: no hay Node, ni Mongo, ni Socket.IO. La app real (auth, feed,
   wallet, regalos, llamadas) necesita un proceso en marcha, así que necesita
   Render o un servidor equivalente. Subir esta versión a Pages no la haría
   funcionar; solo cambiaría una maqueta por otra.
2. **El enlace que se ve bonito y el que funciona son cosas distintas.** Si
   alguien prueba `taktakmessenger.github.io` esperando registrarse, no podrá. No
   es un fallo del código: es que ese sitio nunca tuvo servidor.

Para abrir TAK TAK de verdad hace falta desplegar el backend, que es lo que hace
`render.yaml`. Ese paso está bloqueado por el permiso de escritura de GitHub
(ver arriba).

## Despliegue en Render, paso a paso

1. Entra en `https://dashboard.render.com` y pulsa `New` → `Blueprint`.
2. Conecta `taktakmessenger/taktakmessenger.github.io` y elige la rama donde
   esté esta versión.
3. Render lee `render.yaml` y crea los dos servicios: `taktak` (web) y
   `taktak-keepalive` (worker).
4. Rellena las variables que están marcadas `sync: false`, que no van en el
   repositorio:
   - `MONGODB_URI`: cadena de MongoDB Atlas. **Tiene que incluir
     `?replicaSet=...`**, porque la app usa transacciones y sin replica set
     fallan los regalos y las compras.
   - Las de pago (`STRIPE_*`) solo si vas a cobrar ya.
5. `JWT_SECRET` lo genera Render solo. No lo cambies después: cerraría la sesión
   a todo el mundo.
6. Espera el primer build. El frontend se compila dentro de la imagen, así que
   tarda unos minutos y no hay que hacer nada antes.

## Qué probar cuando esté arriba

En el enlace `https://<tu-servicio>.onrender.com`:

1. Que carga la portada.
2. Que puedes registrarte con correo y entras al feed.
3. Que `/health` responde `{"status":"OK","service":"TAK TAK API"}`.
4. Que un vídeo que no existe da 404 y no la página.

## Limitaciones del plan gratuito, para que no te sorprendan

- **750 horas al mes por espacio de trabajo.** Por eso hay un solo servicio web
  y no dos: dos encendidos 24/7 son 1440 horas y Render suspendería ambos hacia
  el día 15. Con uno solo hay margen para el mes entero.
- El servicio se sigue durmiendo si el keep-alive falla. El worker lo cubre,
  pero si el worker se cae, la app se duerme.
- Sin puertos UDP, así que el SFU de mediasoup queda apagado y las llamadas
  usan modo malla.
- La imagen no lleva ffmpeg, así que la transcodificación a HLS va apagada.
- **Los archivos subidos se pierden en cada despliegue**: el disco gratuito de
  Render es efímero. Para conservar vídeos hay que montar un disco persistente
  (de pago) o usar almacenamiento externo tipo S3.

## Relanzar TakCoin en Polygon (137)

El TakCoin que hay hoy en Polygon es la versión **anterior al minado**: tiene los
100 M TKC en el fondo, pero no sabe pagar recompensas (`claimMiningReward` no
existe en su bytecode). Por eso hay que desplegar el contrato nuevo; no se puede
"actualizar" el viejo.

El contrato nuevo sale con los valores de lanzamiento ya pensados para que el
minado sea sostenible: **10 M TKC** de suministro (no 100 M), **1 TKC por
vídeo**, tope de **20 TKC por cobro** y **15 minutos de espera** entre cobros de
la misma wallet, con **10 % de mantenimiento** que va a la cartera del dueño.
Menos tokens y menos por vídeo hacen que cada TKC valga más y que el fondo dure
años en vez de meses.

1. Prepara una cartera con POL para el gas. Medido en Polygon con el precio de
   hoy: **1.072.348 de gas ≈ 0,42 POL** (céntimos). La MetaMask del creador
   (`0xb8AE...54fc`) tiene 139,46 POL, así que le sobra para desplegar y para
   los vales de prueba.
2. Genera la clave del oráculo (la que firma los vales) y **no la subas al repo**:

   ```bash
   node -e "const w=require('ethers').Wallet.createRandom();console.log(w.address);console.log(w.privateKey)"
   ```

3. Despliega desde `contracts/`:

   ```bash
   RPC_URL=https://polygon-bor-rpc.publicnode.com \
   DEPLOYER_KEY=0x... \
   REPORT_SIGNER_ADDRESS=0x... \
   TREASURY_ADDRESS=0xb8ae095350e8b141204b4bd61894be08efed54fc \
   MAINTENANCE_BPS=1000 \
   MAX_REWARD_PER_CLAIM=20 \
   CLAIM_COOLDOWN=900 \
   CONFIRM_DEPLOY=yes \
   npm run deploy
   ```

   `TREASURY_ADDRESS` es la MetaMask del creador: ahí cae la cuota de
   mantenimiento. Con `MAINTENANCE_BPS=1000` el contrato paga 90 % al usuario y
   10 % a esa cartera en cada cobro, y la pantalla lo dice antes de firmar.
   `MAX_REWARD_PER_CLAIM` y `CLAIM_COOLDOWN` los aplica el propio contrato: si la
   clave del oráculo se filtra, lo máximo que se puede sacar por transacción es
   ese tope.

4. Copia `MINING_CONTRACT`, `CHAIN_ID=137` y `RPC_URL` en el entorno del backend
   (Render) y reinicia. Sin esos valores `/api/mining` responde 503 y la app
   oculta la pantalla de minado.

5. Comprueba que el fondo cuadra: `totalSupply` debe ser igual a `rewardPool` y
   al saldo del propio contrato. El script de despliegue lo verifica y aborta si
   no coincide.

## Cómo llega el dinero del minado a tu MetaMask

Hay dos caminos distintos y conviene no mezclarlos:

1. **La cuota de mantenimiento del minado (10 % de cada cobro).** Es on-chain y
   automática: cuando un usuario cobra, el contrato parte el pago y manda el 10 %
   a `TREASURY_ADDRESS`, que es tu MetaMask. Llega en **TKC**, no en USDT, y no
   hace falta que hagas nada: aparece en la cartera al confirmarse la
   transacción. El otro 90 % va a la wallet del usuario.

2. **El 20 % de administración del dinero de la app.** Se contabiliza en el
   momento de cada venta (`vaultService`) y se ve en el panel del administrador.
   El dinero real está en la cuenta de cobro (la pasarela o la wallet de la app),
   y sale a tu MetaMask cuando lo retiras desde el panel. No es automático: es
   contabilidad hasta que se mueve.

**TKC no es USDT.** El TKC se gana minando y no tiene mercado propio: para
convertirlo en USDT hace falta que alguien lo compre o que la app lo ricompre con
dinero de sus ingresos. La política que queda escrita (y que el panel refleja) es
esta: la app no promete convertir TKC en USDT; cuando hay ingresos reales, el
20 % de administración puede destinarse a recomprar TKC a un precio publicado y
con un presupuesto mensual máximo. Sin ingresos, no hay conversión: inventarla
sería pagar con dinero que no existe.

Por eso el minado paga **monedas de regalo**: sirven para regalar dentro de la
app y para la cuota de mantenimiento, y solo se vuelven retirables si el dueño
decide recomprarlas con ingresos. Es lo más seguro que se puede hacer sin crear
liquidez de la nada.

## Antes de abrirlo al público

- Poner un proveedor de SMS real para verificar teléfonos: hoy el código se
  registra en el log.
- Poner el correo saliente real, para la recuperación de contraseña.
- Revisar el límite de subida de vídeo y el almacenamiento, que en el plan
  gratuito se agota rápido.
