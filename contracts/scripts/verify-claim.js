// Prueba de humo del cobro real: firma un vale con la clave del oráculo y lo
// simula contra el contrato desplegado, sin gastar gas ni mover fondos.
//
// Comprueba lo único que `check-deploy` no puede: que el digest del backend, la
// firma del oráculo y el `ecrecover` del contrato coinciden de verdad. Si esto
// pasa, el cobro del usuario pasa; si falla, fallaría también en producción y el
// usuario pagaría gas para nada.
//
//   RPC_URL=... MINING_CONTRACT=0x... REPORT_SIGNER_KEY=0x... npm run verify-claim
const { ethers } = require('ethers');

const RPC = process.env.RPC_URL || 'https://polygon-bor-rpc.publicnode.com';
const CONTRACT = process.env.MINING_CONTRACT;
const KEY = process.env.REPORT_SIGNER_KEY;

const ABI = [
  'function rewardFor(uint256,uint256,uint256,uint256,uint256) view returns (uint256)',
  'function claimMiningReward(bytes32,uint256,uint256,uint256,uint256,uint256,uint256,bytes)',
];

function fail(message) {
  console.error(`FALLA ${message}`);
  process.exit(1);
}

(async () => {
  if (!CONTRACT) fail('falta MINING_CONTRACT');
  if (!KEY) fail('falta REPORT_SIGNER_KEY');

  const provider = new ethers.JsonRpcProvider(RPC);
  const { chainId } = await provider.getNetwork();
  const token = new ethers.Contract(CONTRACT, ABI, provider);

  const voucher = require('../../backend/src/lib/voucher');
  const user = ethers.Wallet.createRandom().address;
  const units = voucher.unitsForCoins(1);
  const reportHash = voucher.reportHashFor(`verify-${Date.now()}`);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

  const onChain = await token.rewardFor(units.relay, units.store, units.uptime, units.call, units.reputation);
  const inBackend = voucher.rewardFor(units);
  if (onChain !== inBackend) {
    fail(`el contrato paga ${ethers.formatUnits(onChain, 18)} TKC y el backend calcula ${ethers.formatUnits(inBackend, 18)}`);
  }
  console.log(`OK    rewardFor coincide: ${ethers.formatUnits(onChain, 18)} TKC`);

  const digest = voucher.digestFor({ chainId, contract: CONTRACT, user, reportHash, units, deadline });
  const claim = (signature) =>
    token.claimMiningReward.staticCall(
      reportHash, units.relay, units.store, units.uptime, units.call, units.reputation, deadline, signature, { from: user }
    );

  try {
    await claim(voucher.signDigest(KEY, digest));
  } catch (e) {
    fail(`el vale del oráculo real se rechaza: ${e.shortMessage || e.message}`);
  }
  console.log(`OK    el vale firmado con la clave del oráculo se acepta (${voucher.signerAddress(KEY)})`);

  try {
    await claim(voucher.signDigest(ethers.Wallet.createRandom().privateKey, digest));
    fail('un vale firmado por otra clave se aceptó: el contrato no está comprobando la firma');
  } catch {
    console.log('OK    un vale de otra clave se rechaza');
  }

  console.log('\nEl cobro funcionará: el backend firma lo que el contrato reconoce.');
})().catch((e) => fail(e.shortMessage || e.message));
