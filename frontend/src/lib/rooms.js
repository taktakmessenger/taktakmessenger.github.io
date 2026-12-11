// Qué pantallas son "sala".
//
// Una sala ocupa la pantalla y trae su propia flecha de regreso, así que la
// barra inferior se aparta para no tapar contenido y vuelve al salir. El panel
// principal no lo es: ahí la barra es la forma de moverse. La pantalla de
// acceso tampoco, porque ni siquiera pinta la barra.
//
// Los feeds cuentan como panel principal aunque se llegue a ellos desde otra
// pantalla (Facetak desde el perfil): son la misma superficie que Inicio y, sin
// barra, no habría forma de salir de ellos.

const PANEL = new Set(['feed', 'acceso']);

export function isRoomView(view) {
  return !PANEL.has(view);
}
