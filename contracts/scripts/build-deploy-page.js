// Genera una página de una sola pieza para desplegar TakCoin firmando con
// MetaMask: el ABI, el bytecode y ethers van dentro del HTML, así que en el
// momento de firmar no se carga nada de fuera.
//
//   node scripts/build-deploy-page.js [salida.html]
//
// La firma la hace la cartera del usuario: la página nunca ve una clave
// privada. Los argumentos salen del artifact y se pueden editar, pero vienen
// con los valores del despliegue previsto.
const fs = require('fs');
const path = require('path');
const { keccak256 } = require('ethers');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join('/tmp/taktak-deploy', 'index.html');

const artifact = JSON.parse(fs.readFileSync(path.join(ROOT, 'artifacts', 'TakCoin.json'), 'utf8'));
const ethersUmd = fs.readFileSync(path.join(ROOT, 'node_modules', 'ethers', 'dist', 'ethers.umd.min.js'), 'utf8');

const bytecodeHash = keccak256(`0x${artifact.bytecode}`);

const ARGS = [
  ['_reportSigner', '0x249e5B75918cC800473Af9E36FeEb4baC5126b9F', 'Oráculo que firma los vales de minado'],
  ['_initialSupply', '100000000000000000000000000', '100 M TKC con 18 decimales'],
  ['_halvingInterval', '31536000', 'Segundos entre halvings (365 días)'],
  ['_rewardFactor', '1000000000000000', '0,001 TKC por punto de score'],
  ['_treasury', '0xb8AE095350e8B141204b4bD61894be08EFed54fc', 'Cobra el 10 % de cada cobro'],
  ['_maintenanceBps', '1000', 'Cuota de mantenimiento (1000 = 10 %)'],
  ['_maxRewardPerClaim', '20000000000000000000', 'Tope por cobro: 20 TKC'],
  ['_claimCooldown', '900', 'Segundos entre cobros de una wallet'],
];

const rows = ARGS.map(
  ([name, value, hint], i) => `        <label class="arg">
          <span class="arg-name">${i + 1}. ${name}</span>
          <input id="arg-${i}" value="${value}" spellcheck="false" autocomplete="off" />
          <span class="arg-hint">${hint}</span>
        </label>`
).join('\n');

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Desplegar TakCoin en Polygon</title>
<style>
  :root { color-scheme: dark; --violet: #7c3aed; --bg: #0b0a12; --card: #15131f; --line: #2a2640; --text: #ece9f7; --muted: #9b95b8; --ok: #34d399; --bad: #f87171; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; padding: 20px 16px 40px; }
  main { max-width: 560px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { color: var(--muted); font-size: 13px; margin-bottom: 20px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px; margin-bottom: 14px; }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; font-size: 14px; }
  .row span:last-child { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .arg { display: block; margin-bottom: 12px; }
  .arg-name { display: block; font-size: 12px; color: var(--muted); margin-bottom: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  input { width: 100%; background: #0d0b16; color: var(--text); border: 1px solid var(--line); border-radius: 9px; padding: 10px 12px; font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; }
  input:focus { outline: 2px solid var(--violet); outline-offset: 1px; }
  .arg-hint { display: block; font-size: 11px; color: var(--muted); margin-top: 3px; }
  button { width: 100%; border: 0; border-radius: 12px; padding: 15px; font-size: 16px; font-weight: 650; color: #fff; background: var(--violet); cursor: pointer; }
  button:disabled { background: #3b3555; color: var(--muted); cursor: not-allowed; }
  button.secondary { background: transparent; border: 1px solid var(--line); color: var(--text); font-size: 14px; padding: 11px; }
  .status { display: flex; align-items: center; gap: 8px; font-size: 14px; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); }
  .dot.ok { background: var(--ok); }
  .dot.bad { background: var(--bad); }
  #log { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--muted); white-space: pre-wrap; margin-top: 10px; }
  .addr { font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; background: #0d0b16; border: 1px solid var(--line); border-radius: 9px; padding: 12px; margin: 8px 0; }
  a { color: #a78bfa; }
  .hash { font: 11px ui-monospace, monospace; color: var(--muted); word-break: break-all; }
  .warn { border-color: #7c2d12; background: #1c1210; }
  .hidden { display: none; }
</style>
</head>
<body>
<main>
  <h1>Desplegar TakCoin</h1>
  <div class="sub">Polygon (137) · suministro 100 M TKC al fondo del contrato · firma tu cartera</div>

  <div class="card">
    <div class="row"><span>Cartera</span><span id="account">sin conectar</span></div>
    <div class="row"><span>Red</span><span id="chain">—</span></div>
    <div class="row"><span>Saldo</span><span id="balance">—</span></div>
    <div class="row"><span>Coste estimado</span><span id="cost">—</span></div>
    <div class="status" style="margin-top:10px"><i class="dot" id="dot"></i><span id="state">Conecta la cartera para empezar</span></div>
    <div id="log"></div>
  </div>

  <div class="card hidden warn" id="edited">
    <div class="sub" style="margin:0 0 6px">Has cambiado argumentos</div>
    <div id="edited-list" class="arg-hint"></div>
  </div>

  <div class="card">
    <div class="sub" style="margin:0 0 12px">Argumentos del constructor, en orden</div>
${rows}
  </div>

  <div class="card">
    <div class="sub" style="margin:0 0 6px">Bytecode keccak256</div>
    <div class="hash" id="hash">${bytecodeHash}</div>
    <div class="arg-hint" style="margin-top:6px">Compáralo con <code>contracts/artifacts/TakCoin.json</code> antes de firmar.</div>
  </div>

  <button id="connect">Conectar MetaMask</button>
  <button id="deploy" class="secondary hidden">Desplegar TakCoin</button>

  <div class="card hidden" id="done">
    <div class="sub" style="margin:0 0 6px">Contrato desplegado</div>
    <div class="addr" id="address"></div>
    <button class="secondary" id="copy">Copiar dirección</button>
    <div class="arg-hint" style="margin-top:10px">Pásale esta dirección a OpenHands para verificar el despliegue y configurar el backend.</div>
  </div>
</main>

<script>${ethersUmd}</script>
<script>
const ABI = ${JSON.stringify(artifact.abi)};
const BYTECODE = '0x${artifact.bytecode}';
const ARG_COUNT = ${ARGS.length};
const EXPECTED = ${JSON.stringify(ARGS.map(([, value]) => value))};
const ARGS_NAMES = ${JSON.stringify(ARGS.map(([name]) => name))};
const POLYGON = { chainId: '0x89', name: 'Polygon' };
const RPC = 'https://polygon-bor-rpc.publicnode.com';

const $ = (id) => document.getElementById(id);
const log = (msg) => { $('log').textContent = msg; };
const setState = (text, kind) => { $('state').textContent = text; $('dot').className = 'dot ' + (kind || ''); };

function args() { return Array.from({ length: ARG_COUNT }, (_, i) => $('arg-' + i).value.trim()); }

function changed() {
  return args().map((v, i) => (v === EXPECTED[i] ? null : i)).filter((i) => i !== null);
}

function markEdited() {
  const list = changed();
  const box = $('edited');
  if (!list.length) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  $('edited-list').textContent = list
    .map((i) => ARGS_NAMES[i] + ': ' + EXPECTED[i] + ' → ' + args()[i])
    .join('\\n');
}

async function connect() {
  if (!window.ethereum) {
    setState('Abre esta página dentro de MetaMask', 'bad');
    return null;
  }
  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send('eth_requestAccounts', []);
  return provider;
}

async function refresh(provider) {
  const net = await provider.getNetwork();
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  const balance = await provider.getBalance(address);
  $('account').textContent = address.slice(0, 6) + '…' + address.slice(-4);
  $('chain').textContent = net.chainId === 137n ? 'Polygon (137)' : 'chain ' + net.chainId;
  $('balance').textContent = Number(ethers.formatEther(balance)).toFixed(3) + ' POL';
  if (net.chainId !== 137n) {
    setState('Cambia la red a Polygon', 'bad');
    $('deploy').classList.add('hidden');
    return null;
  }
  const factory = new ethers.ContractFactory(ABI, BYTECODE);
  try {
    const tx = await factory.getDeployTransaction(...args());
    const gas = await provider.estimateGas(tx);
    const fee = await provider.getFeeData();
    const price = fee.maxFeePerGas || fee.gasPrice;
    $('cost').textContent = Number(ethers.formatEther(gas * price)).toFixed(3) + ' POL';
    setState('Listo para desplegar', 'ok');
    $('deploy').classList.remove('hidden');
  } catch (e) {
    setState('Revisa los argumentos: ' + (e.shortMessage || e.message), 'bad');
    $('deploy').classList.add('hidden');
  }
  return signer;
}

$('connect').onclick = async () => {
  try {
    const provider = await connect();
    if (provider) await refresh(provider);
  } catch (e) {
    setState(e.shortMessage || e.message, 'bad');
  }
};

$('deploy').onclick = async () => {
  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await refresh(provider);
  if (!signer) return;
  const summary = [
    'Vas a desplegar TakCoin en Polygon (137).',
    '',
    'Suministro: ' + ethers.formatUnits(args()[1], 18) + ' TKC, todo al fondo del contrato.',
    'Oráculo: ' + args()[0],
    'Tesorería: ' + args()[4] + ' (cuota ' + Number(args()[5]) / 100 + ' %)',
    changed().length ? '\\nOJO: has cambiado ' + changed().length + ' argumento(s) respecto a los previstos.' : '',
    '',
    '¿Firmar con la cartera?',
  ].join('\\n');
  if (!confirm(summary)) return;
  $('deploy').disabled = true;
  try {
    setState('Firmando…', '');
    const factory = new ethers.ContractFactory(ABI, BYTECODE, signer);
    const contract = await factory.deploy(...args());
    log('tx: ' + contract.deploymentTransaction().hash);
    setState('Esperando confirmación…', '');
    await contract.waitForDeployment();
    const address = await contract.getAddress();
    $('address').textContent = address;
    $('done').classList.remove('hidden');
    $('deploy').classList.add('hidden');
    setState('Desplegado', 'ok');
    const supply = await contract.totalSupply();
    const pool = await contract.rewardPool();
    const held = await contract.balanceOf(address);
    log('suministro: ' + ethers.formatUnits(supply, 18) + ' TKC\\nfondo: ' + ethers.formatUnits(pool, 18) + ' TKC\\nen el contrato: ' + ethers.formatUnits(held, 18) + ' TKC');
  } catch (e) {
    setState(e.shortMessage || e.message, 'bad');
    $('deploy').disabled = false;
  }
};

$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('address').textContent);
  $('copy').textContent = 'Copiado';
};

for (let i = 0; i < ARG_COUNT; i += 1) $('arg-' + i).addEventListener('input', markEdited);

if (window.ethereum) {
  window.ethereum.on?.('chainChanged', () => location.reload());
  window.ethereum.on?.('accountsChanged', () => location.reload());
}
</script>
</body>
</html>
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`Página escrita en ${OUT}`);
console.log(`Bytecode keccak256: ${bytecodeHash}`);
