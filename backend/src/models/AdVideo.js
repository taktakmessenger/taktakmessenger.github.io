const mongoose = require('mongoose');

// Vídeo publicitario generado desde la API o el widget embebible.
//
// Vive aparte de `Video` a propósito: un anuncio no es una publicación de un
// usuario, no tiene likes ni comentarios, y puede quedarse en la web del
// cliente sin entrar nunca en el feed. Cuando el dueño decide publicarlo en TAK
// TAK se crea un `Video` normal y se guarda su id en `publishedVideo`.
const adVideoSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    apiKey: { type: mongoose.Schema.Types.ObjectId, ref: 'ApiKey', default: null },

    business: {
      name: { type: String, required: true, trim: true, maxlength: 60 },
      claim: { type: String, trim: true, maxlength: 90, default: '' },
      cta: { type: String, trim: true, maxlength: 40, default: 'Ver más' },
      url: { type: String, trim: true, maxlength: 300, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
    },

    style: { type: String, enum: ['violeta', 'cian', 'dorado'], default: 'violeta' },
    imageUrl: { type: String, trim: true, maxlength: 500, default: '' },

    status: {
      type: String,
      enum: ['queued', 'rendering', 'ready', 'failed'],
      default: 'queued',
      index: true,
    },
    videoUrl: { type: String, default: '' },
    error: { type: String, default: '' },

    durationSeconds: { type: Number, default: 10 },
    width: { type: Number, default: 720 },
    height: { type: Number, default: 1280 },

    // De dónde vino: `embed` cuando lo pidió el widget desde la web del
    // cliente, `api` cuando lo pidió su servidor.
    source: { type: String, enum: ['embed', 'api'], default: 'api' },
    origin: { type: String, default: '' },

    publishedVideo: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', default: null },

    // Publicado como banner dentro de la app. Lo enciende un administrador: es
    // inventario publicitario que ven los usuarios, así que pasa por moderación
    // y no lo decide quien paga la clave.
    publishedAt: { type: Date, default: null, index: true },
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },

    // Usuarios que se registraron después de tocar el banner. Es lo que se
    // factura, así que se guarda quién ya se contó: un mismo usuario no puede
    // pagar dos veces por mucho que vuelva a registrarse o a tocar el banner.
    registrations: { type: Number, default: 0 },
    billedCents: { type: Number, default: 0 },
    attributedUsers: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
  },
  { timestamps: true }
);

adVideoSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('AdVideo', adVideoSchema);
