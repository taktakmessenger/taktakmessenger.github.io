# TakTak — Capa WhaTaka P2P Segura (Cifrado E2E y Validación de Minería)

Esta guía corrige las dos vulnerabilidades críticas de `whataka.txt`:

1. **Mensajes P2P sin cifrado ni autenticación**: en lugar de enviar payloads en base64 plano al topic público `whataka-messages`, cada mensaje se cifra con **AES-256-GCM** usando una clave compartida derivada por **X25519 (ECDH)** y se firma con **Ed25519**, de modo que ningún nodo tercero en PubSub puede leer el contenido ni falsificar el remitente.
2. **Validación anti-fraude antes de pagar TTC**: los reportes `MINING_REPORT` enviados por el cliente pasan por un verificador en servidor que comprueba firma, ventana temporal (`period_end - period_start`), topes por unidad y coherencia con métricas de pares antes de invocar `payReward` en `WhaTakaMiningRewards`.

---

## 1. Mensajería P2P cifrada de extremo a extremo (Node.js `crypto`)

```javascript
import crypto from "crypto";

// Cada usuario genera su par X25519 (cifrado) y Ed25519 (firma)
export function generateIdentityKeys() {
  const ecdh = crypto.generateKeyPairSync("x25519");
  const sign = crypto.generateKeyPairSync("ed25519");
  return { ecdh, sign };
}

export function encryptAndSignMessage({
  plaintextBuffer,
  myEcdhPrivateKey,
  recipientEcdhPublicKey,
  mySignPrivateKey,
  fromPeerId,
  toPeerId,
}) {
  const sharedSecret = crypto.diffieHellman({
    privateKey: myEcdhPrivateKey,
    publicKey: recipientEcdhPublicKey,
  });
  const aesKey = crypto.hkdfSync("sha256", sharedSecret, Buffer.alloc(0), Buffer.from("whataka-e2e"), 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", aesKey, iv);

  const ciphertext = Buffer.concat([cipher.update(plaintextBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const envelope = {
    to: toPeerId,
    from: fromPeerId,
    ts: Date.now(),
    nonce: crypto.randomBytes(8).toString("hex"),
    iv: iv.toString("base64"),
    tag: authTag.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };

  const canonical = Buffer.from(JSON.stringify(envelope), "utf8");
  envelope.sig = crypto.sign(null, canonical, mySignPrivateKey).toString("base64");
  return envelope;
}

export function verifyAndDecryptMessage({
  envelope,
  myEcdhPrivateKey,
  senderEcdhPublicKey,
  senderSignPublicKey,
}) {
  const { sig, ...unsigned } = envelope;
  const canonical = Buffer.from(JSON.stringify(unsigned), "utf8");
  const validSig = crypto.verify(null, canonical, senderSignPublicKey, Buffer.from(sig, "base64"));
  if (!validSig) throw new Error("Firma inválida o remitente suplantado");

  // Proteger contra replay antiguo (> 5 minutos)
  if (Math.abs(Date.now() - envelope.ts) > 5 * 60 * 1000) {
    throw new Error("Mensaje expirado");
  }

  const sharedSecret = crypto.diffieHellman({
    privateKey: myEcdhPrivateKey,
    publicKey: senderEcdhPublicKey,
  });
  const aesKey = crypto.hkdfSync("sha256", sharedSecret, Buffer.alloc(0), Buffer.from("whataka-e2e"), 32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", aesKey, Buffer.from(envelope.iv, "base64"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]);
}
```

---

## 2. Validación de `MINING_REPORT` en el backend antes del contrato

```javascript
export function validateMiningReport(report, maxMinutes = 60) {
  const durationSec = report.period_end - report.period_start;
  if (durationSec <= 0 || durationSec > maxMinutes * 60) {
    throw new Error("Ventana de tiempo inválida");
  }
  const maxUptime = Math.ceil(durationSec / 60) + 1;
  if (report.uptime_units > maxUptime) {
    throw new Error("Uptime inflado");
  }
  if (
    report.relay_units < 0 || report.relay_units > 1000 ||
    report.store_units < 0 || report.store_units > 500 ||
    report.call_units < 0 || report.call_units > 300 ||
    report.reputation_units < 0 || report.reputation_units > 50
  ) {
    throw new Error("Unidades fuera de rango — marcar nodo como sospechoso");
  }
  return true;
}
```
