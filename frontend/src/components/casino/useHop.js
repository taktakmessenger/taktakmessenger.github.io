import { useCallback, useRef, useState } from 'react';

// Salto de una ficha desde su casilla de origen a la de destino.
//
// Se mide con los rectángulos reales de las casillas (`data-cell`) en vez de
// calcularlo con el ancho del tablero: así vale para la rejilla de 8x8 del
// ajedrez, la de 5 columnas del parchís o la de 4 del monopoly, y para
// cualquier ancho de pantalla, sin números mágicos que se desajusten.
//
// Cada ficha tiene su propio salto (`id`), porque en el monopoly se mueven tu
// ficha y la del bot en la misma tirada.
export function useHop() {
  const rootRef = useRef(null);
  const [hops, setHops] = useState({});

  // `quick` acorta el salto: se usa cuando la ficha recorre varias casillas y
  // cada paso tiene que encadenarse con el siguiente sin que la partida se
  // eternice.
  const hopFromTo = useCallback((id, from, to, options = {}) => {
    const root = rootRef.current;
    if (!root || from == null || to == null || from === to) return;
    const a = root.querySelector(`[data-cell="${from}"]`);
    const b = root.querySelector(`[data-cell="${to}"]`);
    if (!a || !b) return;
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    setHops((prev) => ({
      ...prev,
      [id]: {
        index: to,
        dx: Math.round(ra.left - rb.left),
        dy: Math.round(ra.top - rb.top),
        quick: Boolean(options.quick),
        n: Date.now(),
      },
    }));
  }, []);

  const clear = useCallback((id) => {
    setHops((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const forPiece = useCallback((id, index) => {
    const hop = hops[id];
    return hop && hop.index === index ? hop : null;
  }, [hops]);

  return { rootRef, hopFromTo, clear, forPiece };
}
