const fs = require('fs');
const crypto = require('crypto');
const BlockedHash = require('../models/BlockedHash');

// Huella de un archivo, calculada en streaming: un original puede pesar 200 MB y
// leerlo entero en memoria por cada subida no es aceptable.
function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function normalize(hash) {
  return String(hash || '').trim().toLowerCase();
}

// `exists` y no `findOne`: solo importa si está, y así Mongo puede resolverlo
// por el índice único sin traer el documento.
async function isBlocked(hash) {
  const key = normalize(hash);
  if (!key) return false;
  return Boolean(await BlockedHash.exists({ hash: key }));
}

// Idempotente: bloquear dos veces la misma huella (dos rechazos del mismo
// archivo) actualiza el motivo en vez de fallar por el índice único.
async function blockHash({ hash, reason = '', video = null, createdBy = null }) {
  const key = normalize(hash);
  if (!key) throw new Error('La huella es obligatoria');

  const set = { reason };
  if (video) set.video = video;
  if (createdBy) set.createdBy = createdBy;

  return BlockedHash.findOneAndUpdate(
    { hash: key },
    { $set: set },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

async function unblockHash(hash) {
  const key = normalize(hash);
  if (!key) return { removed: false };
  const result = await BlockedHash.deleteOne({ hash: key });
  return { removed: result.deletedCount > 0 };
}

async function listBlocked({ limit = 200 } = {}) {
  return BlockedHash.find().sort({ createdAt: -1 }).limit(limit).lean();
}

module.exports = { hashFile, isBlocked, blockHash, unblockHash, listBlocked };
