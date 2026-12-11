// Redirige `import('hls.js')` al sustituto. Así se prueba la política de
// descarga (arrancar, parar, destruir) sin navegador ni segmentos de verdad.
export async function resolve(specifier, context, next) {
  if (specifier === 'hls.js') {
    return { url: new URL('./hls-stub.mjs', import.meta.url).href, shortCircuit: true };
  }
  return next(specifier, context);
}
