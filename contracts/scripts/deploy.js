// Despliega TakCoin en la red que diga RPC_URL. Sin claves en el código: todo
// sale de variables de entorno.
//
//   RPC_URL                 endpoint de la red (p. ej. Polygon 137)
//   DEPLOYER_KEY            clave privada que paga el gas (necesita POL/BNB)
//   REPORT_SIGNER_ADDRESS   dirección pública del oráculo (la clave vive en el relé)
//   TREASURY_ADDRESS        dónde cae la cuota de mantenimiento (por defecto, el deployer)
//   MAINTENANCE_BPS         cuota de mantenimiento en puntos básicos (por defecto
//                           1000 = 10 %, el mismo valor que MINING_MAINTENANCE_BPS
//                           del backend: si no coinciden, la app enseña una
//                           cuota que el contrato no cobra)
//   INITIAL_SUPPLY          opcional, por defecto 100000000 (100M TKC, el
//                           suministro del README y del tope MAX_SUPPLY)
//   HALVING_SECONDS         opcional, por defecto 31536000 (365 días)
//   REWARD_FACTOR           opcional, por defecto 1e15 (0,001 TKC por punto)
//   MAX_REWARD_PER_CLAIM    opcional, tope de TKC por cobro (por defecto 20)
//   CLAIM_COOLDOWN          opcional, segundos entre cobros de una wallet (por defecto 900)
//   CONFIRM_DEPLOY          en redes reales hay que poner "yes" para que despliegue
//
// La dirección resultante se guarda en contracts/deployments/<chainId>.json.
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const ARTIFACT = path.join(__dirname, '..', 'artifacts', 'TakCoin.json');

// Redes donde un despliegue gasta dinero de verdad: ahí se exige confirmación.
const MAINNETS = new Set([56, 137]);
// Tope de la cuota de mantenimiento, igual que el contrato.
const MAX_MAINTENANCE_BPS = 2000n;

function envAddress(name) {
  const value = (process.env[name] || '').trim();
  if (!value) return null;
  if (!ethers.isAddress(value)) throw new Error(`${name} no es una dirección válida: ${value}`);
  return ethers.getAddress(value);
}

async function main() {
  const { RPC_URL, DEPLOYER_KEY } = process.env;
  if (!RPC_URL) throw new Error('Falta RPC_URL');
  if (!DEPLOYER_KEY) throw new Error('Falta DEPLOYER_KEY');

  const reportSigner = envAddress('REPORT_SIGNER_ADDRESS');
  if (!reportSigner) throw new Error('Falta REPORT_SIGNER_ADDRESS (o no es una dirección válida)');

  const initialSupply = ethers.parseUnits(String(process.env.INITIAL_SUPPLY || '100000000'), 18);
  const halvingSeconds = BigInt(process.env.HALVING_SECONDS || '31536000');
  const rewardFactor = BigInt(process.env.REWARD_FACTOR || '1000000000000000'); // 1e15
  const maintenanceBps = BigInt(process.env.MAINTENANCE_BPS || '1000');
  const maxRewardPerClaim = ethers.parseUnits(String(process.env.MAX_REWARD_PER_CLAIM || '20'), 18);
  const claimCooldown = BigInt(process.env.CLAIM_COOLDOWN || '900');

  if (maintenanceBps < 0n || maintenanceBps > MAX_MAINTENANCE_BPS) {
    throw new Error(`MAINTENANCE_BPS fuera de rango (0-${MAX_MAINTENANCE_BPS})`);
  }

  const artifact = JSON.parse(fs.readFileSync(ARTIFACT, 'utf8'));
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(DEPLOYER_KEY, provider);

  const net = await provider.getNetwork();
  const treasury = envAddress('TREASURY_ADDRESS') || wallet.address;
  const balance = await provider.getBalance(wallet.address);

  console.log(`Red: chainId ${net.chainId}`);
  console.log(`Deployer: ${wallet.address}`);
  console.log(`Gas disponible: ${ethers.formatEther(balance)}`);
  console.log(`Oráculo: ${reportSigner}`);
  console.log(`Tesorería: ${treasury} · cuota de mantenimiento: ${Number(maintenanceBps) / 100} %`);
  console.log(
    `Tope por cobro: ${ethers.formatUnits(maxRewardPerClaim, 18)} TKC · espera entre cobros: ${claimCooldown} s`
  );

  if (balance === 0n) throw new Error('La wallet del deployer no tiene gas (POL/BNB).');

  // Presupuesto antes de firmar nada: si no llega, mejor saberlo aquí.
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const deployTx = await factory.getDeployTransaction(
    reportSigner,
    initialSupply,
    halvingSeconds,
    rewardFactor,
    treasury,
    maintenanceBps,
    maxRewardPerClaim,
    claimCooldown
  );
  const [gasEstimate, feeData] = await Promise.all([
    provider.estimateGas({ ...deployTx, from: wallet.address }),
    provider.getFeeData(),
  ]);
  const gasPrice = feeData.maxFeePerGas || feeData.gasPrice || 0n;
  const cost = gasEstimate * gasPrice;
  console.log(`Coste estimado: ${ethers.formatEther(cost)} (gas ${gasEstimate})`);
  if (balance < cost) throw new Error('Saldo insuficiente para pagar el gas estimado.');

  if (MAINNETS.has(Number(net.chainId)) && (process.env.CONFIRM_DEPLOY || '') !== 'yes') {
    throw new Error(
      `Estás desplegando en la red real ${net.chainId}. Revisa los datos y repite con CONFIRM_DEPLOY=yes.`
    );
  }

  console.log('Desplegando TakCoin...');
  const contract = await factory.deploy(
    reportSigner,
    initialSupply,
    halvingSeconds,
    rewardFactor,
    treasury,
    maintenanceBps,
    maxRewardPerClaim,
    claimCooldown
  );
  const tx = contract.deploymentTransaction();
  console.log(`tx: ${tx.hash}`);
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  const supply = await contract.totalSupply();
  const pool = await contract.rewardPool();
  const held = await contract.balanceOf(address);

  console.log(`\nTakCoin desplegado en: ${address}`);
  console.log(`  name:      ${await contract.name()}`);
  console.log(`  symbol:    ${await contract.symbol()}`);
  console.log(`  supply:    ${ethers.formatUnits(supply, 18)} TKC`);
  console.log(`  pool:      ${ethers.formatUnits(pool, 18)} TKC`);
  console.log(`  en el contrato: ${ethers.formatUnits(held, 18)} TKC`);
  console.log(`  signer:    ${await contract.reportSigner()}`);
  console.log(`  treasury:  ${await contract.treasury()}`);
  console.log(`  cuota:     ${Number(await contract.maintenanceBps()) / 100} %`);
  console.log(`  tope/cobro: ${ethers.formatUnits(await contract.maxRewardPerClaim(), 18)} TKC`);
  console.log(`  espera:     ${await contract.claimCooldown()} s`);

  // El fallo que se corrigió: si el saldo del contrato no es el fondo, el token
  // miente a exploradores y carteras. Se comprueba antes de dar el despliegue
  // por bueno.
  if (held !== pool) throw new Error('El saldo del contrato no coincide con el fondo: NO usar este despliegue.');

  const dir = path.join(__dirname, '..', 'deployments');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${net.chainId}.json`);
  fs.writeFileSync(
    out,
    JSON.stringify(
      {
        chainId: Number(net.chainId),
        address,
        reportSigner,
        treasury,
        maintenanceBps: maintenanceBps.toString(),
        maxRewardPerClaim: maxRewardPerClaim.toString(),
        claimCooldown: claimCooldown.toString(),
        initialSupply: initialSupply.toString(),
        halvingSeconds: halvingSeconds.toString(),
        rewardFactor: rewardFactor.toString(),
        deployer: wallet.address,
        txHash: tx.hash,
        deployedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  console.log(`Guardado en ${path.relative(process.cwd(), out)}`);

  console.log('\nPega esto en el panel del backend (Render) y reinicia:');
  console.log(`  MINING_CONTRACT=${address}`);
  console.log(`  CHAIN_ID=${net.chainId}`);
  console.log(`  RPC_URL=${RPC_URL}`);
  console.log('Y actualiza contracts/deployments en el repo y el README del token.');
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
