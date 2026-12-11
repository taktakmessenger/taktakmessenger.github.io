// Reglas de la subida de vídeo. Viven fuera del componente para poder probarlas
// con node, sin navegador ni red.

import { NO_RESPONSE_MESSAGE } from '../api/response.js';

// Tope del servidor (MAX_VIDEO_BYTES). Se pide a la API al abrir el formulario;
// este valor solo cubre el rato en que esa petición aún no ha llegado.
export const DEFAULT_MAX_VIDEO_BYTES = 200 * 1024 * 1024;

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

// Texto del error si el archivo no cabe, o null si se puede subir. Comprobarlo
// antes evita gastar datos mandando un vídeo que el servidor va a rechazar a
// mitad: en el móvil eso se ve como "se cayó la conexión", no como "no cabe".
export function checkUploadSize(file, maxBytes = DEFAULT_MAX_VIDEO_BYTES) {
  const size = Number(file?.size) || 0;
  if (size <= maxBytes) return null;

  const name = file?.name ? `«${file.name}»` : 'El vídeo';
  return `${name} pesa ${formatBytes(size)} y el máximo son ${formatBytes(maxBytes)}. Recórtalo o expórtalo en 1080p e inténtalo otra vez.`;
}

// Mensaje cuando la subida se corta sin respuesta. Saber cuánto había subido
// distingue "se cayó la red" de "el servidor cortó la petición", que es lo que
// pasa con un archivo enorme o con una subida muy lenta.
export function uploadFailureMessage({
  loaded = 0,
  total = 0,
  maxBytes = DEFAULT_MAX_VIDEO_BYTES,
} = {}) {
  const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;

  if (pct >= 95) {
    return 'El vídeo llegó al servidor pero la respuesta se cortó. Mira si se publicó antes de volver a intentarlo.';
  }
  if (pct > 0) {
    return `La subida se cortó al ${pct} %. Pasa con vídeos muy grandes o con mala cobertura: prueba otra red o un vídeo más corto (el máximo son ${formatBytes(maxBytes)}).`;
  }
  return NO_RESPONSE_MESSAGE;
}
