// Imprime la dirección pública de una clave privada, sin enseñar la clave.
// Sirve para comprobar que el `REPORT_SIGNER_KEY` de Render es el oráculo que el
// contrato tiene en `reportSigner()`:
//
//   REPORT_SIGNER_KEY=0x... npm run oracle-address
const { Wallet } = require('ethers');

const key = (process.env.REPORT_SIGNER_KEY || '').trim();
if (!key) {
  console.error('Falta REPORT_SIGNER_KEY');
  process.exit(1);
}

console.log(new Wallet(key).address);
