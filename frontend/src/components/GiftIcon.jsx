import { useState } from 'react';
import { IconGift } from './icons';

// Icono de un regalo del catálogo. Si la imagen no está (catálogo antiguo sin
// `iconUrl` o archivo que falta) cae al emoji, para que la fila de regalos
// nunca quede con un hueco.
export default function GiftIcon({ gift, size = 32 }) {
  const [failed, setFailed] = useState(false);

  if (!gift?.iconUrl || failed) {
    return (
      <span className="gift-icon-fallback" aria-hidden="true">
        <IconGift size={Math.round(size * 0.7)} />
      </span>
    );
  }

  return (
    <img
      className="gift-icon"
      src={gift.iconUrl}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
