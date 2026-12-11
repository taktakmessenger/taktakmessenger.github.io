// Figuras de los tableros: personajes en SVG, no glifos ni emoji.
//
// Se dibujan una sola vez y se escalan con el contenedor, así que pesan poco y
// se ven igual en cualquier navegador. La "profundidad" no viene del dibujo:
// sale de inclinarlas con perspectiva en CSS (ver `.fig-3d` en casino.css).

// --- Ajedrez: dos ejércitos de la época de Bolívar -------------------------
//
// Blancas = Ejército patriota (azul y oro). Negras = Imperio español (rojo y
// plata). Cada tipo de pieza es un personaje distinto para que el tablero se
// lea de un vistazo: el rey lleva penacho, la dama bandera, el alfil capucha,
// el caballo va montado, la torre es un fuerte y el peón un soldado.

export const ARMIES = {
  w: { label: 'Ejército patriota', coat: '#2f5fa8', mount: '#1c3f78', trim: '#f2c14e', trouser: '#e9e6f2', skin: '#c98b5e', hat: '#2a2118', accent: '#00f5d4' },
  b: { label: 'Imperio español', coat: '#a3231f', mount: '#701512', trim: '#d8dbe4', trouser: '#f2f0f7', skin: '#e2b992', hat: '#1b1b22', accent: '#ffb703' },
};

function Shadow({ cx = 32, cy = 79, rx = 15 }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry="4.5" fill="rgba(0,0,0,.38)" />;
}

function Legs({ p }) {
  return (
    <>
      <rect x="24" y="58" width="6.5" height="19" rx="3" fill={p.trouser} />
      <rect x="33.5" y="58" width="6.5" height="19" rx="3" fill={p.trouser} />
      <rect x="22.5" y="73" width="9" height="6.5" rx="2.5" fill={p.hat} />
      <rect x="32.5" y="73" width="9" height="6.5" rx="2.5" fill={p.hat} />
    </>
  );
}

function Coat({ p, long = false }) {
  return (
    <>
      <path
        d={long
          ? 'M20 28h24a5 5 0 0 1 5 5v31a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5V33a5 5 0 0 1 5-5z'
          : 'M21 30h22a5 5 0 0 1 5 5v20a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5V35a5 5 0 0 1 5-5z'}
        fill={p.coat}
      />
      <path d="M26 30l6 11 6-11" fill="none" stroke={p.trim} strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="32" cy="47" r="1.5" fill={p.trim} />
      <circle cx="32" cy="52" r="1.5" fill={p.trim} />
    </>
  );
}

function Head({ p }) {
  return (
    <>
      <circle cx="32" cy="21" r="8.5" fill={p.skin} />
      <path d="M24 18a8 8 0 0 1 16 0z" fill={p.hat} />
    </>
  );
}

function PlumedHat({ p, plume }) {
  return (
    <>
      <path d="M18 17h28l-4-5H22z" fill={p.hat} />
      <path d="M22 12h20l-2-4H24z" fill={p.hat} />
      <path d="M32 8c4-4 9-4 11-1-4 0-7 1-9 3z" fill={plume} />
      <path d="M20 17h24" stroke={p.trim} strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function WideHat({ p }) {
  return (
    <>
      <path d="M14 17h36l-5-4H19z" fill={p.hat} />
      <path d="M20 13h24l-3-5H23z" fill={p.hat} />
      <path d="M20 13h24" stroke={p.trim} strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

function Musket({ p }) {
  return (
    <>
      <rect x="41" y="26" width="2.6" height="34" rx="1.3" fill={p.hat} transform="rotate(9 42 43)" />
      <rect x="38" y="24" width="9" height="4" rx="2" fill={p.trim} transform="rotate(9 42 26)" />
    </>
  );
}

function Sword({ p }) {
  return (
    <>
      <rect x="47" y="20" width="2.4" height="26" rx="1.2" fill={p.trim} transform="rotate(14 48 33)" />
      <rect x="44" y="44" width="10" height="3" rx="1.5" fill={p.hat} transform="rotate(14 49 45)" />
    </>
  );
}

function Flag({ p }) {
  return (
    <>
      <rect x="46" y="10" width="2.4" height="46" rx="1.2" fill={p.hat} />
      <path d="M48 12h13l-4 6 4 6H48z" fill={p.accent} opacity=".9" />
    </>
  );
}

function Horse({ p }) {
  return (
    <>
      <Shadow cx="30" cy="79" rx="21" />
      {/* Caballo oscuro, cuello claro y jinete con casaca de color de la
          insignia: a 40 px lo que se lee es el contraste, no el detalle. */}
      <path d="M8 72c0-9 5-14 12-15h14c8 1 12 6 12 15z" fill={p.mount} />
      <path d="M14 72v-6M22 72v-6M44 72v-6M52 72v-6" stroke={p.mount} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M20 58l-5-14 5-9 9 3 5 12z" fill={p.coat} />
      <path d="M15 35l-7-3 2-6 7 2z" fill={p.coat} />
      <path d="M26 33l2-7 5 4z" fill={p.mount} />
      <path d="M50 56c6 1 7 6 4 10" stroke={p.mount} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <path d="M28 40h12l3 13H26z" fill={p.trim} />
      <circle cx="35" cy="28" r="6.2" fill={p.skin} />
      <path d="M29 25a6 6 0 0 1 12 0z" fill={p.hat} />
      <path d="M35 19v-4" stroke={p.accent} strokeWidth="2.2" strokeLinecap="round" />
    </>
  );
}

function Tower({ p }) {
  return (
    <>
      <Shadow cx="32" cy="79" rx="17" />
      <path d="M18 78V34h28v44z" fill={p.coat} />
      <path d="M18 34V22h6v6h6v-6h6v6h6v-6h6v12z" fill={p.coat} />
      <path d="M18 34h28" stroke={p.trim} strokeWidth="2.5" />
      <rect x="28" y="50" width="8" height="12" rx="4" fill={p.hat} opacity=".8" />
      <rect x="30" y="16" width="2" height="10" fill={p.hat} />
      <path d="M32 16h10l-3 4 3 4H32z" fill={p.accent} />
    </>
  );
}

export function ChessFigure({ kind, side }) {
  const p = ARMIES[side] || ARMIES.w;
  const dark = side === 'b';
  return (
    <svg viewBox="0 0 64 84" className="fig-svg" aria-hidden="true" focusable="false">
      {kind === 'r' && <Tower p={p} />}
      {kind === 'n' && <Horse p={p} />}
      {kind === 'k' && (
        <>
          <Shadow />
          <Legs p={p} />
          <path d="M14 36c6-8 30-8 36 0l4 20H10z" fill={p.coat} opacity=".35" />
          <Coat p={p} />
          <Head p={p} />
          <PlumedHat p={p} plume={p.accent} />
          <Sword p={p} />
        </>
      )}
      {kind === 'q' && (
        <>
          <Shadow />
          <path d="M20 46h24l8 32H12z" fill={p.coat} />
          <path d="M20 46h24l2 8H18z" fill={p.trim} opacity=".7" />
          <Head p={p} />
          <path d="M22 20c-2-6 2-10 10-10s12 4 10 10z" fill={p.hat} />
          <Flag p={p} />
        </>
      )}
      {kind === 'b' && (
        <>
          <Shadow />
          <Legs p={p} />
          <Coat p={p} long />
          <Head p={p} />
          <path d="M24 18c0-9 16-9 16 0 0 5-3 8-8 8s-8-3-8-8z" fill={p.hat} />
          <path d="M32 6v4" stroke={p.trim} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M26 40l12 8" stroke={p.trim} strokeWidth="3" strokeLinecap="round" />
          <Sword p={p} />
        </>
      )}
      {kind === 'p' && (
        <>
          <Shadow />
          <Legs p={p} />
          <Coat p={p} />
          <Head p={p} />
          {dark ? <PlumedHat p={p} plume={p.trim} /> : <WideHat p={p} />}
          <Musket p={p} />
        </>
      )}
    </svg>
  );
}

// --- Parchís: cuatro granjeros por equipo ----------------------------------
//
// Tus cuatro granjeros van cada uno con el color clásico del parchís (rojo,
// amarillo, azul y verde), como los cuatro del grupo; el Rival Tak lleva a los
// suyos de ámbar. El equipo lo dice el peto, la ficha la dice el color, y el
// pelo y la herramienta (horca, cubo, azada, rastrillo) los distinguen de un
// vistazo. El guiño musical va en una nota en el peto: son personajes de granja,
// no el parecido de nadie real.

export const FARM_TEAMS = {
  you: {
    colors: ['#e23b3b', '#f0b429', '#2f6fd0', '#2f9e5f'],
    shirt: '#f7f4ff',
    hat: '#e8d6a6',
    boot: '#3b2a1e',
    note: '#1b1b22',
  },
  rival: {
    colors: ['#e08b1f', '#d9821a', '#e59a2e', '#cf7a14'],
    shirt: '#fff3dc',
    hat: '#d9c48d',
    boot: '#3b2a1e',
    note: '#7a3b00',
  },
};

const FARMERS = [
  { hair: '#3b2a1e', skin: '#c98b5e', tool: 'fork' },
  { hair: '#8a4b1e', skin: '#e0b48c', tool: 'bucket' },
  { hair: '#1f1a17', skin: '#8d5a3b', tool: 'hoe' },
  { hair: '#b5651d', skin: '#f0c9a4', tool: 'rake' },
];

function Tool({ kind, color }) {
  if (kind === 'bucket') {
    return (
      <>
        <path d="M38 46h9l-1.5 10h-6z" fill="#9fb3c8" />
        <path d="M38.5 46a4.5 4.5 0 0 1 8 0" fill="none" stroke="#9fb3c8" strokeWidth="1.4" />
      </>
    );
  }
  if (kind === 'hoe') {
    return (
      <>
        <rect x="41" y="26" width="2" height="30" rx="1" fill="#a9784b" />
        <path d="M41 26h7v3h-7z" fill="#9fb3c8" />
      </>
    );
  }
  if (kind === 'rake') {
    return (
      <>
        <rect x="41" y="26" width="2" height="30" rx="1" fill="#a9784b" />
        <path d="M38 54h8v3h-8z" fill="#9fb3c8" />
        <path d="M38 57v4M42 57v4M46 57v4" stroke="#9fb3c8" strokeWidth="1.2" />
      </>
    );
  }
  return (
    <>
      <rect x="41" y="24" width="2" height="32" rx="1" fill="#a9784b" />
      <path d="M39 24h6v2h-6zM39 21h2v3h-2zM43 21h2v3h-2z" fill="#9fb3c8" />
      <circle cx="41" cy="22" r="1" fill={color} />
    </>
  );
}

export function ParchisPawn({ team = 'you', index = 0 }) {
  const t = FARM_TEAMS[team] || FARM_TEAMS.you;
  const f = FARMERS[index % FARMERS.length];
  const overalls = t.colors[index % t.colors.length];
  return (
    <svg viewBox="0 0 52 62" className="fig-svg" aria-hidden="true" focusable="false">
      <ellipse cx="24" cy="58" rx="13" ry="3.6" fill="rgba(0,0,0,.35)" />
      {/* piernas y botas */}
      <rect x="17" y="42" width="5.5" height="14" rx="2.5" fill={overalls} />
      <rect x="25.5" y="42" width="5.5" height="14" rx="2.5" fill={overalls} />
      <rect x="15.5" y="53" width="8" height="5" rx="2" fill={t.boot} />
      <rect x="24.5" y="53" width="8" height="5" rx="2" fill={t.boot} />
      {/* peto */}
      <path d="M15 24h18a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4V28a4 4 0 0 1 4-4z" fill={overalls} />
      <path d="M18 24v-4h4v4M26 24v-4h4v4" fill="none" stroke={overalls} strokeWidth="2.4" />
      <path d="M13 33h22" stroke={t.shirt} strokeWidth="2" opacity=".55" />
      {/* nota musical en el peto */}
      <path d="M22 36v5" stroke={t.note} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="20.5" cy="41.5" r="1.8" fill={t.note} />
      <path d="M22 36l3-1v2l-3 1z" fill={t.note} />
      {/* brazos */}
      <rect x="9.5" y="27" width="5" height="14" rx="2.5" fill={t.shirt} />
      <rect x="33.5" y="27" width="5" height="14" rx="2.5" fill={t.shirt} />
      {/* cabeza */}
      <circle cx="24" cy="15" r="8" fill={f.skin} />
      <path d="M16 13a8 8 0 0 1 16 0z" fill={f.hair} />
      {/* sombrero de paja */}
      <ellipse cx="24" cy="9.5" rx="14" ry="3.4" fill={t.hat} />
      <path d="M17 9.5c0-6 14-6 14 0z" fill={t.hat} />
      <path d="M17 7.5h14" stroke={overalls} strokeWidth="1.6" opacity=".75" />
      <Tool kind={f.tool} color={t.note} />
    </svg>
  );
}
