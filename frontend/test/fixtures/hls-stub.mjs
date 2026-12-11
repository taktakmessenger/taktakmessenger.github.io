// Sustituto de hls.js para las pruebas: no reproduce nada, solo apunta qué le
// piden. Va en un fichero aparte porque el cargador lo resuelve por ruta.
export const calls = [];

export default class Hls {
  static Events = { ERROR: 'hlsError' };

  static isSupported() {
    return true;
  }

  constructor(config) {
    this.config = config;
    calls.push({ call: 'new', config });
  }

  on() {}

  loadSource(src) {
    calls.push({ call: 'loadSource', src });
  }

  attachMedia() {
    calls.push({ call: 'attachMedia' });
  }

  startLoad() {
    calls.push({ call: 'startLoad' });
  }

  stopLoad() {
    calls.push({ call: 'stopLoad' });
  }

  destroy() {
    calls.push({ call: 'destroy' });
  }
}
