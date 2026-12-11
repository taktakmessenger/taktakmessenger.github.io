import { useCallback, useEffect, useState } from 'react';
import {
  connectWallet,
  detectWallets,
  ensureChain,
  getConnectedAccount,
  hasWallet,
  onWalletChange,
  setActiveProvider,
} from '../lib/takcoin';
import { IconWallet } from './icons';

// BILLETERA en la barra superior: conecta la cartera del usuario (MetaMask,
// Trust, Coinbase…) desde cualquier pantalla y deja ver que está conectada.
//
// En el móvil no hay extensiones: si no se encuentra ninguna cartera, el toque
// lleva a la tienda, que es donde están los enlaces para abrir esta misma web
// dentro de la app de la cartera y los de instalación. Sin ese desvío, el botón
// solo podría decir "no hay cartera", que no resuelve nada.
export default function WalletButton({ onOpen, loginOnly = false }) {
  const [available, setAvailable] = useState(false);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);

  // Al montar (y al volver de la cartera) se pregunta si ya hay cuenta
  // autorizada: `eth_accounts` no abre ninguna ventana, así que el botón puede
  // pintarse conectado sin molestar al usuario.
  useEffect(() => {
    let alive = true;
    (async () => {
      const wallets = await detectWallets();
      if (!alive) return;
      setAvailable(wallets.length > 0 || hasWallet());
      if (!hasWallet() && wallets[0]?.provider) setActiveProvider(wallets[0].provider);
      if (!hasWallet()) return;
      const current = await getConnectedAccount().catch(() => null);
      if (alive && current) setAddress(current);
    })();
    const off = onWalletChange(async () => {
      const current = await getConnectedAccount().catch(() => null);
      if (alive) setAddress(current || '');
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const onClick = useCallback(async () => {
    if (busy) return;
    // Sin cuenta, el toque lleva a la tienda (que pide entrar): conectar la
    // cartera antes de tener sesión abriría MetaMask para nada.
    if (loginOnly) {
      onOpen?.('tienda');
      return;
    }
    if (!available) {
      onOpen?.('tienda');
      return;
    }
    if (address) {
      onOpen?.('tienda');
      return;
    }
    setBusy(true);
    try {
      const provider = await connectWallet();
      const signer = await provider.getSigner();
      setAddress(await signer.getAddress());
      // La tienda es donde se ve el saldo de TKC y el minado: tras conectar se
      // lleva allí para que el toque tenga una respuesta visible.
      onOpen?.('tienda');
    } catch {
      // El usuario canceló en su cartera o la red no está disponible: se queda
      // en la pantalla actual, sin mensajes técnicos.
    } finally {
      setBusy(false);
    }
  }, [address, available, busy, onOpen]);

  const connected = Boolean(address);
  const label = connected ? `Billetera conectada: ${address.slice(0, 6)}…${address.slice(-4)}` : 'Conectar billetera';

  return (
    <button
      type="button"
      className={`app-topbar-wallet${connected ? ' connected' : ''}`}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-busy={busy || undefined}
    >
      <IconWallet size={17} />
      <span className="app-topbar-wallet-label">BILLETERA</span>
      <span className="app-topbar-wallet-dot" aria-hidden="true" />
    </button>
  );
}
