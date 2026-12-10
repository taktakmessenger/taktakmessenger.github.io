// Comprueba TODO lo que se puede comprobar antes de gastar gas: que el
// artifact sale del fuente, que el nombre está en el bytecode, que el
// despliegue simulado devuelve exactamente el código del artifact y cuánto
// cuesta de verdad. No firma nada y no necesita ninguna clave privada.
//
//   RPC_URL=https://polygon-bor-rpc.publicnode.com \
//   REPORT_SIGNER_ADDRESS=0x... \
//   TREASURY_ADDRESS=0x... \
//   [DEPLOYER_ADDRESS=0x...] \
//   npm run preflight
//
// Sale con código 1 si algo no cuadra.
const fs = require('fs');
const path = require('path');
const solc = require('solc');
const { ethers } = require('ethers');

const ROOT = path.join(__dirname, '..');
const ARTIFACT = path.join(ROOT, 'artifacts', 'TakCoin.json');
const SRC = path.join(ROOT, 'TakCoin.sol');

// Margen sobre el gas estimado al enviar: el precio se mueve entre la
// estimación y el envío.
const GAS_MARGIN_NUM = 13n;
const GAS_MARGIN_DEN = 10n;

const ok = (msg) => console.log(`  OK    ${msg}`);
const bad = (msg) => {
  console.error(`  FALLA ${msg}`);
  process.exitCode = 1;
};

function recompile(artifact) {
  const input = {
    language: 'Solidity',
    sources: { 'TakCoin.sol': { content: fs.readFileSync(SRC, 'utf8') } },
    settings: {
      viaIR: artifact.viaIR === true,
      optimizer: artifact.optimizer || { enabled: true, runs: 200 },
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } },
    },
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors || []).filter((e) => e.severity === 'error');
  if (errors.length) throw new Error(errors.map((e) => e.formattedMessage).join('\n'));
  return { version: solc.version(), contract: output.contracts['TakCoin.sol'].TakCoin };
}

async function main() {
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT, 'utf8'));
  const { RPC_URL } = process.env;
  if (!RPC_URL) throw new Error('Falta RPC_URL');

  const reportSigner = ethers.getAddress(process.env.REPORT_SIGNER_ADDRESS || '');
  const treasury = ethers.getAddress(process.env.TREASURY_ADDRESS || reportSigner);
  const deployer = process.env.DEPLOYER_ADDRESS
    ? ethers.getAddress(process.env.DEPLOYER_ADDRESS)
    : null;

  // Direcciones repetidas: no revierten, pero dejan una sola clave al mando de
  // todo. Se avisa ahora, no después de desplegar.
  if (treasury === reportSigner) {
    console.log('  AVISO tesorería == oráculo: una sola dirección cobra la cuota y firma los vales');
  }
  if (deployer && deployer === reportSigner) {
    console.log('  AVISO deployer == oráculo: separa las claves, el oráculo no debería pagar gas de despliegue');
  }

  const initialSupply = ethers.parseUnits(String(process.env.INITIAL_SUPPLY || '100000000'), 18);
  const halvingSeconds = BigInt(process.env.HALVING_SECONDS || '31536000');
  const rewardFactor = BigInt(process.env.REWARD_FACTOR || '1000000000000000');
  const maintenanceBps = BigInt(process.env.MAINTENANCE_BPS || '1000');
  const maxRewardPerClaim = ethers.parseUnits(String(process.env.MAX_REWARD_PER_CLAIM || '20'), 18);
  const claimCooldown = BigInt(process.env.CLAIM_COOLDOWN || '900');

  console.log('\n1. El artifact sale del fuente');
  if (!artifact.solcVersion) bad('el artifact no declara la versión de solc: vuelve a compilar');
  const built = recompile(artifact);
  if (built.version === artifact.solcVersion) ok(`solc ${built.version}`);
  else bad(`solc del artifact ${artifact.solcVersion} ≠ instalado ${built.version}`);
  if (built.contract.evm.bytecode.object === artifact.bytecode) {
    ok('bytecode idéntico al compilar el fuente');
  } else {
    bad('el bytecode del artifact NO coincide con el fuente: recompila antes de desplegar');
  }
  if (built.contract.evm.deployedBytecode.object === artifact.deployedBytecode) {
    ok('código en cadena idéntico al artifact');
  } else {
    bad('el deployedBytecode del artifact no coincide con el fuente');
  }

  console.log('\n2. Lo que se va a desplegar dice lo que debe');
  const source = fs.readFileSync(SRC, 'utf8');
  const declared = (field) => (source.match(new RegExp(`${field}\\s*=\\s*"([^"]+)"`)) || [])[1];
  for (const field of ['name', 'symbol']) {
    const value = declared(field);
    if (value) ok(`${field} = "${value}" en el fuente`);
    else bad(`no se encuentra ${field} en TakCoin.sol`);
  }
  // El símbolo sí queda como texto en el bytecode. El nombre, con viaIR, solc
  // lo reparte y no aparece en claro: eso se comprueba desplegando (npm test).
  const symbolHex = Buffer.from(declared('symbol') || '', 'utf8').toString('hex');
  if (symbolHex && artifact.bytecode.toLowerCase().includes(symbolHex)) ok(`"${declared('symbol')}" está en el bytecode`);
  else bad('el símbolo no aparece en el bytecode');

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const net = await provider.getNetwork();
  console.log(`\n3. Simulación del despliegue en la red ${net.chainId}`);

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode);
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

  // Una creación de contrato (sin `to`) devuelve el código que quedaría en
  // cadena. Se puede pedir sin gastar gas.
  const from = deployer || ethers.ZeroAddress;
  const simulated = (await provider.call({ data: deployTx.data, from })).slice(2).toLowerCase();
  const expected = artifact.deployedBytecode.toLowerCase();
  if (simulated.length !== expected.length) {
    bad(`el código simulado mide ${simulated.length / 2} bytes y el artifact ${expected.length / 2}`);
  } else {
    // Los valores inmutables (direcciones y números del constructor) son ceros
    // en el artifact y se rellenan al desplegar: ahí es donde deben diferir.
    let huecos = 0;
    let otros = 0;
    for (let i = 0; i < expected.length; i += 2) {
      if (simulated.slice(i, i + 2) === expected.slice(i, i + 2)) continue;
      if (expected.slice(i, i + 2) === '00') huecos += 1;
      else otros += 1;
    }
    if (otros === 0) ok(`el despliegue simulado coincide salvo ${huecos} bytes inmutables`);
    else bad(`${otros} bytes distintos que no son inmutables: el artifact no es este contrato`);
  }

  // Los argumentos, en orden, para desplegar desde MetaMask o Remix sin
  // equivocarse de posición: un cambio de orden despliega un contrato que
  // compila pero hace otra cosa.
  console.log('\nArgumentos del constructor, en orden:');
  [
    ['_reportSigner', reportSigner],
    ['_initialSupply', initialSupply.toString()],
    ['_halvingInterval', halvingSeconds.toString()],
    ['_rewardFactor', rewardFactor.toString()],
    ['_treasury', treasury],
    ['_maintenanceBps', maintenanceBps.toString()],
    ['_maxRewardPerClaim', maxRewardPerClaim.toString()],
    ['_claimCooldown', claimCooldown.toString()],
  ].forEach(([name, value], i) => console.log(`  ${i + 1}. ${name} = ${value}`));

  console.log('\n4. Coste real');
  const gasEstimate = await provider.estimateGas({ ...deployTx, from });
  const fee = await provider.getFeeData();
  const gasPrice = fee.maxFeePerGas || fee.gasPrice;
  const cost = gasEstimate * gasPrice;
  const withMargin = (cost * GAS_MARGIN_NUM) / GAS_MARGIN_DEN;
  console.log(`  gas estimado:   ${gasEstimate}`);
  console.log(`  precio del gas: ${Number(gasPrice) / 1e9} gwei`);
  console.log(`  coste:          ${ethers.formatEther(cost)} POL`);
  console.log(`  con +30 %:      ${ethers.formatEther(withMargin)} POL`);

  if (deployer) {
    const balance = await provider.getBalance(deployer);
    console.log(`  saldo de ${deployer}: ${ethers.formatEther(balance)} POL`);
    if (balance >= withMargin) ok('hay saldo para desplegar con margen');
    else bad(`faltan ${ethers.formatEther(withMargin - balance)} POL en ${deployer}`);
  }

  console.log('');
  if (process.exitCode) console.error('Hay comprobaciones en rojo: no despliegues todavía.\n');
  else console.log('Todo en verde. Se puede desplegar con CONFIRM_DEPLOY=yes.\n');
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
