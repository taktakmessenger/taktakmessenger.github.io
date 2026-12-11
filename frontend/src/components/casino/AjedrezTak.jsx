import { useState } from 'react';
import {
  PIECE_NAMES,
  gameStatus,
  initialBoard,
  legalMoves,
  movePiece,
} from '../../lib/casino/chess';
import { IconChess } from '../icons';

// Glifos de ajedrez: son texto, no emoji de interfaz, y cada navegador dibuja la
// misma forma con su fuente de símbolos.
const GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareName(index) {
  const row = Math.floor(index / 8);
  return `${FILES[index % 8]}${8 - row}`;
}

function statusText(status, turn) {
  const who = turn === 'w' ? 'Blancas' : 'Negras';
  if (status === 'checkmate') return `Jaque mate: ganan las ${turn === 'w' ? 'negras' : 'blancas'}`;
  if (status === 'stalemate') return 'Ahogado: tablas';
  if (status === 'check') return `Jaque a las ${who.toLowerCase()}`;
  return `Turno: ${who}`;
}

// AjedrezTak: dos jugadores en el mismo móvil, por turnos. Se elige la pieza y
// después la casilla; los puntos marcan los movimientos legales.
export default function AjedrezTak() {
  const [board, setBoard] = useState(initialBoard);
  const [turn, setTurn] = useState('w');
  const [selected, setSelected] = useState(null);
  const [log, setLog] = useState(['Empiezan las blancas.']);

  const status = gameStatus(board, turn);
  const moves = selected === null ? [] : legalMoves(board, selected);

  function onSquare(index) {
    if (status === 'checkmate' || status === 'stalemate') return;
    if (selected !== null && moves.includes(index)) {
      const piece = board[selected];
      const victim = board[index];
      const next = movePiece(board, selected, index);
      const text = `${piece.color === 'w' ? 'Blancas' : 'Negras'}: ${PIECE_NAMES[piece.type]} `
        + `${squareName(selected)} → ${squareName(index)}`
        + (victim ? ` (come ${PIECE_NAMES[victim.type]})` : '');
      setBoard(next);
      setSelected(null);
      setTurn(turn === 'w' ? 'b' : 'w');
      setLog((prev) => [...prev.slice(-6), text]);
      return;
    }
    if (board[index]?.color === turn) {
      setSelected(index === selected ? null : index);
      return;
    }
    setSelected(null);
  }

  function reset() {
    setBoard(initialBoard());
    setTurn('w');
    setSelected(null);
    setLog(['Empiezan las blancas.']);
  }

  return (
    <section className="ct-game" aria-label="AjedrezTak">
      <header className="ct-head">
        <div>
          <h2 className="ct-title">AjedrezTak</h2>
          <p className="ct-sub">
            Toca una pieza y después la casilla destino. Los puntos son los movimientos legales.
          </p>
        </div>
        <div className="ct-actions">
          <span className={`ct-badge${status === 'check' || status === 'checkmate' ? ' alert' : ''}`}>
            <IconChess size={16} />
            {statusText(status, turn)}
          </span>
          <button type="button" className="ct-btn ghost" onClick={reset}>
            Reiniciar
          </button>
        </div>
      </header>

      <div className="chess-wrap">
        <div className="chess-board" role="group" aria-label="Tablero de ajedrez">
          {board.map((piece, index) => {
            const row = Math.floor(index / 8);
            const col = index % 8;
            const light = (row + col) % 2 === 0;
            const isMove = moves.includes(index);
            return (
              <button
                key={index}
                type="button"
                aria-label={`${squareName(index)}${piece ? `, ${PIECE_NAMES[piece.type]} ${piece.color === 'w' ? 'blanca' : 'negra'}` : ''}`}
                className={[
                  'chess-cell',
                  light ? 'light' : 'dark',
                  selected === index ? 'sel' : '',
                  isMove ? 'move' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => onSquare(index)}
              >
                {piece && (
                  <span className={`chess-piece ${piece.color}`}>{GLYPHS[piece.color][piece.type]}</span>
                )}
                {isMove && !piece && <span className="chess-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {(status === 'checkmate' || status === 'stalemate') && (
        <div className="ct-result" role="status">
          {status === 'checkmate' ? 'Jaque mate. La partida ha terminado.' : 'Rey ahogado: tablas.'}
          <button type="button" className="ct-btn ghost" onClick={reset}>Nueva partida</button>
        </div>
      )}

      <ul className="ct-log" aria-label="Jugadas">
        {log.slice(-5).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
