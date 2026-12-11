const mongoose = require('mongoose');

// Huellas de contenido que no puede volver a publicarse.
//
// La huella es el SHA-256 del archivo original. Se consulta en la subida, antes
// de gastar una conversión, así que reenviar un vídeo que moderación ya tumbó
// (mismo archivo, otro título, otra cuenta) falla en el primer paso.
//
// No sustituye a los reportes: un reporte juzga una publicación concreta, esto
// recuerda el archivo. Por eso la lista la llena sobre todo el rechazo de un
// vídeo, que es donde alguien ya decidió que ese contenido no va.
const blockedHashSchema = new mongoose.Schema(
  {
    // SHA-256 en hexadecimal, en minúsculas: el mismo archivo siempre da la
    // misma cadena, y normalizarla evita duplicados por mayúsculas.
    hash: { type: String, required: true, unique: true, lowercase: true, trim: true },
    reason: { type: String, trim: true, maxlength: 200, default: '' },
    // Vídeo del que salió la huella, cuando el bloqueo nace de un rechazo.
    video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BlockedHash', blockedHashSchema);
