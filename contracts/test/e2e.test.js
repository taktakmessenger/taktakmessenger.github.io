// Prueba de extremo a extremo del minado de TakCoin, sobre una EVM local
// (ganache). No toca ninguna red real: despliega el contrato, firma un vale con
// una clave de oráculo de prueba y comprueba que el contrato lo acepta, paga el
// importe correcto y rechaza los intentos de abuso.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const ARTIFACT = path.join(__dirname, '..', 'artifacts', 'TakCoin.json');

// Pesos y factor idénticos a los del backend y el contrato.
const WEIGHTS = { relay: 5, store: 8, uptime: 1, call: 10, reputation: 3 };
const REWARD_FACTOR = 10n ** 15n; // 1e15
const MAINTENANCE_BPS = 1000n; // 10 % de cada cobro, para poder comprobar el reparto
const MAX_REWARD_PER_CLAIM = 150n * 10n ** 18n; // tope por cobro, para probarlo
const CLAIM_COOLDOWN = 60n; // segundos entre cobros

// Orden de secp256k1, para construir la versión maleable de una firma.
const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

const TYPES = [
  'uint256', 'address', 'address', 'bytes32',
  'uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256',
];

function scoreOf(u) {
  return (
    BigInt(u.relay) * BigInt(WEIGHTS.relay) +
    BigInt(u.store) * BigInt(WEIGHTS.store) +
    BigInt(u.uptime) * BigInt(WEIGHTS.uptime) +
    BigInt(u.call) * BigInt(WEIGHTS.call) +
    BigInt(u.reputation) * BigInt(WEIGHTS.reputation)
  );
}

function digestFor({ chainId, contract, user, reportHash, units, deadline }) {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(TYPES, [
      chainId, contract, user, reportHash,
      units.relay, units.store, units.uptime, units.call, units.reputation, deadline,
    ])
  );
}

// La suma de todos los saldos tiene que ser siempre el suministro. Es la
// invariante que el contrato rompía antes de este parche.
async function assertSupplyMatchesBalances(token, holders, label) {
  let sum = 0n;
  for (const holder of holders) sum += await token.balanceOf(holder);
  assert.equal(sum, await token.totalSupply(), `la suma de saldos cuadra con totalSupply (${label})`);
}

async function main() {
  const ganache = require('ganache');
  const server = ganache.server({ logging: { quiet: true }, chain: { chainId: 1337 } });
  await server.listen(8546);
  const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8546');

  try {
    const artifact = JSON.parse(fs.readFileSync(ARTIFACT, 'utf8'));
    const deployer = await provider.getSigner(0);
    const oracle = ethers.Wallet.createRandom().connect(provider);
    // El usuario es una wallet real: firma localmente (personal_sign no está en
    // ganache) y necesita gas, que le manda el deployer.
    const user = ethers.Wallet.createRandom().connect(provider);
    await (await deployer.sendTransaction({ to: user.address, value: ethers.parseEther('1') })).wait();
    // El oráculo también firma transacciones (la quema del fondo), así que necesita gas.
    await (await deployer.sendTransaction({ to: oracle.address, value: ethers.parseEther('1') })).wait();
    const treasury = ethers.Wallet.createRandom().address;

    const initialSupply = ethers.parseUnits('100000000', 18);
    const halvingSeconds = 365n * 24n * 60n * 60n;

    const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, deployer);
    const token = await factory.deploy(
      oracle.address,
      initialSupply,
      halvingSeconds,
      REWARD_FACTOR,
      treasury,
      MAINTENANCE_BPS,
      MAX_REWARD_PER_CLAIM,
      CLAIM_COOLDOWN
    );
    await token.waitForDeployment();
    const address = await token.getAddress();

    // --- Estado inicial ---
    assert.equal(await token.name(), 'TakCoin');
    assert.equal(await token.symbol(), 'TKC');
    assert.equal(await token.decimals(), 18);
    assert.equal(await token.reportSigner(), oracle.address);
    assert.equal(await token.treasury(), treasury);
    assert.equal(await token.maintenanceBps(), MAINTENANCE_BPS);
    assert.equal(await token.maxRewardPerClaim(), MAX_REWARD_PER_CLAIM);
    assert.equal(await token.claimCooldown(), CLAIM_COOLDOWN);
    assert.equal(await token.totalSupply(), initialSupply, 'suministro inicial');
    assert.equal(await token.rewardPool(), initialSupply, 'todo va al fondo');
    assert.equal(
      await token.balanceOf(address),
      initialSupply,
      'el fondo vive en el saldo del contrato, no en el aire'
    );
    await assertSupplyMatchesBalances(token, [address], 'despliegue');
    console.log('OK estado inicial: 100M TKC en el fondo, saldo del contrato y suministro cuadran');

    // --- El vale paga lo mismo que calculo el backend ---
    // 100.000 puntos = 100 TKC (con rewardFactor 1e15: 1.000 puntos = 1 TKC).
    const units = { relay: 0, store: 0, uptime: 100000, call: 0, reputation: 0 };
    const onChainReward = await token.rewardFor(units.relay, units.store, units.uptime, units.call, units.reputation);
    const expectedReward = (scoreOf(units) * REWARD_FACTOR) / 1n;
    assert.equal(onChainReward, expectedReward, 'rewardFor coincide con el backend');
    assert.equal(onChainReward, ethers.parseUnits('100', 18), '100.000 puntos = 100 TKC');
    console.log(`OK rewardFor coincide con el backend: ${ethers.formatUnits(onChainReward, 18)} TKC`);

    const chainId = (await provider.getNetwork()).chainId;
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
    const reportHash = ethers.keccak256(ethers.toUtf8Bytes('test-report-1'));
    const digest = digestFor({ chainId, contract: address, user: user.address, reportHash, units, deadline });
    const signature = await oracle.signMessage(ethers.getBytes(digest));

    // staticCall: comprueba que el contrato aceptaria el vale, sin gastar gas.
    await token.connect(user).claimMiningReward.staticCall(
      reportHash, units.relay, units.store, units.uptime, units.call, units.reputation, deadline, signature
    );
    console.log('OK staticCall acepta el vale valido');

    // --- Firma manipulada: rechazada ---
    const badSignature = await user.signMessage(ethers.getBytes(digest));
    let rejected = false;
    try {
      await token.connect(user).claimMiningReward.staticCall(
        reportHash, units.relay, units.store, units.uptime, units.call, units.reputation, deadline, badSignature
      );
    } catch { rejected = true; }
    assert.ok(rejected, 'una firma ajena debe rechazarse');
    console.log('OK rechaza un vale con firma que no es del oraculo');

    // --- Firma maleable: la versión con s' = n - s se rechaza ---
    const malleableHash = ethers.keccak256(ethers.toUtf8Bytes('test-report-malleable'));
    const malleableDigest = digestFor({
      chainId, contract: address, user: user.address, reportHash: malleableHash, units, deadline,
    });
    const m = ethers.Signature.from(await oracle.signMessage(ethers.getBytes(malleableDigest)));
    const flipped = ethers.concat([
      m.r,
      ethers.toBeHex(SECP256K1_N - BigInt(m.s), 32),
      ethers.toBeHex(m.v === 27 ? 28 : 27, 1),
    ]);
    let malleableRejected = false;
    try {
      await token.connect(user).claimMiningReward.staticCall(
        malleableHash, units.relay, units.store, units.uptime, units.call, units.reputation, deadline, flipped
      );
    } catch { malleableRejected = true; }
    assert.ok(malleableRejected, 'la segunda firma válida del mismo vale debe rechazarse');
    console.log('OK rechaza la firma maleable (s > n/2)');

    // --- Cobro real: el importe se reparte entre usuario y mantenimiento ---
    const fee = (expectedReward * MAINTENANCE_BPS) / 10000n;
    const payout = expectedReward - fee;
    const before = await token.balanceOf(user.address);
    const tx = await token.connect(user).claimMiningReward(
      reportHash, units.relay, units.store, units.uptime, units.call, units.reputation, deadline, signature
    );
    await tx.wait();
    const after = await token.balanceOf(user.address);
    assert.equal(after - before, payout, 'el usuario cobra la recompensa menos la cuota');
    assert.equal(await token.balanceOf(treasury), fee, 'la cuota llega a la tesoreria en el acto');
    assert.equal(await token.rewardPool(), initialSupply - expectedReward, 'el fondo baja lo pagado');
    assert.equal(
      await token.balanceOf(address),
      initialSupply - expectedReward,
      'el saldo del contrato baja exactamente lo pagado'
    );
    assert.equal(await token.usedReport(reportHash), true, 'el informe queda marcado como usado');
    await assertSupplyMatchesBalances(token, [address, treasury, user.address], 'tras el cobro');
    console.log(
      `OK cobro real: +${ethers.formatUnits(after - before, 18)} TKC al usuario, ` +
        `${ethers.formatUnits(fee, 18)} a mantenimiento`
    );

    // --- Anti-replay: el mismo informe no se cobra dos veces ---
    let replayRejected = false;
    try {
      await token.connect(user).claimMiningReward.staticCall(
        reportHash, units.relay, units.store, units.uptime, units.call, units.reputation, deadline, signature
      );
    } catch { replayRejected = true; }
    assert.ok(replayRejected, 'no se puede cobrar dos veces el mismo informe');
    console.log('OK anti-replay: el mismo informe no se cobra dos veces');

    // --- Vale caducado: rechazado ---
    // Una hora atrás: con un segundo, el reloj del bloque puede ir por detrás
    // del de la máquina y el vale todavía colaría.
    const pastDeadline = BigInt(Math.floor(Date.now() / 1000) - 3600);
    const oldHash = ethers.keccak256(ethers.toUtf8Bytes('test-report-old'));
    const oldDigest = digestFor({ chainId, contract: address, user: user.address, reportHash: oldHash, units, deadline: pastDeadline });
    const oldSignature = await oracle.signMessage(ethers.getBytes(oldDigest));
    let expiredRejected = false;
    try {
      await token.connect(user).claimMiningReward.staticCall(
        oldHash, units.relay, units.store, units.uptime, units.call, units.reputation, pastDeadline, oldSignature
      );
    } catch { expiredRejected = true; }
    assert.ok(expiredRejected, 'un vale caducado debe rechazarse');
    console.log('OK rechaza un vale caducado');

    // --- Espera entre cobros: el cobro seguido de la misma wallet se rechaza ---
    // El cobro real de arriba dejó apuntado el momento, así que ahora mismo la
    // wallet no puede volver a cobrar aunque el vale sea válido.
    const smallUnits = { relay: 0, store: 0, uptime: 10000, call: 0, reputation: 0 }; // 10 TKC
    const smallHash = ethers.keccak256(ethers.toUtf8Bytes('test-report-cooldown'));
    const smallDigest = digestFor({ chainId, contract: address, user: user.address, reportHash: smallHash, units: smallUnits, deadline });
    const smallSignature = await oracle.signMessage(ethers.getBytes(smallDigest));
    assert.ok((await token.lastClaimAt(user.address)) > 0n, 'el contrato apunta el último cobro');
    let cooldownRejected = false;
    try {
      await token.connect(user).claimMiningReward.staticCall(
        smallHash, smallUnits.relay, smallUnits.store, smallUnits.uptime, smallUnits.call, smallUnits.reputation, deadline, smallSignature
      );
    } catch (e) { cooldownRejected = String(e.message || e).includes('espera entre cobros'); }
    assert.ok(cooldownRejected, 'dos cobros seguidos de la misma wallet deben rechazarse');
    console.log('OK rechaza dos cobros seguidos de la misma wallet');

    // Pasada la espera, el mismo vale entra.
    await provider.send('evm_increaseTime', [Number(CLAIM_COOLDOWN) + 1]);
    await provider.send('evm_mine', []);
    await token.connect(user).claimMiningReward.staticCall(
      smallHash, smallUnits.relay, smallUnits.store, smallUnits.uptime, smallUnits.call, smallUnits.reputation, deadline, smallSignature
    );
    console.log('OK pasada la espera, el cobro entra');

    // --- Tope por cobro: un vale por encima del tope se rechaza ---
    // Es la red que limita el daño si la clave del oráculo se filtra: ni un vale
    // enorme vacía el fondo en una sola transacción.
    const bigUnits = { relay: 0, store: 0, uptime: 200000, call: 0, reputation: 0 }; // 200 TKC
    const bigHash = ethers.keccak256(ethers.toUtf8Bytes('test-report-big'));
    const bigDigest = digestFor({ chainId, contract: address, user: user.address, reportHash: bigHash, units: bigUnits, deadline });
    const bigSignature = await oracle.signMessage(ethers.getBytes(bigDigest));
    let capRejected = false;
    try {
      await token.connect(user).claimMiningReward.staticCall(
        bigHash, bigUnits.relay, bigUnits.store, bigUnits.uptime, bigUnits.call, bigUnits.reputation, deadline, bigSignature
      );
    } catch (e) { capRejected = String(e.message || e).includes('supera el tope por cobro'); }
    assert.ok(capRejected, 'un vale por encima del tope por cobro debe rechazarse');
    console.log('OK rechaza un vale por encima del tope por cobro (200 > 150 TKC)');

    // --- Quema: el suministro baja y la invariante se mantiene ---
    const burnAmount = after / 2n;
    await (await token.connect(user).burn(burnAmount)).wait();
    assert.equal(await token.totalSupply(), initialSupply - burnAmount, 'quemar reduce totalSupply');
    await assertSupplyMatchesBalances(token, [address, treasury, user.address], 'tras quemar');
    console.log('OK quema reduce totalSupply (deflacionario)');

    // --- Quema desde el fondo: solo el oráculo, y también cuadra ---
    let burnRejected = false;
    try {
      await token.connect(user).burnFromPool.staticCall(ethers.parseUnits('1', 18));
    } catch { burnRejected = true; }
    assert.ok(burnRejected, 'quemar del fondo es cosa del oráculo');
    const poolBefore = await token.balanceOf(address);
    await (await token.connect(oracle).burnFromPool(ethers.parseUnits('1000', 18))).wait();
    assert.equal(await token.balanceOf(address), poolBefore - ethers.parseUnits('1000', 18));
    assert.equal(await token.rewardPool(), initialSupply - expectedReward - ethers.parseUnits('1000', 18));
    await assertSupplyMatchesBalances(token, [address, treasury, user.address], 'tras quemar del fondo');
    console.log('OK quema desde el fondo: solo el oraculo, y el saldo del contrato la sigue');

    console.log('\nTODO OK: contrato desplegado, vale verificado on-chain y abusos rechazados.');
  } finally {
    await server.close();
  }
}

main().catch((e) => {
  console.error('FALLO:', e.message || e);
  process.exit(1);
});
