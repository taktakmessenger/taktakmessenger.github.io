import { useCallback, useEffect, useState } from 'react';
import api from '../api/client';
import { IconCoin, IconGift } from './icons';

// Los retiros son solo a billetera cripto (USDT). El servidor manda cuáles
// están disponibles; hoy la única vía es `crypto`.
const WITHDRAW_LABELS = { crypto: 'Billetera cripto (USDT)' };

// Clave de idempotencia para una solicitud de retiro: una por intento. Si el
// envío se reintenta (red, doble toque), el servidor devuelve la misma
// solicitud en vez de descontar los Diamantes dos veces.
function newIdempotencyKey() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `wd-${Date.now().toString(36)}-${rand}`;
}

export default function Wallet({ onBack, onNavigate }) {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [monetization, setMonetization] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showGift, setShowGift] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [gift, setGift] = useState({ recipient: '', amount: '', giftName: '' });
  const [withdraw, setWithdraw] = useState({ amount: '', method: '', details: '' });
  const [withdrawConfig, setWithdrawConfig] = useState(null);
  const [referral, setReferral] = useState(null);
  const [copied, setCopied] = useState(false);

  const loadWallet = useCallback(async () => {
    try {
      const [walletRes, txRes, monetizationRes] = await Promise.all([
        api.get('/wallet'),
        api.get('/wallet/transactions'),
        api.get('/wallet/monetization'),
      ]);
      setWallet(walletRes.data);
      setTransactions(txRes.data);
      setMonetization(monetizationRes.data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  // El código de invitación se pide aparte del monedero: es un dato del programa
  // de referidos y no del saldo. Si falla, la pantalla sigue enseñando el saldo.
  useEffect(() => {
    api
      .get('/wallet/referral')
      .then(({ data }) => setReferral(data))
      .catch(() => {});
  }, []);

  // Los límites de retiro los fija el servidor. Se piden al montar para poder
  // validar en el formulario con las mismas cifras que aplica el backend. La
  // lista de métodos también viene del servidor: solo se ofrece lo que el
  // operador tenga declarado.
  useEffect(() => {
    api
      .get('/wallet/withdraw/config')
      .then(({ data }) => {
        setWithdrawConfig(data);
        const methods = data.methods || [];
        setWithdraw((w) => ({
          ...w,
          method: methods.includes(w.method) ? w.method : methods[0] || '',
        }));
      })
      .catch(() => {});
  }, []);

  async function copyReferral() {
    if (!referral?.link) return;
    try {
      await navigator.clipboard.writeText(referral.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles (o sin https): se enseña el enlace para
      // copiarlo a mano en vez de fallar en silencio.
      setNotice(`Tu enlace de invitación: ${referral.link}`);
    }
  }

  async function shareReferral() {
    if (!referral?.link) return;
    const text = `Únete a TAK TAK con mi enlace: ${referral.link}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'TAK TAK', text, url: referral.link });
        return;
      }
    } catch {
      // El usuario canceló el diálogo de compartir: no es un error.
      return;
    }
    copyReferral();
  }

  async function handleGift(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      // The API takes a recipient id, so resolve the @username first.
      const { data: profile } = await api.get(`/users/${gift.recipient.replace('@', '')}`);
      await api.post('/wallet/gift', {
        recipientId: profile.user._id,
        amount: Number(gift.amount),
        giftName: gift.giftName || undefined,
      });
      setShowGift(false);
      setGift({ recipient: '', amount: '', giftName: '' });
      setNotice('Regalo enviado exitosamente');
      await loadWallet();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleWithdraw(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/wallet/withdraw', {
        // Cadena, no Number: el importe se valida exacto en el servidor.
        amount: String(withdraw.amount),
        method: withdraw.method,
        details: withdraw.details,
        idempotencyKey: newIdempotencyKey(),
      });
      setShowWithdraw(false);
      setWithdraw({ amount: '', method: withdraw.method, details: '' });
      setNotice('Solicitud de retiro enviada');
      await loadWallet();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!wallet) return <div className="centered">Cargando wallet…</div>;

  return (
    <div className="wallet">
      <div className="screen-head">
        {onBack && (
          <button type="button" className="btn-ghost" onClick={onBack} aria-label="Volver">
            ←
          </button>
        )}
        <h2>💰 Tu Wallet TAK TAK</h2>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      <div className="wallet-stats">
        <div className="stat-card ttc-c">
          <h3>Monedas</h3>
          <span className="amount">{wallet.coins.toFixed(2)}</span>
          <small>Para enviar regalos</small>
        </div>
        {wallet.bonusCoins > 0 && (
          <div className="stat-card bonus">
            <h3>Monedas de regalo</h3>
            <span className="amount">{wallet.bonusCoins.toFixed(2)}</span>
            <small>De bienvenida · se gastan primero tras las compradas</small>
          </div>
        )}
        <div className="stat-card ttc-r">
          <h3>Diamantes</h3>
          <span className="amount">{wallet.diamonds.toFixed(2)}</span>
          <small>Retirables</small>
        </div>
        <div className="stat-card total">
          <h3>Total TTC</h3>
          <span className="amount">{wallet.totalTTC.toFixed(2)}</span>
        </div>
      </div>

      {monetization && (
        <div className="monetization-banner">
          <strong>✅ {monetization.message}</strong>
          <small>
            Ganas el {Math.round((monetization.userShare ?? monetization.creatorShare) * 100)}% de
            cada regalo. El {Math.round((monetization.incentiveShare ?? 0.2) * 100)}% va al fondo de
            incentivos (referidos, premios y regalos promocionales) y el{' '}
            {Math.round((monetization.adminShare ?? 0.2) * 100)}% a mantener la app.
          </small>
        </div>
      )}

      {referral && (
        <div className="referral-card">
          <h3>🤝 Invita y gana</h3>
          <p className="muted">
            Comparte tu enlace. Cuando alguien se registre con él y compre monedas, ganas el{' '}
            <strong>{Math.round((referral.percent || 0) * 100)}%</strong> de lo que compre.
          </p>
          <p className="referral-link">
            <code>{referral.link}</code>
          </p>
          <div className="referral-stats">
            <span>
              <strong>{referral.invited}</strong> invitados
            </span>
            <span>
              <strong>{Number(referral.earned || 0).toFixed(2)}</strong> monedas ganadas
            </span>
          </div>
          <div className="wallet-actions">
            <button type="button" className="btn-primary" onClick={shareReferral}>
              📤 Compartir enlace
            </button>
            <button type="button" className="btn-secondary" onClick={copyReferral}>
              {copied ? '✅ Copiado' : '📋 Copiar'}
            </button>
          </div>
          <small className="muted">
            Las monedas del premio son de regalo: se gastan en TAK TAK (regalos, torneos), pero no
            se pueden retirar.
          </small>
        </div>
      )}

      <div className="wallet-actions">
        <button type="button" className="btn-primary" onClick={() => onNavigate?.('tienda')}>
          <IconCoin size={16} /> Comprar monedas
        </button>
        <button type="button" className="btn-secondary" onClick={() => setShowGift(true)}>
          <IconGift size={16} /> Enviar regalo
        </button>
        <button type="button" className="btn-secondary" onClick={() => setShowWithdraw(true)}>
          <IconCoin size={16} /> Retirar Diamantes
        </button>
      </div>

      {showGift && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="modal-content">
            <h3>Enviar regalo</h3>
            <form onSubmit={handleGift}>
              <input
                type="text"
                placeholder="@usuario"
                value={gift.recipient}
                onChange={(e) => setGift({ ...gift, recipient: e.target.value })}
                required
              />
              <input
                type="number"
                placeholder="Monto en Monedas"
                value={gift.amount}
                onChange={(e) => setGift({ ...gift, amount: e.target.value })}
                min="0.01"
                step="0.01"
                required
              />
              <input
                type="text"
                placeholder="Regalo (ej. Rosa, León)"
                value={gift.giftName}
                onChange={(e) => setGift({ ...gift, giftName: e.target.value })}
                maxLength={40}
              />
              <small>El creador recibe el 60% del valor: en Diamantes si pagas con Monedas compradas, o en Monedas de regalo si usas el bono.</small>
              <div className="modal-buttons">
                <button type="submit" className="btn-primary">Enviar</button>
                <button type="button" className="btn-secondary" onClick={() => setShowGift(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showWithdraw && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="modal-content">
            <h3>Retirar Diamantes</h3>
            <p className="muted">
              Tienes <strong>{wallet.diamonds.toFixed(2)}</strong> Diamantes retirables.
              {withdrawConfig && (
                <>
                  {' '}Mínimo {withdrawConfig.min} · máximo {withdrawConfig.dailyCap} al día.
                  {' '}1 Diamante = {withdrawConfig.usdRate} USD.
                </>
              )}
            </p>
            <form onSubmit={handleWithdraw}>
              <input
                type="number"
                placeholder="Monto en Diamantes"
                value={withdraw.amount}
                onChange={(e) => setWithdraw({ ...withdraw, amount: e.target.value })}
                min={withdrawConfig?.min ?? 0.01}
                step="0.01"
                required
              />
              {withdrawConfig && Number(withdraw.amount) > 0 && (
                <small className="muted">
                  Recibirás ≈ {(Number(withdraw.amount) * withdrawConfig.usdRate).toFixed(2)} USD
                </small>
              )}
              {(withdrawConfig?.methods || []).length > 1 && (
                <select
                  value={withdraw.method}
                  onChange={(e) => setWithdraw({ ...withdraw, method: e.target.value })}
                >
                  {(withdrawConfig?.methods || []).map((m) => (
                    <option key={m} value={m}>{WITHDRAW_LABELS[m] || m}</option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Tu dirección de billetera (0x…)"
                value={withdraw.details}
                onChange={(e) => setWithdraw({ ...withdraw, details: e.target.value })}
                maxLength={200}
                required
              />
              {withdrawConfig?.network && (
                <small className="muted">
                  ⚠️ Red obligatoria: <strong>{withdrawConfig.network}</strong>. Por otra red
                  el dinero se pierde. El retiro se envía a la dirección que escribas aquí.
                </small>
              )}
              <div className="modal-buttons">
                <button type="submit" className="btn-primary">Solicitar</button>
                <button type="button" className="btn-secondary" onClick={() => setShowWithdraw(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="transactions">
        <h3>Historial de transacciones</h3>
        {transactions.length === 0 ? (
          <p>No hay transacciones aún.</p>
        ) : (
          <ul>
            {transactions.map((tx) => (
              <li key={tx._id} className={`transaction ${tx.type}`}>
                <span>
                  {tx.type === 'gift' || tx.type === 'gift_bonus'
                    ? <IconGift size={14} />
                    : <IconCoin size={14} />}{' '}
                  {tx.amount} TTC
                  {tx.type === 'withdraw' && (
                    <small className="tx-paid">
                      {' · '}
                      {tx.status === 'completed'
                        ? '✅ Pagado'
                        : tx.status === 'rejected'
                          ? '❌ Rechazado'
                          : '⏳ Pendiente'}
                    </small>
                  )}
                  {tx.type === 'purchase' && tx.amountPaid != null && (
                    <small className="tx-paid"> · {tx.amountPaid.toFixed(2)} {tx.currency || 'USD'}</small>
                  )}
                </span>
                <small>{new Date(tx.createdAt).toLocaleString()}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
