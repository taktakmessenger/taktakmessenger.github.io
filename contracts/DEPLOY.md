# Desplegar TakCoin (TKC)

## Qué red usar

| Red | chainId | Gas | Faucet | Para qué |
|-----|---------|-----|--------|----------|
| **Polygon Amoy** (pruebas) | 80002 | POL gratis | sí | **Empezar aquí** |
| **BNB Smart Chain Testnet** (pruebas) | 97 | tBNB gratis | sí | Alternativa (misma familia que el cobro actual) |
| Polygon PoS (real) | 137 | POL de pago | no | Producción barata |
| BNB Smart Chain (real) | 56 | BNB de pago | no | Producción |

**Recomendación: Polygon Amoy (80002).** Es la red de pruebas más usada y la que ya
trae el código por defecto (`CHAIN_ID=80002`). El gas de test es gratis, así que se
puede desplegar y probar el minado entero sin gastar dinero. Cuando funcione, se
despliega igual en Polygon PoS o BNB Chain cambiando solo `RPC_URL`.

> No uses "redes" raras o faucets desconocidos: suelen ser cadenas privadas donde la
> gente prueba y pierde el rastro del contrato.

## 1. Faucets (monedas gratis para pagar el gas)

Un faucet es una web que te regala cripto de prueba. Necesitas una cartera
(MetaMask) y pegar en el faucet su dirección.

**Polygon Amoy (POL de prueba)**
- Alchemy: https://www.alchemy.com/faucets/polygon-amoy (pide cuenta gratis)
- QuickNode: https://faucet.quicknode.com/polygon/amoy
- Faucet oficial: https://faucet.polygon.technology

**BNB Smart Chain Testnet (tBNB)**
- https://www.bnbchain.org/en/testnet-faucet
- Alternativa: https://testnet.bnbchain.org/faucet-smart

Si un faucet no da nada, prueba otro: cambian de límites a menudo.

## 2. RPC (nodo para hablar con la red)

Los que se usan por defecto (comprobados y respondiendo):
- Amoy: `https://polygon-amoy-bor-rpc.publicnode.com` (respaldo: `https://polygon-amoy.drpc.org`)
- BSC testnet: `https://bsc-testnet.publicnode.com`
- BSC mainnet: `https://bsc-dataseed.binance.org`

## 3. Desplegar

Hace falta la **dirección pública del oráculo** (el backend firma los vales con su
clave privada; el contrato solo guarda la dirección pública).

Antes de gastar gas, el simulacro: compila el fuente, despliega en seco contra la
red real y dice cuánto cuesta, sin firmar nada ni necesitar claves.

```bash
cd contracts
npm install
npm run compile

RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com \
REPORT_SIGNER_ADDRESS=0x...direccion_del_oraculo... \
TREASURY_ADDRESS=0x...tu_tesoreria... \
npm run preflight
```

Imprime los **ocho argumentos del constructor en orden** (los mismos que hay que
pegar en Remix o en "deploy contract" de MetaMask) y avisa si la tesorería o el
deployer repiten la dirección del oráculo. Si algo sale en rojo, no despliegues.

Después, el despliegue de verdad:

```bash
RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com \
DEPLOYER_KEY=0x...tu_clave_privada... \
REPORT_SIGNER_ADDRESS=0x...direccion_del_oraculo... \
TREASURY_ADDRESS=0x...tu_tesoreria... \
CONFIRM_DEPLOY=yes \
npm run deploy
```

Si prefieres firmar desde la cartera sin Remix, `scripts/build-deploy-page.js`
genera una página de un solo fichero (ethers, ABI y bytecode dentro) que conecta
con MetaMask, comprueba que estás en Polygon, estima el gas y despliega. Marca en
ámbar cualquier argumento que se separe del previsto y pide confirmación antes de
firmar. La firma la hace la cartera: la página nunca ve una clave privada.

```bash
node scripts/build-deploy-page.js salida.html
```

Si prefieres Remix (Deploy & Run → Injected Provider), pega los argumentos en el
mismo orden que imprime el preflight:

| # | Argumento | Valor por defecto |
|---|-----------|-------------------|
| 1 | `_reportSigner` | dirección del oráculo |
| 2 | `_initialSupply` | `100000000000000000000000000` (100 M TKC, 18 decimales) |
| 3 | `_halvingInterval` | `31536000` (365 días) |
| 4 | `_rewardFactor` | `1000000000000000` (0,001 TKC por punto) |
| 5 | `_treasury` | tu tesorería |
| 6 | `_maintenanceBps` | `1000` (10 %, igual que `MINING_MAINTENANCE_BPS`) |
| 7 | `_maxRewardPerClaim` | `20000000000000000000` (20 TKC) |
| 8 | `_claimCooldown` | `900` (15 min) |

Un argumento en la posición equivocada compila y despliega igual, pero el
contrato hace otra cosa: por eso los imprime el preflight en vez de fiarse de la
memoria.

Al terminar, imprime la dirección del contrato y la guarda en
`deployments/<chainId>.json`. **Esa dirección es `MINING_CONTRACT`.**

Generar un par de claves nuevo para el oráculo (guarda la privada en el gestor de
secretos, nunca en el repositorio):

```bash
node -e "const{Wallet}=require('ethers');const w=Wallet.createRandom();console.log('address',w.address);console.log('key',w.privateKey)"
```

## 4. Enchufarlo al backend (Render)

En las variables de entorno del servicio:

```
MINING_CONTRACT=0x...        # la del paso 3
REPORT_SIGNER_KEY=0x...      # la privada del oráculo (SECRETO)
CHAIN_ID=80002               # 137 Polygon, 56 BSC
RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com
```

Sin `MINING_CONTRACT` y `REPORT_SIGNER_KEY` el minado queda apagado y
`/api/mining/*` responde 503. `RPC_URL` solo hace falta para la quema del fondo.

## 5. Comprobar

El despliegue no está listo porque la transacción salga bien. Hay que comprobar
que el contrato es la versión actual, que la oferta está en el fondo y que la
clave del oráculo del servidor es la que el contrato reconoce (si no coincide,
todos los cobros se rechazan y el usuario paga el gas para nada):

```bash
RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com \
MINING_CONTRACT=0x... \
REPORT_SIGNER_ADDRESS=0x...la_que_dice_/api/mining/config... \
npm run check-deploy
```

La dirección del oráculo no hay que buscarla a mano: `GET /api/mining/config`
la devuelve en `signer`, o se deriva de la clave sin enseñarla:

```bash
REPORT_SIGNER_KEY=0x... npm run oracle-address
``` Si tienes la clave privada a mano puedes pasar
`REPORT_SIGNER_KEY` y el script deriva la dirección él mismo; con
`REPORT_SIGNER_ADDRESS` se comprueba lo mismo sin mover el secreto.

Sale en rojo si falta alguna función (`treasury`, `maintenanceBps`,
`maxRewardPerClaim`, `claimCooldown`), si `totalSupply` no cuadra con el saldo del
contrato, si la cuota o la espera no coinciden con el backend o si la clave firma
con otra dirección.

Lo último, y lo único que no cubre `check-deploy`: firmar un vale de verdad y
simularlo contra el contrato, sin gastar gas. Comprueba que el digest del backend,
la firma del oráculo y el `ecrecover` del contrato coinciden; además verifica que
un vale firmado por otra clave se rechaza.

```bash
RPC_URL=https://polygon-bor-rpc.publicnode.com \
MINING_CONTRACT=0x... \
REPORT_SIGNER_KEY=0x...la_privada_del_oraculo... \
npm run verify-claim
```

Si esto pasa, el cobro del usuario pasa.

- `GET /api/mining/config` debe responder `"configured": true`.
- En la app: tienda → panel de minado → conectar cartera → ver vídeos → cobrar.
- El explorador de bloques de la red (p. ej. https://amoy.polygonscan.com) muestra la
  transacción y el contrato.

## 6. Estado del despliegue de pruebas (Amoy)

`0x4DD6765637b039BeBCCda609c98529a43F7108f8` (2026-11-14) es una **versión
anterior** del contrato: no tiene `treasury()`, `maintenanceBps()`,
`maxRewardPerClaim()` ni `claimCooldown()`, y sus 100 M TKC de `totalSupply` no
están en ninguna wallet (el contrato tiene saldo 0). Sirve para ver que la
máquina funciona, no para lanzar. `npm run check-deploy` lo marca en rojo a
propósito.

Para el lanzamiento: despliega la versión actual con los pasos 3 y 5 y apunta
`MINING_CONTRACT` al contrato nuevo.
