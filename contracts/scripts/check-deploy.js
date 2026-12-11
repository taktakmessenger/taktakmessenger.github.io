// Comprueba un TakCoin YA desplegado contra el artifact y contra la
// configuración con la que va a hablarle el backend. No firma nada y no gasta
// gas: son solo lecturas.
//
//   RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com \
//   MINING_CONTRACT=0x... \
//   [REPORT_SIGNER_KEY=0x...] \
//   [MINING_MAINTENANCE_BPS=1000] [MINING_CLAIM_COOLDOWN=900] \
//   npm run check-deploy
//
// Para qué sirve: el fallo caro no es que el despliegue revierta, es desplegar
// y descubrir después que el oráculo del servidor no es el que el contrato
// reconoce, que el contrato es una versión vieja sin la cuota de mantenimiento o
// que la oferta no cuadra con el fondo. Aquí se ve todo antes de avisar a nadie.
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const ROOT = path.join(__dirname, '..');
const ARTIFACT = path.join(ROOT, 'artifacts', 'TakCoin.json');

const ok = (msg) => console.log(`  OK    ${msg}`);
const bad = (msg) => {
  console.error(`  FALLA ${msg}`);
  process.exitCode = 1;
};
const warn = (msg) => console.log(`  AVISO ${msg}`);

const SELECTORS = {
  'burnFromPool(uint256)': '87ed238a',
  'rewardPool()': '66666aa9',
  'claimMiningReward(bytes32,uint256,uint256,uint256,uint256,uint256,uint256,bytes)': '0adca5d3',
  'treasury()': '61d027b3',
  'maintenanceBps()': '2e673446',
  'maxRewardPerClaim()': 'd312c4e8',
  'claimCooldown()': 'fdea3657',
};

function addressFromKey(key) {
  return new ethers.Wallet(key).address;
}

async function main() {
  const { RPC_URL } = process.env;
  if (!RPC_URL) throw new Error('Falta RPC_URL');
  const address = ethers.getAddress((process.env.MINING_CONTRACT || '').trim());
  if (!address || address === ethers.ZeroAddress) throw new Error('Falta MINING_CONTRACT');

  const artifact = JSON.parse(fs.readFileSync(ARTIFACT, 'utf8'));
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const net = await provider.getNetwork();
  const token = new ethers.Contract(address, artifact.abi, provider);

  console.log(`\nContrato ${address} en la red ${net.chainId}`);

  console.log('\n1. Hay código y es este contrato');
  const code = (await provider.getCode(address)).toLowerCase();
  if (code === '0x') {
    bad('no hay código en esa dirección (red equivocada o despliegue que no llegó)');
    return;
  }
  ok(`${(code.length - 2) / 2} bytes de código`);
  const expectedBytes = artifact.deployedBytecode.length / 2;
  const actualBytes = (code.length - 2) / 2;
  if (actualBytes === expectedBytes) ok(`mismo tamaño que el artifact (${expectedBytes} bytes)`);
  else
    warn(
      `el contrato desplegado mide ${actualBytes} bytes y el artifact ${expectedBytes}: es otra versión`
    );

  const missing = Object.entries(SELECTORS).filter(([, sel]) => !code.includes(sel));
  if (!missing.length) ok('están todas las funciones que usa la app');
  else bad(`faltan funciones en el bytecode: ${missing.map(([sig]) => sig).join(', ')}`);

  console.log('\n2. Metadatos');
  const [name, symbol, decimals] = await Promise.all([token.name(), token.symbol(), token.decimals()]);
  name === 'TakCoin' ? ok(`name = ${name}`) : bad(`name = ${name}, se esperaba TakCoin`);
  symbol === 'TKC' ? ok(`symbol = ${symbol}`) : bad(`symbol = ${symbol}, se esperaba TKC`);
  Number(decimals) === 18 ? ok('decimals = 18') : bad(`decimals = ${decimals}`);

  console.log('\n3. Oferta y fondo cuadran');
  const [supply, pool, held] = await Promise.all([
    token.totalSupply(),
    token.rewardPool(),
    token.balanceOf(address),
  ]);
  console.log(`  oferta: ${ethers.formatUnits(supply, 18)} TKC`);
  console.log(`  fondo:  ${ethers.formatUnits(pool, 18)} TKC`);
  supply === pool ? ok('totalSupply == rewardPool') : bad('totalSupply ≠ rewardPool: el token miente');
  held === pool ? ok('el saldo del contrato es el fondo') : bad('el saldo del contrato no es el fondo');

  console.log('\n4. Lo que el contrato cobra coincide con lo que enseña la app');
  const onchain = {};
  for (const field of ['maintenanceBps', 'maxRewardPerClaim', 'claimCooldown']) {
    try {
      onchain[field] = await token[field]();
    } catch {
      bad(`el contrato no expone ${field}(): es una versión anterior a la cuota de mantenimiento`);
    }
  }
  if (onchain.maintenanceBps !== undefined) {
    const expectedBps = BigInt(process.env.MINING_MAINTENANCE_BPS || '1000');
    onchain.maintenanceBps === expectedBps
      ? ok(`maintenanceBps = ${onchain.maintenanceBps} (${Number(expectedBps) / 100} %)`)
      : bad(`maintenanceBps del contrato ${onchain.maintenanceBps} ≠ backend ${expectedBps}`);
  }
  if (onchain.claimCooldown !== undefined) {
    const expectedCooldown = BigInt(process.env.MINING_CLAIM_COOLDOWN || '900');
    onchain.claimCooldown === expectedCooldown
      ? ok(`claimCooldown = ${onchain.claimCooldown} s`)
      : bad(`claimCooldown del contrato ${onchain.claimCooldown} ≠ backend ${expectedCooldown}`);
  }
  if (onchain.maxRewardPerClaim !== undefined) {
    const expectedMax = BigInt(process.env.MINING_MAX_REWARD_WEI || '20000000000000000000');
    onchain.maxRewardPerClaim >= expectedMax
      ? ok(`maxRewardPerClaim = ${ethers.formatUnits(onchain.maxRewardPerClaim, 18)} TKC`)
      : bad(
          `el contrato paga como máximo ${ethers.formatUnits(onchain.maxRewardPerClaim, 18)} TKC y el backend firma ${ethers.formatUnits(expectedMax, 18)}: el usuario pagaría gas para nada`
        );
  }

  console.log('\n5. El oráculo del servidor es el que el contrato reconoce');
  const signer = await token.reportSigner();
  ok(`reportSigner = ${signer}`);
  const configured = (process.env.REPORT_SIGNER_ADDRESS || '').trim();
  if (configured) {
    ethers.getAddress(configured) === signer
      ? ok('REPORT_SIGNER_ADDRESS coincide')
      : bad(`REPORT_SIGNER_ADDRESS ${ethers.getAddress(configured)} ≠ contrato ${signer}`);
  }
  const key = (process.env.REPORT_SIGNER_KEY || '').trim();
  if (key) {
    const derived = addressFromKey(key);
    derived === signer
      ? ok('la clave del oráculo firma como el contrato espera')
      : bad(
          `REPORT_SIGNER_KEY firma como ${derived} y el contrato espera ${signer}: TODOS los cobros se rechazarían`
        );
  } else {
    warn('sin REPORT_SIGNER_KEY no se puede comprobar que la clave del servidor sea la del contrato');
  }

  console.log('\n6. Direcciones repetidas');
  let treasury = null;
  try {
    treasury = await token.treasury();
  } catch {
    // Versión anterior sin tesorería: ya se avisó arriba.
  }
  if (treasury) {
    ok(`treasury = ${treasury}`);
    if (treasury === signer)
      warn('la tesorería y el oráculo son la misma dirección: una sola clave mueve cobros y cuota');
    if (treasury === ethers.ZeroAddress && Number(onchain.maintenanceBps || 0) > 0)
      bad('cuota de mantenimiento sin tesorería: el contrato cobraría a una dirección cero');
  }
  const deployer = (process.env.DEPLOYER_ADDRESS || '').trim();
  if (deployer) {
    const d = ethers.getAddress(deployer);
    if (d === signer) warn('el deployer es también el oráculo: conviene separar las claves');
    const balance = await provider.getBalance(d);
    console.log(`  saldo de ${d}: ${ethers.formatEther(balance)} POL`);
  }

  console.log('');
  if (process.exitCode) console.error('Hay comprobaciones en rojo: no anuncies el lanzamiento todavía.\n');
  else console.log('Todo en verde: el backend puede operar con este contrato.\n');
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
