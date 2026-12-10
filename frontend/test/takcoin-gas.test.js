import test from 'node:test';
import assert from 'node:assert/strict';
import { gasSymbol, MIN_GAS, gasAmountText, gasShortfallMessage, isGasError } from '../src/lib/takcoin.js';

// El aviso de "te falta POL" es lo que ve el usuario cuando la cartera no puede
// pagar la comisión de red al cobrar el minado. Se prueba el texto y la
// detección del error de la cartera, que es lo que decide qué mensaje sale.
test('gasSymbol y MIN_GAS por red', () => {
  assert.equal(gasSymbol(137), 'POL');
  assert.equal(gasSymbol(56), 'BNB');
  assert.ok(MIN_GAS[137] > 0);
  assert.ok(MIN_GAS[80002] > 0);
});

test('el aviso de gas dice cuánto falta, cuánto hay y que el minado no se pierde', () => {
  const text = gasShortfallMessage(137, '0.0012');
  assert.match(text, /0\.01 POL/);
  assert.match(text, /0\.0012 POL/);
  assert.match(text, /no se pierde/);
  assert.match(text, /Polygon/);
});

test('el aviso usa lo que cuesta ahora el cobro, no un mínimo fijo', () => {
  const text = gasShortfallMessage(137, '0.0012', 0.033);
  assert.match(text, /0\.033 POL/);
  assert.match(text, /0\.0012 POL/);
});

test('la cifra de gas se escribe corta pero sin perder las milésimas', () => {
  assert.equal(gasAmountText(0.04125), '0.041');
  assert.equal(gasAmountText(0.01), '0.01');
  assert.equal(gasAmountText(0.0005), '0.0005');
  assert.equal(gasAmountText(null), '0');
});

test('sin saldo legible el aviso sigue explicando lo necesario', () => {
  const text = gasShortfallMessage(137, null);
  assert.match(text, /0\.01 POL/);
  assert.match(text, /tienes 0 POL/);
});

test('se reconoce el error de comisión de la cartera y no otros', () => {
  assert.equal(isGasError({ code: 'INSUFFICIENT_FUNDS', message: 'x' }), true);
  assert.equal(isGasError(new Error('insufficient funds for gas * price + value')), true);
  assert.equal(isGasError(new Error('insufficient balance for gas')), true);
  assert.equal(isGasError(new Error('user rejected the request')), false);
  assert.equal(isGasError(null), false);
});

// La cuota de mantenimiento se descuenta on-chain; si no se enseña, el usuario
// firma un cobro del que no sabía el reparto.
test('la cuota de mantenimiento se explica solo cuando existe', async () => {
  const { maintenanceShareText } = await import('../src/lib/takcoin.js');
  assert.equal(maintenanceShareText(0), null, 'sin cuota no hay aviso');
  assert.equal(maintenanceShareText(undefined), null);
  assert.match(maintenanceShareText(1000), /10 %/);
  assert.match(maintenanceShareText(1000), /mantenimiento de TAK TAK/);
  assert.match(maintenanceShareText(250), /2\.5 %/);
});

// El contrato de Polygon que quedó desplegado antes del minado no tiene
// `claimMiningReward`. Sin este aviso, el usuario firmaba y la cartera devolvía
// un error de ethers que no explica nada.
test('detecta un contrato que no sabe pagar el minado', async () => {
  const { contractSupportsMining } = await import('../src/lib/takcoin.js');
  assert.equal(contractSupportsMining('0x6080604052a9059cbb66666aa9'), false);
  assert.equal(contractSupportsMining('0x'), false);
  assert.equal(contractSupportsMining(undefined), false);
  assert.equal(contractSupportsMining('0x60806040520adca5d366666aa9'), true);
  assert.equal(contractSupportsMining('0x60806040520ADCA5D3'), true);
});

// El selector se escribía a mano y no coincidía con la firma de la ABI: el
// contrato nuevo se habría tomado por viejo y nadie habría podido cobrar.
test('el selector buscado es el de la firma real de claimMiningReward', async () => {
  const { id } = await import('ethers');
  const { TAKCOIN_ABI, contractSupportsMining } = await import('../src/lib/takcoin.js');
  const signature = TAKCOIN_ABI.find((entry) => entry.startsWith('function claimMiningReward('));
  const selector = id(signature.replace('function ', '')).slice(2, 10);
  assert.equal(contractSupportsMining('0x' + selector), true);
  assert.equal(selector, '0adca5d3');
});
