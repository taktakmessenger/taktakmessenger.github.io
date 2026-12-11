const path = require('path');
const express = require('express');
const apiKeyService = require('../services/apiKeyService');
const { asyncHandler } = require('../utils/http');

// Widget embebible en la web del cliente.
//
// Todo lo de esta ruta se sirve con cabeceras propias porque la CSP de la app
// prohíbe ser enmarcada (`frame-ancestors 'self'`). El widget sí tiene que
// poder ir dentro de otro dominio, así que aquí `frame-ancestors` se calcula
// con los dominios autorizados de la clave: la app sigue cerrada y solo el
// widget se abre, y solo a quien el dueño de la clave haya permitido.
const router = express.Router();

const ASSETS = path.join(__dirname, '..', 'embed');

const CSP_BASE = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function sendAsset(res, file, type) {
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'public, max-age=300');
  // helmet pone `same-origin` en todo el sitio, y eso hace que el navegador
  // rechace el script en la web del cliente (ERR_BLOCKED_BY_RESPONSE). Los
  // ficheros del widget son públicos por diseño: se sirven abiertos.
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.sendFile(path.join(ASSETS, file));
}

router.get('/widget.js', (_req, res) => sendAsset(res, 'widget.js', 'application/javascript; charset=utf-8'));
router.get('/app.js', (_req, res) => sendAsset(res, 'app.js', 'application/javascript; charset=utf-8'));
router.get('/app.css', (_req, res) => sendAsset(res, 'app.css', 'text/css; charset=utf-8'));

router.get(
  '/frame',
  asyncHandler(async (req, res) => {
    const key = await apiKeyService.lookup(String(req.query.key || ''));
    if (!key) {
      res.status(403).type('html').send(
        '<!doctype html><meta charset="utf-8"><p style="font-family:system-ui;padding:24px">' +
          'Este widget tiene una clave de API que no es válida o está revocada.</p>'
      );
      return;
    }

    res.removeHeader('X-Frame-Options');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      `${CSP_BASE}; frame-ancestors ${apiKeyService.frameAncestorsFor(key)}`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(ASSETS, 'frame.html'));
  })
);

module.exports = router;
