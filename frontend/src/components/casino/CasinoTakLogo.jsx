import { useId } from 'react';

// Emblema de CASINOTAK: una ruleta. Es el icono de la sala en la barra inferior
// y la cabecera, así que tiene que leerse a 24 px y a 40 px.
//
// `spinning` da una vuelta larga a la rueda. Lo dispara el botón que se toca
// para entrar (la pestaña Juegos y el emblema de la cabecera), no el logo solo:
// el gesto vive en lo que se pulsa.

const SECTORS = 16;

const COLORS = ['#b04bfb', '#26242c', '#00f5d4', '#26242c'];

function polar(radius, angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [50 + radius * Math.cos(a), 50 + radius * Math.sin(a)];
}

function sectorPath(rOuter, rInner, from, to) {
  const [x1, y1] = polar(rOuter, from);
  const [x2, y2] = polar(rOuter, to);
  const [x3, y3] = polar(rInner, to);
  const [x4, y4] = polar(rInner, from);
  return `M${x1} ${y1} A${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L${x3} ${y3} A${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
}

const STEP = 360 / SECTORS;

const WHEEL = Array.from({ length: SECTORS }, (_, i) => ({
  id: i,
  d: sectorPath(42, 15, i * STEP, (i + 1) * STEP),
  fill: COLORS[i % COLORS.length],
}));

const TICKS = Array.from({ length: SECTORS }, (_, i) => {
  const [x1, y1] = polar(44.5, i * STEP);
  const [x2, y2] = polar(47, i * STEP);
  return { id: i, x1, y1, x2, y2 };
});

export default function CasinoTakLogo({ size = 72, className = '', spinning = false }) {
  // Dos copias del emblema (barra y cabecera) comparten documento: sin ids
  // únicos, el degradado de una pisa el de la otra.
  const hub = `casino-hub-${useId().replace(/:/g, '')}`;

  return (
    <svg
      className={`casino-logo-svg${spinning ? ' spinning' : ''}${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="CASINOTAK: una ruleta"
    >
      <defs>
        <radialGradient id={hub} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#e2b6ff" />
          <stop offset="0.55" stopColor="#b04bfb" />
          <stop offset="1" stopColor="#6d1fb0" />
        </radialGradient>
      </defs>

      {/* Aro exterior y pista de la bola. */}
      <circle cx="50" cy="50" r="48" fill="#0d0b12" />
      <circle cx="50" cy="50" r="45.5" fill="none" stroke="#ffd94a" strokeWidth="2.6" />
      <circle cx="50" cy="50" r="43.2" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />

      <g className="casino-logo-wheel">
        {WHEEL.map((sector) => (
          <path key={sector.id} d={sector.d} fill={sector.fill} stroke="#0b0910" strokeWidth="0.7" />
        ))}
        {TICKS.map((tick) => (
          <line
            key={tick.id}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />
        ))}
        <circle cx="50" cy="50" r="14.5" fill={`url(#${hub})`} stroke="#ffd94a" strokeWidth="1.6" />
        {/* Rombo del centro: el destello de la casa. */}
        <path d="M50 41.5 L54.5 50 L50 58.5 L45.5 50 Z" fill="#00f5d4" opacity="0.9" />
      </g>

      {/* Aguja fija: no gira con la rueda. */}
      <path d="M50 0.6 L56.4 11.4 L43.6 11.4 Z" fill="#00f5d4" stroke="#0b0910" strokeWidth="1" />

      {/* La bola, quieta arriba a la derecha. */}
      <circle cx="63" cy="17" r="3.1" fill="#ffffff" stroke="#0b0910" strokeWidth="0.8" />
    </svg>
  );
}
