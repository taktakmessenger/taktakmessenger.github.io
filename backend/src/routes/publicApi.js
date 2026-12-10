const express = require('express');
const apiKeyService = require('../services/apiKeyService');
const adVideoService = require('../services/adVideoService');
const { asyncHandler, HttpError } = require('../utils/http');

// API pública para webs de terceros. La autenticación es la clave del cliente
// (`x-api-key`), no una sesión: aquí no hay usuario navegando.
const router = express.Router();

// El navegador del cliente llama desde su dominio, así que el preflight tiene
// que contestarse antes de exigir clave: en un OPTIONS no viaja la cabecera.
router.options(
  '*',
  (req, res) => {
    const origin = req.get('origin');
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'content-type,x-api-key,authorization');
    res.sendStatus(204);
  }
);

router.use(
  asyncHandler(async (req, res, next) => {
    req.apiKey = await apiKeyService.authenticate(req);
    const origin = req.get('origin');
    if (origin) {
      apiKeyService.assertOrigin(req.apiKey, origin, req.get('host'));
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    next();
  })
);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    res.json({
      name: req.apiKey.name,
      prefix: `${req.apiKey.prefix}…`,
      scopes: req.apiKey.scopes,
      usageToday: req.apiKey.usageDay === new Date().toISOString().slice(0, 10)
        ? req.apiKey.usageCount
        : 0,
      dailyQuota: req.apiKey.dailyQuota,
    });
  })
);

router.get(
  '/ads',
  asyncHandler(async (req, res) => {
    const ads = await adVideoService.listAds(req.apiKey.owner);
    res.json({ ads: ads.map(adVideoService.publicView) });
  })
);

router.post(
  '/ads',
  asyncHandler(async (req, res) => {
    const { business, style, imageUrl, source } = req.body || {};
    if (!business || typeof business !== 'object') {
      throw new HttpError(400, 'Falta el bloque `business` con el nombre del negocio');
    }
    // Primero se comprueba que hay ffmpeg: si no, el cliente no debe gastar
    // cuota por un vídeo que no se va a crear.
    await adVideoService.assertRenderAvailable();
    await apiKeyService.consumeQuota(req.apiKey);
    const ad = await adVideoService.createAd({
      ownerId: req.apiKey.owner,
      apiKey: req.apiKey,
      business,
      style,
      imageUrl,
      source: source === 'embed' ? 'embed' : 'api',
      origin: req.get('origin') || '',
    });
    res.status(202).json({ ad: adVideoService.publicView(ad) });
  })
);

router.get(
  '/ads/:id',
  asyncHandler(async (req, res) => {
    const ad = await adVideoService.getAd(req.apiKey.owner, req.params.id);
    res.json({ ad: adVideoService.publicView(ad) });
  })
);

module.exports = router;
