require('dotenv').config();

const path = require('path');

const isProduction = process.env.NODE_ENV === 'production';

// In production every secret must be supplied explicitly. Failing fast here is
// deliberate: silently falling back to a default signing key would let anyone
// forge tokens for a live deployment.
function requiredInProduction(name) {
  const value = process.env[name];
  if (value) return value;
  if (isProduction) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return null;
}

// Reparto del dinero de la app: 60 % para los usuarios, 20 % para incentivos
// (referidos, premios y regalos promocionales) y 20 % para la administración.
// Los tres suman 1; si no, se crearía o se destruiría dinero en cada reparto.
function resolveShares() {
  const userShare = Number(process.env.USER_SHARE ?? process.env.CREATOR_SHARE ?? 0.6);
  const adminShare = Number(process.env.ADMIN_SHARE ?? 0.2);
  const incentiveShare = Number(
    process.env.INCENTIVE_SHARE ?? 1 - userShare - adminShare
  );

  for (const [name, value] of [
    ['USER_SHARE', userShare],
    ['INCENTIVE_SHARE', incentiveShare],
    ['ADMIN_SHARE', adminShare],
  ]) {
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new Error(`${name} must be a fraction between 0 and 1`);
    }
  }
  if (Math.abs(userShare + incentiveShare + adminShare - 1) > 1e-9) {
    throw new Error(
      `USER_SHARE (${userShare}) + INCENTIVE_SHARE (${incentiveShare}) + ADMIN_SHARE (${adminShare}) must sum to 1`
    );
  }
  return { userShare, incentiveShare, adminShare };
}

const shares = resolveShares();

// Valor de referencia de 1 TTC al retirar o convertir, en dólares. Es el techo
// de lo que la plataforma puede llegar a pagar por una moneda, así que fija el
// suelo de los precios de venta: si un paquete vende el TTC por debajo de esta
// cifra, cualquiera puede comprar, convertir a Diamantes y retirar más de lo que
// pagó. El NAV de la empresa (base del precio de la acción) se hundiría con el
// uso, y el agujero crecería con cada venta.
const ttcUsdRate = Number(process.env.TTC_USD_RATE ?? 0.01);
if (!Number.isFinite(ttcUsdRate) || ttcUsdRate <= 0) {
  throw new Error('TTC_USD_RATE must be a positive number');
}

// STUN público por defecto: descubre la dirección propia y basta para llamar
// dentro de la misma red. TURN es lo que permite cruzar NAT estricto, y se
// configura con TURN_URL (varias separadas por coma), TURN_USERNAME y
// TURN_CREDENTIAL.
//
// Se admite además ICE_SERVERS_JSON para configuraciones que no encajan en esas
// tres variables (varios TURN con credenciales distintas, por ejemplo). Tiene
// prioridad sobre las variables sueltas.
function resolveIceServers() {
  const defaultStun = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  if (process.env.ICE_SERVERS_JSON) {
    let parsed;
    try {
      parsed = JSON.parse(process.env.ICE_SERVERS_JSON);
    } catch {
      // Un JSON inválido dejaría las llamadas sin ICE y fallarían de forma
      // difícil de diagnosticar: es mejor no arrancar.
      throw new Error('ICE_SERVERS_JSON is not valid JSON');
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('ICE_SERVERS_JSON must be a non-empty array');
    }
    return parsed;
  }

  const turnUrls = (process.env.TURN_URL || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);

  if (turnUrls.length === 0) return defaultStun;

  // Un TURN sin credenciales no autentica y el servidor lo rechazará. Fallar
  // aquí, al arrancar, es más claro que una llamada que se queda "conectando".
  if (!process.env.TURN_USERNAME || !process.env.TURN_CREDENTIAL) {
    throw new Error(
      'TURN_URL is set but TURN_USERNAME or TURN_CREDENTIAL is missing'
    );
  }

  return [
    ...defaultStun,
    {
      urls: turnUrls,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    },
  ];
}

// Coin packages are defined server-side. The purchase webhook looks the amount
// up by id, so a forged request cannot mint coins it did not pay for.
//
// Prices must clear `ttcUsdRate` (the withdrawal rate), not just the creator
// payout: a coin that can be bought below what it is redeemed for is free money
// the moment a C→R conversion exists. The ladder therefore descends from
// $0,01398 to $0,01100 per TTC, always above the $0,01 floor, and never
// inverts (a bigger pack is always cheaper per coin).
const DEFAULT_COIN_PACKAGES = [
  { id: 'starter', coins: 500, priceUsd: 6.99 },
  { id: 'popular', coins: 1000, priceUsd: 12.99 },
  { id: 'value', coins: 5000, priceUsd: 59.99 },
  { id: 'mega', coins: 20000, priceUsd: 219.99 },
];

function resolveCoinPackages() {
  if (!process.env.COIN_PACKAGES) return assertPackagesCoverPayout(DEFAULT_COIN_PACKAGES);
  let parsed;
  try {
    parsed = JSON.parse(process.env.COIN_PACKAGES);
  } catch {
    throw new Error('COIN_PACKAGES must be valid JSON');
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('COIN_PACKAGES must be a non-empty array');
  }

  const seen = new Set();
  const packages = parsed.map((pkg) => {
    if (!pkg?.id || !Number.isFinite(pkg.coins) || pkg.coins <= 0) {
      throw new Error('Each coin package needs an id and a positive coin count');
    }
    if (!Number.isFinite(pkg.priceUsd) || pkg.priceUsd <= 0) {
      throw new Error(`Coin package "${pkg.id}" needs a positive priceUsd`);
    }
    if (seen.has(pkg.id)) throw new Error(`Duplicate coin package id: ${pkg.id}`);
    seen.add(pkg.id);
    return { id: pkg.id, coins: pkg.coins, priceUsd: pkg.priceUsd };
  });

  return assertPackagesCoverPayout(packages);
}

/**
 * Ningún paquete puede venderse por debajo del valor al que la moneda se
 * redime. El suelo es `ttcUsdRate` (la tasa de retiro), no
 * `creatorShare × ttcUsdRate`: el regalo solo paga el 60%, pero el retiro paga
 * el 100%, y es el retiro el que marca el techo de lo que la plataforma puede
 * desembolsar por una moneda.
 *
 * Con el suelo en el regalo (lo que se hacía antes), un paquete podía venderse
 * a $0,0085 — por encima del pago al creador pero por debajo del retiro. Mientras
 * no exista conversión Monedas→Diamantes la fuga está latente; en cuanto se
 * añada, comprar y retirar da beneficio y el NAV se hunde. Es un fallo de
 * configuración, no de operación, así que se detecta al arrancar.
 */
function assertPackagesCoverPayout(packages) {
  const payoutPerTtc = ttcUsdRate;
  for (const pkg of packages) {
    const salePerTtc = pkg.priceUsd / pkg.coins;
    if (salePerTtc < payoutPerTtc) {
      throw new Error(
        `El paquete "${pkg.id}" vende el TTC a $${salePerTtc.toFixed(6)}, por debajo de lo que ` +
          `se paga al retirar ($${payoutPerTtc.toFixed(6)}). Comprar y retirar daría beneficio.`
      );
    }
  }
  return packages;
}

/**
 * Métodos de cobro manual configurados.
 *
 * El operador declara, en `MANUAL_PAYMENT_METHODS`, dónde cobra y con qué
 * etiqueta. Es JSON para poder añadir un método sin tocar código:
 *
 *   [{"id":"tkc-polygon","label":"TakCoin (Polygon)","asset":"TKC",
 *     "network":"POLYGON","payTo":"0x...","details":"Envía TKC por Polygon y pega el hash."}]
 *
 * `id` es lo que se guarda en la orden; `label` es lo que ve el usuario; `details`
 * son las instrucciones de pago que se le muestran y `link` es un enlace directo
 * a la página de pago (opcional) para que el usuario no tenga que buscar a quién
 * pagar. `payTo` es un dato de pago directo (correo, cuenta) que se muestra
 * además del enlace. Sin lista, la tienda no ofrece cobro manual y la única vía
 * son las pasarelas.
 *
 * Un método puede además ser una **billetera cripto** declarando `asset` (p. ej.
 * "USDT") y `network` (p. ej. "TRC20"). En ese caso `payTo` es la dirección de
 * la wallet y la tienda la ofrece con su código QR y la red bien visible, porque
 * enviar una moneda por la red equivocada pierde el dinero. El cobro sigue siendo
 * manual: el usuario paga desde su wallet y pega el hash de la transacción.
 *
 * Si `asset` es TakCoin (`TKC`), el método se marca con `isTakCoin` y las
 * compras que lo usen acreditan monedas de REGALO (no retirables): el TKC se
 * regala minando, así que no puede canjearse por dinero real.
 */
function resolveManualPaymentMethods() {
  if (!process.env.MANUAL_PAYMENT_METHODS) return [];

  let parsed;
  try {
    parsed = JSON.parse(process.env.MANUAL_PAYMENT_METHODS);
  } catch {
    throw new Error('MANUAL_PAYMENT_METHODS must be valid JSON');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('MANUAL_PAYMENT_METHODS must be an array');
  }

  const seen = new Set();
  return parsed.map((method) => {
    if (!method?.id || !method?.label) {
      throw new Error('Cada método manual necesita un id y un label');
    }
    if (seen.has(method.id)) {
      throw new Error(`Duplicate manual payment method id: ${method.id}`);
    }
    seen.add(method.id);
    const asset = method.asset ? String(method.asset).trim().slice(0, 20) : '';
    // TakCoin (TKC) se marca aparte porque su cobro NO es dinero real: los TKC
    // se regalan (minado). Si una compra pagada en TKC acreditara monedas
    // retirables, cualquiera podría minar gratis, "comprar" y retirar dinero de
    // verdad: una fuga. Marcándolo aquí, el abono va a monedas de regalo.
    const isTakCoin = /^(tkc|takcoin)$/i.test(asset);
    return {
      id: String(method.id).slice(0, 40),
      label: String(method.label).slice(0, 60),
      details: method.details ? String(method.details).slice(0, 500) : '',
      link: resolvePaymentLink(method.link),
      // Dato de pago directo (una dirección, una cuenta…). Se muestra
      // junto al enlace para quien prefiere pagar sin abrir otra página.
      payTo: method.payTo ? String(method.payTo).trim().slice(0, 120) : '',
      // Moneda y red solo tienen sentido juntas: una dirección sin red es
      // peligrosa (el usuario no sabe por dónde enviar) y una red sin moneda no
      // dice nada. Si falta una, se trata como método normal y no como wallet.
      asset,
      network: asset && method.network ? String(method.network).trim().slice(0, 20) : '',
      isTakCoin,
    };
  });
}

// Solo se aceptan enlaces http(s): un valor como `javascript:` acabaría siendo
// un botón ejecutable en la tienda, así que se descarta en el servidor y no se
// confía en que el front lo filtre.
function resolvePaymentLink(link) {
  if (!link) return '';
  const value = String(link).trim();
  if (!/^https?:\/\//i.test(value)) return '';
  return value.slice(0, 300);
}

/**
 * Billeteras cripto del sistema (por defecto USDT en BNB Smart Chain / BEP20).
 *
 * Esto rige los RETIROS: el usuario cobra sus Diamantes en USDT de verdad, así
 * que la red y el contrato son los del dinero real. La tienda cobra en TakCoin
 * (TKC) por su cuenta, en `MANUAL_PAYMENT_METHODS`.
 *
 * Hay dos direcciones, y la separación no es cosmética:
 *
 *  - `adminAddress` recibe el 40% de cada compra: es la ganancia de la
 *    plataforma, dinero que ya es del dueño.
 *  - `vaultAddress` es la bóveda: guarda el 60% restante, que es dinero de los
 *    usuarios y del que salen los retiros. Si se mezclara con la del admin no
 *    habría forma de saber cuánto se le debe a los usuarios.
 *
 * El pago automático de retiros va detrás de `vaultPayoutEnabled` porque exige
 * tener la clave privada de la bóveda en el servidor: quien la lea puede vaciar
 * la bóveda. Con la bandera apagada los retiros se pagan a mano (el admin
 * aprueba y envía), que es la opción segura por defecto.
 */
function resolveCrypto() {
  const network = (process.env.CRYPTO_NETWORK || 'BEP20').toUpperCase();
  const isBep20 = network === 'BEP20' || network === 'BSC';

  // Direcciones públicas por defecto para BEP20 (se pueden cambiar por entorno).
  const defaults = isBep20
    ? {
        adminAddress: '0xb8ae095350e8b141204b4bd61894be08efed54fc',
        vaultAddress: '0xa5104da3580c390ce8d0e76c6aaafb0d66f3fa04',
        usdtContract: '0x55d398326f99059fF775485246999027B3197955',
        usdtDecimals: 18,
        rpcUrl: 'https://bsc-dataseed.binance.org',
        chainId: 56,
        explorer: 'https://bscscan.com',
      }
    : {};

  const adminAddress = (process.env.CRYPTO_ADMIN_ADDRESS || defaults.adminAddress || '').trim();
  const vaultAddress = (process.env.CRYPTO_VAULT_ADDRESS || defaults.vaultAddress || '').trim();
  const usdtContract = (process.env.CRYPTO_USDT_CONTRACT || defaults.usdtContract || '').trim();
  const usdtDecimals = Number(process.env.CRYPTO_USDT_DECIMALS ?? defaults.usdtDecimals ?? 18);
  const rpcUrl = (process.env.CRYPTO_RPC_URL || defaults.rpcUrl || '').trim();

  if (!Number.isInteger(usdtDecimals) || usdtDecimals < 0 || usdtDecimals > 36) {
    throw new Error('CRYPTO_USDT_DECIMALS must be an integer between 0 and 36');
  }

  // Clave privada de la bóveda. Solo se usa con el pago automático encendido;
  // nunca se registra ni se envía al cliente.
  const vaultPrivateKey = process.env.CRYPTO_VAULT_PRIVATE_KEY || null;

  return {
    network,
    adminAddress,
    vaultAddress,
    usdtContract,
    usdtDecimals,
    rpcUrl,
    chainId: Number(process.env.CRYPTO_CHAIN_ID ?? defaults.chainId ?? 0),
    explorer: (process.env.CRYPTO_EXPLORER || defaults.explorer || '').trim(),
    // Sin la clave privada no hay forma de firmar el pago, así que la bandera
    // no puede estar encendida: declararla encendida prometía un pago
    // automático que no existe y el panel mostraba una capacidad falsa.
    vaultPayoutEnabled:
      process.env.CRYPTO_VAULT_PAYOUT_ENABLED === 'true' && Boolean(vaultPrivateKey),
    vaultPrivateKey,
    // Confirmaciones mínimas para dar por bueno un depósito.
    confirmations: Number(process.env.CRYPTO_CONFIRMATIONS ?? 3),
    // Bóveda declarada: las dos direcciones son lo mínimo para repartir.
    get configured() {
      return Boolean(this.adminAddress && this.vaultAddress);
    },
  };
}

// Porcentaje del programa de referidos. Fuera de [0,1) es un error de
// configuración, no una decisión: un 1 o más pagaría al invitador tanto o más de
// lo que el invitado compró, y el programa perdería dinero en cada venta.
function resolveReferralPercent() {
  const raw = process.env.REFERRAL_PERCENT ?? 0.2;
  const percent = Number(raw);
  if (!Number.isFinite(percent) || percent < 0 || percent >= 1) {
    throw new Error('REFERRAL_PERCENT must be a fraction between 0 and 1');
  }
  return percent;
}

const referralPercent = resolveReferralPercent();

/**
 * Retiros de Diamantes: los topes que protegen al usuario y a la casa.
 *
 * `min` es en Diamantes (1 Diamante = 1 TTC). Un mínimo de 100 Diamantes son
 * $1,00 con la tasa por defecto: por debajo, la comisión de la pasarela se come
 * el importe y el retiro no tiene sentido. `dailyCap` es el máximo de Diamantes
 * que una cuenta puede pedir en 24 h; frena tanto un error del usuario como el
 * vaciado de una cuenta robada, que es el riesgo real de dejar retiros sin tope.
 * `holdHours` es el tiempo que un retiro queda retenido antes de poder pagarse,
 * para dar margen a revertir un fraude detectado tarde.
 */
function resolveWithdrawals() {
  const min = Number(process.env.WITHDRAWAL_MIN ?? 100);
  const dailyCap = Number(process.env.WITHDRAWAL_DAILY_CAP ?? 10000);
  const holdHours = Number(process.env.WITHDRAWAL_HOLD_HOURS ?? 0);

  if (!Number.isFinite(min) || min <= 0) {
    throw new Error('WITHDRAWAL_MIN must be a positive number');
  }
  if (!Number.isFinite(dailyCap) || dailyCap < min) {
    throw new Error('WITHDRAWAL_DAILY_CAP must be a number >= WITHDRAWAL_MIN');
  }
  if (!Number.isFinite(holdHours) || holdHours < 0) {
    throw new Error('WITHDRAWAL_HOLD_HOURS must be zero or a positive number');
  }
  return { min, dailyCap, holdHours };
}

const withdrawals = resolveWithdrawals();

/**
 * Minado on-chain de TakCoin (TKC).
 *
 * El relé firma "vales" con una clave secp256k1 (`reportSignerKey`). Esa clave
 * es la única autoridad que el contrato reconoce para pagar recompensas, así que
 * vive SOLO aquí, en el servidor, y nunca se registra ni se manda al cliente.
 *
 * Si falta la dirección del contrato o la clave del oráculo, el minado queda
 * `configured: false` y los endpoints responden 503 en vez de prometer un cobro
 * que no se puede firmar.
 */
function resolveMining() {
  const contract = (process.env.MINING_CONTRACT || '').trim();
  const reportSignerKey = process.env.REPORT_SIGNER_KEY || '';
  const chainId = Number(process.env.CHAIN_ID ?? 80002);

  if (!Number.isInteger(chainId) || chainId <= 0) {
    throw new Error('CHAIN_ID must be a positive integer');
  }

  // Tiene que ser igual al `maintenanceBps` con el que se despliega el
  // contrato: si el backend dice 0 y el contrato cobra 10 %, la pantalla
  // escondería una cuota que el usuario sí paga.
  const maintenanceBps = Number(process.env.MINING_MAINTENANCE_BPS ?? 1000);
  if (!Number.isInteger(maintenanceBps) || maintenanceBps < 0 || maintenanceBps > 2000) {
    throw new Error('MINING_MAINTENANCE_BPS must be an integer between 0 and 2000');
  }

  // Tope de recompensa por vale, en wei de TKC. Tiene que ser IGUAL o menor que
  // el `maxRewardPerClaim` del contrato: si el backend firma más de lo que el
  // contrato acepta, el usuario paga gas para nada.
  const maxReward = BigInt(process.env.MINING_MAX_REWARD_WEI || '20000000000000000000'); // 20 TKC

  return {
    contract,
    reportSignerKey,
    chainId,
    // Endpoint RPC para operaciones del oráculo (quemar del fondo, leer estado).
    // El minado del usuario NO lo usa: él firma con su propia wallet.
    rpcUrl: process.env.RPC_URL || null,
    // Segundos que vale un vale firmado. Corto a propósito: acota la ventana de
    // un vale filtrado.
    voucherTtlSeconds: Number(process.env.VOUCHER_TTL_SECONDS ?? 600),
    // Tope diario de minado por cuenta, en TKC (unidades enteras). Evita que un
    // script vacíe el fondo viendo vídeos en bucle.
    dailyMiningCap: Number(process.env.MINING_DAILY_CAP ?? 20),
    // Máximo de vídeos premiados al día por cuenta.
    dailyVideoCap: Number(process.env.MINING_DAILY_VIDEOS ?? 20),
    // TKC por vídeo visto al 90% o más.
    rewardPerVideo: Number(process.env.MINING_REWARD_PER_VIDEO ?? 1),
    // Cuota de mantenimiento que el contrato descuenta de cada cobro, en puntos
    // básicos. Debe coincidir con la del despliegue (`maintenanceBps`), y la app
    // la enseña al usuario: si no se muestra, no se puede cobrar.
    maintenanceBps,
    // Espera entre dos cobros de la misma cuenta, en segundos. Debe coincidir
    // con `claimCooldown` del contrato: el relé no firma un vale que el
    // contrato va a rechazar.
    claimCooldown: Number(process.env.MINING_CLAIM_COOLDOWN ?? 900),
    // Mínimo de segundos vistos para que un vídeo cuente.
    minWatchSeconds: Number(process.env.MINING_MIN_WATCH_SECONDS ?? 30),
    // 1e15 wei = 0,001 TKC por punto de score. Debe coincidir con el contrato.
    rewardFactor: BigInt(process.env.REWARD_FACTOR || '1000000000000000'),
    // Pesos de minado: idénticos en contrato, backend y frontend.
    weights: { relay: 5, store: 8, uptime: 1, call: 10, reputation: 3 },
    maxReward,
    get configured() {
      return Boolean(this.contract && this.reportSignerKey);
    },
    get canBurn() {
      return Boolean(this.contract && this.reportSignerKey && this.rpcUrl);
    },
  };
}

const mining = resolveMining();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  // Rate limiters are skipped in tests: a single test file issues far more
  // requests than a real user ever would, so throttling would fail the suite
  // rather than protect anything. Production behaviour is unaffected.
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/taktak',
  jwtSecret:
    requiredInProduction('JWT_SECRET') ||
    'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Access tokens are short-lived; the refresh token (below) is what carries a
  // long session. A leaked access token is useless within the hour.
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '1h',
  // `CLIENT_URL` es el nombre que usa la convención de Render; `CORS_ORIGIN` es
  // el que ya existía. Se aceptan ambos para no romper despliegues anteriores.
  corsOrigin: process.env.CORS_ORIGIN || process.env.CLIENT_URL || '*',

  // Feed ranking model. Weights are relative, not absolute: only their ratios
  // matter. They encode product intent (a share is worth more than a like),
  // which is why they are configuration rather than hard-coded.
  feedWeights: {
    like: Number(process.env.FEED_WEIGHT_LIKE ?? 3),
    comment: Number(process.env.FEED_WEIGHT_COMMENT ?? 4),
    share: Number(process.env.FEED_WEIGHT_SHARE ?? 6),
    gift: Number(process.env.FEED_WEIGHT_GIFT ?? 10),
    view: Number(process.env.FEED_WEIGHT_VIEW ?? 1),
    complete: Number(process.env.FEED_WEIGHT_COMPLETE ?? 2),
  },
  // Hours for a video's popularity to lose half its weight.
  feedHalfLifeHours: Number(process.env.FEED_HALF_LIFE_HOURS ?? 48),
  // Window during which a new, under-exposed video receives an exploration
  // boost, and how large that boost is (0.6 => up to +60%).
  feedColdStartHours: Number(process.env.FEED_COLD_START_HOURS ?? 6),
  feedExplorationBonus: Number(process.env.FEED_EXPLORATION_BONUS ?? 0.6),
  feedImpressionFloor: Number(process.env.FEED_IMPRESSION_FLOOR ?? 200),
  // Cap on how many videos one creator may occupy in a single page.
  feedMaxPerCreator: Number(process.env.FEED_MAX_PER_CREATOR ?? 2),
  // Size of the candidate pool fetched from Mongo before re-ranking.
  feedCandidatePool: Number(process.env.FEED_CANDIDATE_POOL ?? 300),

  // TTC economy split, expressed as a fraction of every gift.
  // `creatorShare` y `platformShare` siguen existiendo para no romper a quien
  // ya los leía: la parte del usuario es la misma, y "plataforma" es ahora la
  // suma de incentivos + administración.
  userShare: shares.userShare,
  incentiveShare: shares.incentiveShare,
  adminShare: shares.adminShare,
  creatorShare: shares.userShare,
  platformShare: shares.incentiveShare + shares.adminShare,
  // Cuánto vale 1 TTC al retirar o convertir, en dólares. Junto con
  // `creatorShare` marca el suelo por debajo del cual ningún paquete puede
  // venderse (ver `assertPackagesCoverPayout`).
  ttcUsdRate,
  // Monedas de bienvenida que recibe una cuenta nueva. Son de regalo: se pueden
  // gastar en regalos, pero nunca convertirse en Diamantes retirables (ver
  // `sendGift`). Es lo que permite invitar sin abrir una vía de extracción de
  // dinero: por muchas cuentas que se creen, el regalo solo recircula monedas de
  // regalo.
  welcomeBonusCoins: Number(process.env.WELCOME_BONUS_COINS ?? 100),

  // Cuántos Diamantes da cada Moneda pagada al convertir. Solo el administrador
  // puede convertir (ver `convertCoinsToDiamonds` y la ruta admin), así que la
  // tasa por defecto es 1 a 1. Se deja configurable por si el dueño quiere
  // aplicar un descuento al canje.
  coinToDiamondRate: Number(process.env.COIN_TO_DIAMOND_RATE ?? 1),

  // Programa de referidos: quien invita cobra un porcentaje de lo que su
  // invitado compre, en monedas de regalo.
  //
  // El 10% del importe comprado es el porcentaje pedido. Se paga sobre lo que el
  // invitado pagó, no sobre las monedas que recibió: un 10% de lo comprado es
  // dinero que la plataforma ya ingresó, así que es un descuento sobre margen y
  // no una promesa pagada con dinero que no existe.
  //
  // Se abona SIEMPRE en monedas de regalo (`bonusC`): se gastan en la app
  // (regalos, torneos) pero nunca se convierten en Diamantes retirables. Así el
  // programa crece por dentro sin abrir una vía de extracción: si se pagara en
  // monedas pagadas, invitar a cuentas que compren sería una forma de fabricar
  // dinero canjeable.
  referral: {
    // 0 lo desactiva por completo (no se paga ningún premio).
    percent: referralPercent,
    // Longitud del código de invitación. 8 caracteres del alfabeto sin letras
    // ambiguas bastan de sobra: el código no es un secreto (se comparte), solo
    // tiene que ser único y fácil de leer por teléfono.
    codeLength: Number(process.env.REFERRAL_CODE_LENGTH ?? 8),
  },

  ads: {
    // Lo que paga el anunciante por cada usuario que se registra después de
    // tocar su banner, en céntimos. 5 = 0,05 €.
    //
    // Por qué 5 y no más: el techo razonable es un porcentaje del margen que
    // deja un usuario (LTV), no del CPM. Con un ticket medio de compra de unos
    // 7 $ y un 20 % de programa de referidos, 0,05 € por registro deja margen
    // de sobra para pagar también ese 20 %; por encima de ~0,50 € habría que
    // justificarlo con datos de retención. Es configurable porque el precio se
    // ajusta con datos, no con opiniones.
    pricePerSignupCents: Number(process.env.AD_PRICE_PER_SIGNUP_CENTS ?? 5),
    // Días que vive la cookie que atribuye el registro al anuncio. Un clic sin
    // registro en este plazo no se cobra.
    attributionDays: Number(process.env.AD_ATTRIBUTION_DAYS ?? 30),
  },

  withdrawals: {
    // Mínimo por solicitud, en Diamantes. Por debajo, la comisión del proveedor
    // de pago se come el importe.
    min: withdrawals.min,
    // Tope por cuenta en 24 h, en Diamantes. Frena el vaciado de una cuenta
    // comprometida y los errores de dedo.
    dailyCap: withdrawals.dailyCap,
    // Horas que un retiro queda retenido antes de poder marcarse como pagado.
    holdHours: withdrawals.holdHours,
    // 1 Diamante = `ttcUsdRate` dólares. Se expone para que la UI pueda enseñar
    // el equivalente en dinero sin duplicar la tasa.
    usdRate: ttcUsdRate,
  },

  maxVideoBytes: Number(process.env.MAX_VIDEO_BYTES ?? 50 * 1024 * 1024),

  // POKERTAK: sala privada de póker de cada usuario, dentro del directo.
  //
  // Es un juego con monedas de la app, no dinero real. La casa (el
  // administrador) se queda `pokerRake` de cada bote jugado, en el tipo de
  // moneda con que se pagó: la parte de monedas pagadas es ingreso real y la de
  // monedas de regalo vuelve al circuito de regalo, igual que en los regalos.
  poker: {
    // Comisión de la casa: 1% de cada bote, igual en todas las manos, hasta que
    // se cierre el directo o la sala de juegos.
    rake: Number(process.env.POKER_RAKE ?? 0.01),
    // Asientos de la mesa. Nueve, como la mesa en vivo: caben todos los que
    // suelen entrar a un directo y la mesa sigue leyéndose en un móvil.
    maxSeats: Number(process.env.POKER_MAX_SEATS ?? 9),
    smallBlind: Number(process.env.POKER_SMALL_BLIND ?? 5),
    bigBlind: Number(process.env.POKER_BIG_BLIND ?? 10),
    // Entrada mínima y máxima, en monedas de la app. La mínima (10) es accesible
    // para cualquiera, incluso con el bono de bienvenida (100): nadie se queda
    // fuera de la mesa por no poder pagar. Dentro de ese rango, cada jugador
    // elige cuánto pone.
    minBuyIn: Number(process.env.POKER_MIN_BUYIN ?? 10),
    maxBuyIn: Number(process.env.POKER_MAX_BUYIN ?? 20000),
    // Tarifa de la casa en un torneo: se cobra una vez sobre todo lo recaudado,
    // no por mano. El reparto por defecto (40/30/20) y esta tarifa (10%) suman
    // el 100%: lo que no va a un puesto es lo que se queda la casa.
    eventRake: Number(process.env.POKER_EVENT_RAKE ?? 0.1),
    // Mesa de prácticas: se juega contra bots con fichas de juguete, sin tocar
    // el monedero. Es para aprender sin arriesgar monedas, así que la entrada
    // es fija y generosa y la comisión es cero.
    practice: {
      seats: Number(process.env.POKER_PRACTICE_SEATS ?? 6),
      buyIn: Number(process.env.POKER_PRACTICE_BUYIN ?? 1000),
      botCount: Number(process.env.POKER_PRACTICE_BOTS ?? 3),
      botStack: Number(process.env.POKER_PRACTICE_BOT_STACK ?? 1000),
    },
  },

  // Where uploaded originals and their HLS renditions are written. Served
  // read-only at /uploads.
  uploadsDir: process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads'),
  // Almacenamiento externo compatible con S3 (Cloudflare R2). Con esto activo,
  // los ficheros subidos se copian a un bucket y se sirven desde su URL pública,
  // en vez de quedarse en el disco efímero del contenedor. Render borra ese disco
  // en cada despliegue o reinicio, así que sin esto los vídeos desaparecen.
  //
  // Vacío = modo local (desarrollo y tests), exactamente como antes.
  r2: {
    endpoint: process.env.R2_ENDPOINT || null,
    accessKeyId: process.env.R2_ACCESS_KEY_ID || null,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || null,
    bucket: process.env.R2_BUCKET || null,
    // Base pública del bucket (https://pub-xxxx.r2.dev o el dominio propio). Sin
    // barra final. Es lo que se antepone a la clave para formar la URL servible.
    publicBaseUrl: (process.env.R2_PUBLIC_BASE_URL || '').replace(/\/+$/, '') || null,
    // Región del proveedor S3. Cloudflare R2 no usa regiones reales y exige
    // `auto`; Backblaze B2 sí (p. ej. `us-west-004`) y hay que copiarla del
    // endpoint que da su panel.
    region: process.env.R2_REGION || 'auto',
    // Algunos proveedores (B2 entre ellos) necesitan que el bucket vaya en la
    // ruta (`/bucket/clave`) y no en el subdominio.
    forcePathStyle: process.env.R2_FORCE_PATH_STYLE === 'true',
  },
  // Buscador de música y vídeo con licencia libre (Openverse y Wikimedia
  // Commons). Ninguna fuente pide clave: una clave más sería una variable que se
  // olvida en el despliegue y deja la pantalla muerta sin avisar.
  discover: {
    // Tope del archivo que se descarga al importar. Se queda en el mismo orden
    // que un vídeo subido a mano; sin tope, un enlace a un fichero enorme llena
    // el disco del contenedor y tumba el servicio.
    maxBytes: Number(process.env.DISCOVER_MAX_BYTES ?? 50 * 1024 * 1024),
    // Corte de la descarga. Un origen que no responde no puede dejar la petición
    // colgada hasta el timeout del proxy.
    timeoutMs: Number(process.env.DISCOVER_TIMEOUT_MS ?? 20000),
  },
  // Built frontend to serve from the same process. Empty means "API only", so
  // the development setup and the test suite are unaffected.
  publicDir: process.env.PUBLIC_DIR || null,
  // Master switch for transcoding. Tests and small deployments leave it off so
  // they do not depend on a system ffmpeg binary.
  transcodeEnabled: process.env.TRANSCODE_ENABLED === 'true',
  ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg',
  ffprobePath: process.env.FFPROBE_PATH || 'ffprobe',

  // Coin packages sold for real money. Prices are the source of truth for the
  // purchase webhook: the client never sends the amount it expects to pay.
  coinPackages: resolveCoinPackages(),

  // Shared secret for the payment webhook. Without it the endpoint stays
  // closed rather than trusting an unauthenticated POST.
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || null,

  // Pasarelas de cobro. Cada una se activa sola si están sus claves; si no,
  // la tienda enseña el paquete pero no deja pagar, en vez de aceptar un cobro
  // que nunca se va a procesar.
  //
  // Stripe cubre tarjeta (y Apple/Google Pay si se activan en el panel). La
  // clave secreta vive solo en el servidor: el navegador nunca la ve, y la
  // sesión de pago se crea aquí, no en el cliente.
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || null,
  // Clave publicable (`pk_...`). La usa el navegador para tokenizar la tarjeta
  // contra Stripe; el número nunca pasa por nuestro servidor.
  stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null,
  // Base de la API de Stripe. Configurable para poder apuntar los tests a un
  // servidor local y ejercitar las rutas reales sin tocar la red de Stripe.
  stripeApiBase: process.env.STRIPE_API_BASE || 'https://api.stripe.com/v1',
  // Firma del webhook. Es lo único que impide que cualquiera con la URL se
  // invente un "pago completado" y se regale monedas.
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || null,

  // Cobro manual. No depende de ninguna pasarela ni de webhooks: el usuario
  // paga por fuera (billetera cripto) y un administrador
  // aprueba la orden, que entonces acredita las monedas. Es la vía que funciona
  // sin cuenta de empresa y sin mantener nada encendido.
  //
  // Va apagado por defecto: sin métodos configurados la tienda no ofrece nada
  // manual, para no prometer un cobro que nadie va a revisar.
  manualPaymentMethods: resolveManualPaymentMethods(),

  // Billeteras cripto (USDT/BEP20): la del admin (40%) y la bóveda (60%).
  crypto: resolveCrypto(),

  // Minado on-chain de TakCoin (TKC).
  mining,

  // Asistente de revisión de pagos manuales.
  //
  // Lee cada orden pendiente y propone aprobar o rechazar con una razón, para
  // que el administrador no tenga que abrir cada comprobante a mano. Sin clave
  // queda apagado y el panel funciona igual, solo que sin la sugerencia.
  //
  // La API es compatible con OpenAI (sirve OpenAI, Groq, OpenRouter…): solo
  // cambia `ASSISTANT_API_BASE` y `ASSISTANT_MODEL`.
  assistantApiKey: process.env.ASSISTANT_API_KEY || null,
  // Claves de respaldo, separadas por comas. Si la principal falla (caducada,
  // límite agotado, proveedor caído), el asistente prueba estas en orden antes
  // de rendirse. Se listan de la más a la menos preferida.
  assistantFallbackApiKeys: (process.env.ASSISTANT_API_KEY_FALLBACK || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean),
  assistantApiBase: (process.env.ASSISTANT_API_BASE || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  assistantModel: process.env.ASSISTANT_MODEL || 'gpt-4o-mini',
  // Aprobación automática. Apagada por defecto y a propósito: aprobar es
  // entregar monedas, y el criterio del asistente no es una prueba de pago.
  // Encendida, solo aprueba sola si el asistente está muy seguro (umbral) y el
  // importe no supera `manualAutoApproveMaxUsd`.
  manualAutoApprove: process.env.MANUAL_AUTO_APPROVE === 'true',
  manualAutoApproveMinConfidence: Number(process.env.MANUAL_AUTO_APPROVE_MIN_CONFIDENCE ?? 0.9),
  manualAutoApproveMaxUsd: Number(process.env.MANUAL_AUTO_APPROVE_MAX_USD ?? 15),

  // Asistak: moderación de directos y de la sala de juegos.
  //
  // Vigila los comentarios del directo y de POKERTAK. Avisa en el propio hilo y,
  // si el usuario reincide, le pone una suspensión temporal sin acceso a
  // directos ni a la mesa. Va encendido por defecto porque es la defensa que se
  // pidió; se puede apagar con ASISTAK_ENABLED=false.
  asistak: {
    enabled: process.env.ASISTAK_ENABLED !== 'false',
    // Días que dura la suspensión.
    suspensionDays: Number(process.env.ASISTAK_SUSPENSION_DAYS ?? 3),
    // Avisos antes de suspender. Con 2, el primer comentario solo avisa y el
    // segundo ya suspende: un desliz no expulsa, insistir sí.
    warnBeforeSuspend: Number(process.env.ASISTAK_WARN_BEFORE_SUSPEND ?? 2),
  },

  // CORS origin used for the Socket.IO handshake, which does not go through
  // the Express CORS middleware.
  socketCorsOrigin: process.env.CORS_ORIGIN || process.env.CLIENT_URL || '*',

  // Public base URL of the app. Reset links in emails must be absolute, and
  // building them from the request Host header would let an attacker point a
  // victim's reset link at their own domain.
  appUrl: process.env.APP_URL || 'http://localhost:12000',

  // One-time codes, shared by email verification, phone verification and
  // password reset. The code is stored hashed, so these bounds limit how long
  // an intercepted code stays useful and how many guesses it survives.
  otpLength: Number(process.env.OTP_LENGTH ?? 6),
  otpTtlMinutes: Number(process.env.OTP_TTL_MINUTES ?? 10),
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS ?? 5),
  // Minimum gap between two codes for the same target, to stop an attacker
  // using the endpoint as a free SMS cannon.
  otpResendSeconds: Number(process.env.OTP_RESEND_SECONDS ?? 60),

  // SMS delivery. Without a provider the code is logged instead of sent, which
  // is what makes local development possible — but production refuses to start
  // silently pretending to send.
  smsProvider: process.env.SMS_PROVIDER || null,
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || null,
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || null,
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || null,

  // Llamadas a teléfonos que no tienen la app (PSTN). Twilio Voice marca el
  // número de verdad; sin proveedor, el marcador cae al marcador nativo del
  // teléfono (`tel:`), que no cuesta nada y funciona en móvil.
  //
  // El número emisor puede ser distinto del de SMS: Twilio factura aparte la
  // voz y los mensajes, y muchos despliegues compran un número solo para voz.
  // Si no se indica uno, se reutiliza el de SMS para no obligar a configurar
  // dos variables cuando una basta.
  voiceProvider: process.env.VOICE_PROVIDER || (process.env.SMS_PROVIDER ? 'twilio' : null),
  twilioVoiceFromNumber:
    process.env.TWILIO_VOICE_FROM || process.env.TWILIO_FROM_NUMBER || null,
  // Credenciales del cliente de voz. Twilio separa el "auth token" (que firma
  // la API) de las API Keys (que firman los tokens de acceso del navegador):
  // una API Key se puede revocar sin cambiar el auth token de toda la cuenta.
  twilioApiKey: process.env.TWILIO_API_KEY || null,
  twilioApiSecret: process.env.TWILIO_API_SECRET || null,
  // TwiML App que apunta a nuestro endpoint de TwiML. Twilio la exige en los
  // tokens de voz para saber qué URL pedir cuando el navegador marca.
  twilioTwimlAppSid: process.env.TWILIO_TWIML_APP_SID || null,
  // Precio en TTC-R de un minuto de llamada PSTN. Las llamadas a números que no
  // tienen la app salen por la red telefónica y cuestan dinero real, así que se
  // cobran del saldo retirable. A 0 quedan gratuitas (útil para pruebas).
  voiceCostPerMinute: Number(process.env.VOICE_COST_PER_MINUTE ?? 0),

  // SMTP for verification and password-reset mail.
  smtpHost: process.env.SMTP_HOST || null,
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || null,
  smtpPass: process.env.SMTP_PASS || null,
  mailFrom: process.env.MAIL_FROM || 'TAK TAK <no-reply@taktak.app>',

  // Google sign-in. The client id is the audience the ID token must be issued
  // for; without it the endpoint stays closed rather than accepting any token.
  googleClientId: process.env.GOOGLE_CLIENT_ID || null,

  // Facebook Login. La app id es pública (va en el SDK del navegador) y el
  // secreto es lo que permite verificar que el token es nuestro. Hacen falta
  // los dos: sin secreto no se puede depurar el token, y sin app id no hay nada
  // que comparar, así que el endpoint queda cerrado en lugar de aceptar
  // cualquier token.
  facebookAppId: process.env.FACEBOOK_APP_ID || null,
  facebookAppSecret: process.env.FACEBOOK_APP_SECRET || null,
  // El Graph API se apunta a un servidor falso en los tests, igual que Stripe.
  facebookGraphBase: process.env.FACEBOOK_GRAPH_BASE || 'https://graph.facebook.com/v19.0',

  // Age verification provider. Unset means "no provider configured": in
  // production that blocks adult content outright (fail closed), in
  // development it selects the local dev provider so the flow can be exercised.
  // A vendor integration adds its name here and its credentials alongside.
  ageProvider: process.env.AGE_PROVIDER || null,
  // Minimum age for adult content, configurable per market.
  adultAge: Number(process.env.ADULT_AGE ?? 18),

  // Didit (proveedor de verificación de identidad). El documento y la selfie
  // los trata Didit: aquí solo se guarda el id de sesión y el veredicto.
  //
  //  - `diditApiKey` autentica las llamadas salientes (cabecera `x-api-key`).
  //  - `diditWorkflowId` es el flujo configurado en la consola de Didit (define
  //    qué comprobaciones se hacen).
  //  - `diditWebhookSecret` verifica que el webhook viene de Didit de verdad.
  //  - `diditApiBase` es configurable para poder apuntar los tests a un
  //    servidor falso, igual que Stripe.
  diditApiKey: process.env.DIDIT_API_KEY || null,
  diditWorkflowId: process.env.DIDIT_WORKFLOW_ID || null,
  diditWebhookSecret: process.env.DIDIT_WEBHOOK_SECRET || null,
  diditApiBase: process.env.DIDIT_API_BASE || 'https://verification.didit.me',
  // Solo para la app de sandbox de Didit: fuerza el desenlace de cada sesión
  // (`approve`, `decline_...`, `review_...`) sin escribir un documento real.
  // Vacío en producción. Ver https://docs.didit.me/integration/sandbox-testing
  diditSandboxScenario: process.env.DIDIT_SANDBOX_SCENARIO || null,

  // Refresh tokens are separate from access tokens so a stolen access token
  // cannot be used to mint new ones. The secret is derived from the JWT secret
  // unless one is supplied.
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  refreshTokenSecret:
    process.env.REFRESH_TOKEN_SECRET ||
    `${requiredInProduction('JWT_SECRET') || 'dev-only-insecure-secret-change-me'}:refresh`,

  // Servidores ICE para las llamadas WebRTC. Se sirven al cliente por
  // `/api/calls/ice` en lugar de incrustarlos en el bundle: así se puede añadir
  // o rotar un TURN sin reconstruir el frontend, y las credenciales de TURN
  // (que caducan) no quedan fijas en un fichero estático.
  //
  // Sin TURN configurado, las llamadas funcionan en la misma red pero se cortan
  // detrás de NAT estricto, que es el caso de la mayoría de redes móviles y
  // corporativas. Por eso el TURN no es opcional para un despliegue real.
  iceServers: resolveIceServers(),

  // ------------------------------------------------------------------
  // SFU (mediasoup) para las salas de voz de los TAK Creators
  // ------------------------------------------------------------------
  //
  // La malla WebRTC (cada participante conectado con cada uno de los demás)
  // sirve para grupos pequeños, pero el ancho de banda de subida crece con el
  // número de personas: con 20 en una sala, cada móvil tendría que subir 19
  // flujos. El SFU rompe esa relación: cada cliente sube UN flujo y el servidor
  // lo reenvía a quien lo pida. Es lo que permite salas de cientos.
  //
  // Si mediasoup no está instalado (o el worker no se descargó), el servicio se
  // desactiva solo y las salas siguen funcionando en malla. Degradar es mejor
  // que romper: la sala pequeña sigue siendo útil.
  sfuEnabled: process.env.SFU_ENABLED !== 'false',
  // IP que el SFU anuncia a los navegadores para que le manden el media. En
  // local vale 127.0.0.1; en producción TIENE que ser la IP pública (o la del
  // balanceador), o los clientes no podrán conectarse. Es el error número uno
  // al desplegar un SFU.
  sfuAnnouncedAddress: process.env.SFU_ANNOUNCED_IP || '127.0.0.1',
  // IP en la que el worker escucha. 0.0.0.0 para aceptar por cualquier
  // interfaz.
  sfuListenIp: process.env.SFU_LISTEN_IP || '0.0.0.0',
  // Rango de puertos UDP/TCP que el SFU abre para el media. Hay que abrirlo en
  // el cortafuegos del despliegue.
  sfuRtcMinPort: Number(process.env.SFU_RTC_MIN_PORT ?? 40000),
  sfuRtcMaxPort: Number(process.env.SFU_RTC_MAX_PORT ?? 40200),
  // Número de workers. 0 = uno por CPU (hasta un tope). Cada worker es un
  // proceso independiente, así que uno que se cae no tumba la app.
  sfuWorkerCount: Number(process.env.SFU_WORKERS ?? 0),
  // Tope de participantes por sala. 0 = sin tope. Existe para que una sala no
  // pueda agotar los puertos del rango de arriba.
  sfuMaxParticipants: Number(process.env.SFU_MAX_PARTICIPANTS ?? 0),
  // Aforo del directo de un TAK Creator, sin contar al anfitrión. Es lo que pide
  // la idea: el creador más hasta quince invitados publicando cámara (los
  // espectadores no ocupan plaza: entran a mirar y comentar sin tope). Se aplica
  // en cualquier modo (SFU o malla), porque es un límite de producto y no de
  // infraestructura: una rejilla de más de dieciséis ventanas no se ve en un
  // móvil.
  liveGuestLimit: Number(process.env.LIVE_GUEST_LIMIT ?? 15),

  // ------------------------------------------------------------------
  // Traducción de WhaTaka
  // ------------------------------------------------------------------
  //
  // Es lo que permite que dos personas que no comparten idioma hablen por el
  // chat, por nota de voz y por llamada, cada una en el suyo. El proveedor es
  // conmutable y opcional, igual que Stripe:
  //
  //   TRANSLATE_PROVIDER=deepl|google|libretranslate|mymemory|local|auto
  //
  // `auto` (el valor por defecto) usa el primero que tenga clave y cae a
  // MyMemory, que no necesita ninguna. MyMemory es peor que DeepL o Google,
  // pero traduce de verdad: sin él, la app recién instalada no podría traducir
  // nada y la función estrella de WhaTaka no se podría ni ver.
  translateProvider: process.env.TRANSLATE_PROVIDER || 'auto',
  translateApiKey: process.env.TRANSLATE_API_KEY || null,
  // Base de la API, configurable para poder apuntar los tests a un servidor
  // falso y para LibreTranslate, que se autoaloja.
  translateApiBase: process.env.TRANSLATE_API_BASE || null,
  // Apaga el proveedor sin clave. Quien no quiera mandar los mensajes a un
  // servicio gratuito de terceros lo pone en `false` y la app solo traduce si
  // hay un proveedor propio configurado. En una app de mensajería, mandar las
  // conversaciones a un tercero es una decisión que debe poder tomarse.
  translateKeyless: process.env.TRANSLATE_KEYLESS !== 'false',
  // Correo de contacto para subir la cuota anónima de MyMemory. Opcional.
  translateContactEmail: process.env.TRANSLATE_CONTACT_EMAIL || null,

  // Voz para la traducción en vivo de las llamadas. La traducción de audio
  // necesita reconocer la voz (STT) y volver a sintetizarla (TTS); sin estos
  // proveedores, la llamada traducida se apoya en las APIs del navegador, que
  // van en el dispositivo y no cuestan nada.
  //
  // `TRANSLATE_VOICE_MODE` decide dónde se hace el trabajo:
  //   'browser' (por defecto): STT y TTS en el dispositivo, solo el texto pasa
  //      por el servidor. Es lo que funciona hoy y no requiere claves.
  //   'server': STT y TTS en el servidor, para cuando se contrate un proveedor.
  translateVoiceMode: process.env.TRANSLATE_VOICE_MODE || 'browser',
  sttProvider: process.env.STT_PROVIDER || null,
  sttApiKey: process.env.STT_API_KEY || null,
  ttsProvider: process.env.TTS_PROVIDER || null,
  ttsApiKey: process.env.TTS_API_KEY || null,

  // Web Push: notificaciones que despiertan la app aunque esté cerrada. Es lo
  // que hace que una llamada suene como en WhatsApp cuando el otro no tiene la
  // app abierta.
  //
  // El par VAPID identifica al servidor ante los servicios de push
  // (FCM/APNs/Mozilla). Sin él no se puede enviar nada; con él, tampoco hace
  // falta ninguna cuenta externa: las claves se generan una vez con
  // `npm run push:keys` y se pegan aquí.
  //
  // La privada NO debe ir al repositorio: quien la tenga puede enviar
  // notificaciones en nombre de la app a todos sus usuarios.
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || null,
  // Contacto del responsable, que los servicios de push usan para avisar de
  // abuso. Exigen `mailto:` o una URL.
  vapidSubject: process.env.VAPID_SUBJECT || 'mailto:admin@taktak.app',
};

module.exports = env;
