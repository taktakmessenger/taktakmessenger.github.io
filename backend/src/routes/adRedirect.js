const express = require('express');
const mongoose = require('mongoose');
const AdVideo = require('../models/AdVideo');
const adVideoService = require('../services/adVideoService');
const { asyncHandler } = require('../utils/http');

// Enlace del botón del banner: cuenta el clic, deja la cookie que atribuirá el
// registro al anuncio y manda a la persona a la web del anunciante. Si el
// anuncio ya no está publicado, redirige igual (el botón puede estar en caché)
// pero sin contar nada.
const router = express.Router();

function safeTarget(url) {
  return /^https?:\/\//i.test(url || '') ? url : null;
}

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const ad = mongoose.isValidObjectId(req.params.id)
      ? await AdVideo.findOneAndUpdate(
          { _id: req.params.id, publishedAt: { $ne: null } },
          { $inc: { clicks: 1 } },
          { new: true }
        )
      : null;

    if (ad) {
      res.setHeader('Set-Cookie', adVideoService.signupCookie(String(ad._id)));
    }
    res.redirect(302, safeTarget(ad?.business?.url) || '/');
  })
);

module.exports = router;
