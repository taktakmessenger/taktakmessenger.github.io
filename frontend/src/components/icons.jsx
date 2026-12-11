// Iconos de la interfaz.
//
// Van como SVG y no como emoji: el emoji lo dibuja cada sistema a su manera, así
// que el mismo corazón salía distinto en Android, iOS y escritorio, y en los
// equipos sin fuente de emoji aparecía un cuadro vacío. Un SVG hereda el color
// del botón y mide siempre lo mismo.

const BASE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

function Svg({ size = 24, children, ...rest }) {
  return (
    <svg {...BASE} width={size} height={size} {...rest}>
      {children}
    </svg>
  );
}

export function IconHome(props) {
  return (
    <Svg {...props}>
      <path d="M3 10.6 12 3.2l9 7.4" />
      <path d="M5.6 9.4V20.8h12.8V9.4" />
      <path d="M9.8 20.8v-5.9h4.4v5.9" />
    </Svg>
  );
}

export function IconGrid(props) {
  return (
    <Svg {...props}>
      <rect x="3.2" y="3.2" width="7.2" height="7.2" rx="1.6" />
      <rect x="13.6" y="3.2" width="7.2" height="7.2" rx="1.6" />
      <rect x="3.2" y="13.6" width="7.2" height="7.2" rx="1.6" />
      <rect x="13.6" y="13.6" width="7.2" height="7.2" rx="1.6" />
    </Svg>
  );
}

export function IconUsers(props) {
  return (
    <Svg {...props}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.6 20.2c0-3.7 2.9-5.6 6.4-5.6s6.4 1.9 6.4 5.6" />
      <path d="M16.4 5.2a3 3 0 0 1 0 5.7" />
      <path d="M18.2 14.9c2 .5 3.3 2 3.3 4.3" />
    </Svg>
  );
}

export function IconPlus(props) {
  return (
    <Svg {...props}>
      <path d="M12 5.2v13.6M5.2 12h13.6" />
    </Svg>
  );
}

export function IconMessage(props) {
  return (
    <Svg {...props}>
      <path d="M20.8 11.6a8.2 8.2 0 0 1-8.8 8.1 9.4 9.4 0 0 1-3.1-.5L4.2 20.6l1.4-4.2a7.9 7.9 0 0 1-1.4-4.8C4.2 7 7.7 3.4 12.5 3.4s8.3 3.6 8.3 8.2Z" />
    </Svg>
  );
}

export function IconUser(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8.2" r="3.6" />
      <path d="M4.6 20.6c0-3.9 3.4-6 7.4-6s7.4 2.1 7.4 6" />
    </Svg>
  );
}

export function IconHeart({ filled = false, ...props }) {
  return (
    <Svg {...props} fill={filled ? 'currentColor' : 'none'}>
      <path d="M12 20.4S4.4 15.7 4.4 10.9A4.5 4.5 0 0 1 12 7.8a4.5 4.5 0 0 1 7.6 3.1c0 4.8-7.6 9.5-7.6 9.5Z" />
    </Svg>
  );
}

export function IconComment(props) {
  return (
    <Svg {...props}>
      <path d="M20.6 11.8a7.8 7.8 0 0 1-8.4 7.8 8.9 8.9 0 0 1-3-.5L4 20.7l1.3-4.1a7.6 7.6 0 0 1-1.3-4.4c0-4.4 3.7-7.9 8.3-7.9s8.3 3.5 8.3 7.5Z" />
    </Svg>
  );
}

export function IconGift(props) {
  return (
    <Svg {...props}>
      <rect x="3.4" y="7.8" width="17.2" height="4.2" rx="1.2" />
      <path d="M5.2 12v8.6h13.6V12" />
      <path d="M12 7.8v12.8" />
      <path d="M12 7.8C10 7.8 7.9 7.2 7.9 5.4a2.3 2.3 0 0 1 4.1-1.3 2.3 2.3 0 0 1 4.1 1.3c0 1.8-2.1 2.4-4.1 2.4Z" />
    </Svg>
  );
}

export function IconEye(props) {
  return (
    <Svg {...props}>
      <path d="M2.4 12S6 5.9 12 5.9 21.6 12 21.6 12 18 18.1 12 18.1 2.4 12 2.4 12Z" />
      <circle cx="12" cy="12" r="2.9" />
    </Svg>
  );
}

export function IconShare(props) {
  return (
    <Svg {...props}>
      <path d="M13.6 5.4 20.2 12l-6.6 6.6" />
      <path d="M20.2 12H8.6A4.6 4.6 0 0 0 4 16.6v2.2" />
    </Svg>
  );
}

export function IconVolume({ on = true, ...props }) {
  return (
    <Svg {...props}>
      <path d="M4 9.4h3.2L12 5.2v13.6l-4.8-4.2H4Z" />
      {on ? (
        <>
          <path d="M15.6 9.2a4 4 0 0 1 0 5.6" />
          <path d="M18.4 6.6a8 8 0 0 1 0 10.8" />
        </>
      ) : (
        <>
          <path d="m15.4 9.6 4.8 4.8" />
          <path d="m20.2 9.6-4.8 4.8" />
        </>
      )}
    </Svg>
  );
}

export function IconPlay(props) {
  return (
    <Svg {...props} fill="currentColor" stroke="none">
      <path d="M7.4 4.6v14.8L20.4 12Z" />
    </Svg>
  );
}

export function IconPause(props) {
  return (
    <Svg {...props} fill="currentColor" stroke="none">
      <rect x="6.6" y="4.8" width="3.9" height="14.4" rx="1.1" />
      <rect x="13.5" y="4.8" width="3.9" height="14.4" rx="1.1" />
    </Svg>
  );
}

export function IconWallet(props) {
  return (
    <Svg {...props}>
      <path d="M4.2 8.4a2.4 2.4 0 0 1 2.4-2.4h9.8a2 2 0 0 1 2 2v1.2" />
      <rect x="3.4" y="8.4" width="17.2" height="11.2" rx="2.6" />
      <path d="M14.6 13h3.4a1.2 1.2 0 0 1 1.2 1.2v0.6a1.2 1.2 0 0 1-1.2 1.2h-3.4a1.5 1.5 0 0 1 0-3Z" />
    </Svg>
  );
}

export function IconBag(props) {
  return (
    <Svg {...props}>
      <path d="M4.6 8.2h14.8l-1 12H5.6z" />
      <path d="M8.6 8.2V6.4a3.4 3.4 0 0 1 6.8 0v1.8" />
    </Svg>
  );
}

export function IconEyeOff(props) {
  return (
    <Svg {...props}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.7a2 2 0 0 0 2.8 2.8" />
      <path d="M6.3 6.6C4.3 8 2.9 9.8 2.2 12c1.5 3.6 5.2 6.1 9.8 6.1 1.6 0 3.1-.3 4.4-.9" />
      <path d="M17.6 17.2c1.9-1.3 3.2-3 3.8-5.2-1.5-3.6-5.2-6.1-9.8-6.1-.9 0-1.7.1-2.5.3" />
    </Svg>
  );
}

export function IconGear(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 13.6a7.8 7.8 0 0 0 0-3.2l2-1.5-2-3.4-2.3 1a7.7 7.7 0 0 0-2.8-1.6L13.9 2h-3.8l-.4 2.9a7.7 7.7 0 0 0-2.8 1.6l-2.3-1-2 3.4 2 1.5a7.8 7.8 0 0 0 0 3.2l-2 1.5 2 3.4 2.3-1a7.7 7.7 0 0 0 2.8 1.6l.4 2.9h3.8l.4-2.9a7.7 7.7 0 0 0 2.8-1.6l2.3 1 2-3.4z" />
    </Svg>
  );
}

export function IconCheck(props) {
  return (
    <Svg {...props}>
      <path d="M4.5 12.8 9.4 17.7 19.5 6.6" />
    </Svg>
  );
}

export function IconMic({ muted = false, ...props }) {
  return (
    <Svg {...props}>
      <rect x="9" y="2.6" width="6" height="11" rx="3" />
      <path d="M5.5 11.2a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.7V21" />
      {muted && <path d="M3.4 3.4 20.6 20.6" />}
    </Svg>
  );
}

export function IconCamera({ off = false, ...props }) {
  return (
    <Svg {...props}>
      <rect x="2.6" y="6.4" width="12.4" height="11.2" rx="2.6" />
      <path d="M15 11.2l6.4-3.4v8.4L15 12.8" />
      {off && <path d="M3.4 3.4 20.6 20.6" />}
    </Svg>
  );
}

export function IconHangup(props) {
  return (
    <Svg {...props}>
      <path d="M2.8 10.4c2.6-2.4 5.6-3.6 9.2-3.6s6.6 1.2 9.2 3.6v3.1c0 .8-.7 1.4-1.5 1.2l-3.4-.8c-.6-.1-1-.6-1-1.2v-1.5a11.6 11.6 0 0 0-6.6 0v1.5c0 .6-.4 1.1-1 1.2l-3.4.8c-.8.2-1.5-.4-1.5-1.2Z" />
    </Svg>
  );
}

export function IconCoin(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M14.6 9.2a3 3 0 0 0-5 2.1c0 3 5 1.6 5 4.6a3 3 0 0 1-5 2.1" />
      <path d="M12 6.6v10.8" />
    </Svg>
  );
}

export function IconPanel(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="11" rx="2" />
      <rect x="3" y="17.4" width="7.6" height="3.2" rx="1.2" />
      <rect x="13.4" y="17.4" width="7.6" height="3.2" rx="1.2" />
    </Svg>
  );
}

export function IconChevronDown(props) {
  return (
    <Svg {...props}>
      <path d="M6 9.6 12 15.4 18 9.6" />
    </Svg>
  );
}

export function IconBell(props) {
  return (
    <Svg {...props}>
      <path d="M12 3.2a5.6 5.6 0 0 0-5.6 5.6c0 4.2-1.4 5.6-1.4 5.6h14s-1.4-1.4-1.4-5.6A5.6 5.6 0 0 0 12 3.2Z" />
      <path d="M10 18.2a2.2 2.2 0 0 0 4 0" />
    </Svg>
  );
}

export function IconSearch(props) {
  return (
    <Svg {...props}>
      <circle cx="10.8" cy="10.8" r="6.4" />
      <path d="M15.6 15.6 20.4 20.4" />
    </Svg>
  );
}

export function IconBroadcast(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="2.4" />
      <path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 15.8a5.4 5.4 0 0 0 0-7.6" />
      <path d="M5.6 5.6a9.1 9.1 0 0 0 0 12.8M18.4 18.4a9.1 9.1 0 0 0 0-12.8" />
    </Svg>
  );
}

export function IconWall(props) {
  return (
    <Svg {...props}>
      <rect x="3.2" y="4.2" width="17.6" height="15.6" rx="2.4" />
      <path d="M3.2 9.4h17.6M8.6 9.4v10.4" />
    </Svg>
  );
}

export function IconLock(props) {
  return (
    <Svg {...props}>
      <rect x="4.6" y="10.4" width="14.8" height="9.6" rx="2.4" />
      <path d="M8.4 10.4V7.6a3.6 3.6 0 0 1 7.2 0v2.8" />
    </Svg>
  );
}

export function IconPhone(props) {
  return (
    <Svg {...props}>
      <path d="M6.2 3.6h2.9l1.5 3.9-2 1.4a11.4 11.4 0 0 0 5.4 5.4l1.4-2 3.9 1.5v2.9a2.4 2.4 0 0 1-2.6 2.4A16.6 16.6 0 0 1 3.8 6.2 2.4 2.4 0 0 1 6.2 3.6Z" />
    </Svg>
  );
}

export function IconClip(props) {
  return (
    <Svg {...props}>
      <path d="M16.4 7.6 9.8 14.2a2.6 2.6 0 0 0 3.7 3.7l6.9-6.9a4.6 4.6 0 0 0-6.5-6.5L6.3 11.1a6.6 6.6 0 0 0 9.3 9.3l5-5" />
    </Svg>
  );
}

export function IconVideo(props) {
  return (
    <Svg {...props}>
      <rect x="3.2" y="5.6" width="12.4" height="12.8" rx="2.6" />
      <path d="M15.6 10.4l5.2-2.8v8.8l-5.2-2.8z" />
    </Svg>
  );
}

export function IconMusic(props) {
  return (
    <Svg {...props}>
      <path d="M9.4 18.2V6.2l9.2-2v11.4" />
      <circle cx="6.8" cy="18.2" r="2.6" />
      <circle cx="16" cy="15.6" r="2.6" />
    </Svg>
  );
}

export function IconGlobe(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M3.6 12h16.8" />
      <path d="M12 3.6c2.2 2.4 3.3 5.2 3.3 8.4s-1.1 6-3.3 8.4c-2.2-2.4-3.3-5.2-3.3-8.4S9.8 6 12 3.6Z" />
    </Svg>
  );
}

export function IconChips(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="3.4" />
      <path d="M12 3.6v4.6" />
      <path d="M12 15.8v4.6" />
      <path d="M3.6 12h4.6" />
      <path d="M15.8 12h4.6" />
    </Svg>
  );
}

export function IconDice(props) {
  return (
    <Svg {...props}>
      <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3.4" />
      <circle cx="8.6" cy="8.6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="8.6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="8.6" cy="15.4" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="15.4" r="1.2" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconChess(props) {
  return (
    <Svg {...props}>
      <path d="M9.2 20.6h5.6" />
      <path d="M8.4 17.8h7.2" />
      <path d="M9.4 17.8c0-2.4 1.2-3.4 1.2-5.2 0-1.4-.8-2-1.6-3.2-.6-.9 0-2.2 1.1-2.2h3.8c1.1 0 1.7 1.3 1.1 2.2-.8 1.2-1.6 1.8-1.6 3.2 0 1.8 1.2 2.8 1.2 5.2" />
      <circle cx="12" cy="4.6" r="1.4" />
    </Svg>
  );
}

export function IconDomino(props) {
  return (
    <Svg {...props}>
      <rect x="3.4" y="2.8" width="7.2" height="18.4" rx="2.2" />
      <rect x="13.4" y="2.8" width="7.2" height="18.4" rx="2.2" />
      <circle cx="7" cy="7" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="7" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="7" cy="17" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="17" cy="17" r="1.1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconBuilding(props) {
  return (
    <Svg {...props}>
      <path d="M4 20.4V7.2l7-3.6v16.8" />
      <path d="M11 10.4l9 3.4v6.6" />
      <path d="M2.6 20.4h18.8" />
      <path d="M7.2 9.2v.1M7.2 12.4v.1M7.2 15.6v.1" />
      <path d="M14.6 14.6v.1M17.4 15.6v.1" />
    </Svg>
  );
}
