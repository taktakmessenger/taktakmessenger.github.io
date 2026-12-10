const express = require('express');
const { param } = require('express-validator');
const adVideoService = require('../services/adVideoService');
const validate = require('../middleware/validate');
const { asyncHandler } = require('../utils/http');

// Banner publicitario de la app. Sin sesión a propósito: lo ve cualquiera que
// abra TAK TAK, y el anuncio ya está moderado cuando se publica.
const router = express.Router();

router.get(
  '/banner',
  asyncHandler(async (_req, res) => {
    res.json({ ad: await adVideoService.pickBanner() });
  })
);

router.post(
  '/:id/click',
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    res.json(await adVideoService.registerClick(req.params.id));
  })
);

module.exports = router;
