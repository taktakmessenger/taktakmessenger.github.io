const express = require('express');
const apiKeyService = require('../services/apiKeyService');
const adVideoService = require('../services/adVideoService');
const { asyncHandler } = require('../utils/http');
const { auth } = require('../middleware/auth');

// Gestión de claves desde la app (con sesión). Crear devuelve la clave entera
// una sola vez; el resto de operaciones solo ven el prefijo.
const router = express.Router();

router.use(auth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ keys: await apiKeyService.listKeys(req.user.userId) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, allowedOrigins, dailyQuota } = req.body || {};
    const created = await apiKeyService.createKey(req.user.userId, { name, allowedOrigins, dailyQuota });
    res.status(201).json(created);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({ key: await apiKeyService.revokeKey(req.user.userId, req.params.id) });
  })
);

// Últimos anuncios generados con las claves del usuario, para que vea qué se
// está creando desde su web.
router.get(
  '/ads',
  asyncHandler(async (req, res) => {
    const ads = await adVideoService.listAds(req.user.userId);
    res.json({ ads: ads.map(adVideoService.publicView) });
  })
);

module.exports = router;
