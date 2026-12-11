const mongoose = require('mongoose');

// Clave de API para que una web de terceros pueda crear vídeos publicitarios
// con TAK TAK sin que el visitante tenga cuenta.
//
// La clave completa se enseña UNA vez, al crearla: en la base solo queda el
// hash. Si se pierde, se revoca y se crea otra. El prefijo se guarda en claro
// para poder identificarla en la lista ("tkt_live_1a2b…") sin poder usarla.
const apiKeySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    prefix: { type: String, required: true, unique: true },
    hash: { type: String, required: true, index: true },
    scopes: { type: [String], default: ['ads:write'] },

    // Dominios donde puede usarse la clave. Vacío = cualquiera (clave pública
    // pensada para pegarse en el HTML de la web del cliente).
    allowedOrigins: { type: [String], default: [] },

    dailyQuota: { type: Number, default: 20, min: 1, max: 500 },

    // Cuota del día en curso. Se reinicia al cambiar `usageDay`.
    usageDay: { type: String, default: null },
    usageCount: { type: Number, default: 0 },

    requestCount: { type: Number, default: 0 },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

apiKeySchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('ApiKey', apiKeySchema);
