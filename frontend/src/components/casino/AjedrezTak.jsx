import { useState } from 'react';
import {
  PIECE_NAMES,
  gameStatus,
  initialBoard,
  legalMoves,
  movePiece,
} from '../../lib/casino/chess';
import { IconChess } from '../icons';
import { ARMIES, ChessFigure } from './figures';
import { useHop } from './useHop';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

// El tablero se cuenta como una guerra: el Ejército patriota (azul y oro) contra
// el Imperio español (rojo y plata). Cada pieza tiene nombre de la época para
// que el jaque mate se lea como una batalla y no como un símbolo.
const SIDE = { w: 'Patriotas', b: 'Realistas' };
const ROL = {
  k: 'el general',
  q: 'la Libertadora',
  r: 'el fuerte',
  b: 'el oficial',
  n: 'el jinete',
  p: 'el soldado',
};

function squareName(index) {
  const row = Math.floor(index / 8);
  return `${FILES[index % 8]}${8 - row}`;
}

function statusText(status, turn) {
  if (status === 'checkmate') return `Jaque mate: ganan los ${SIDE[turn === 'w' ? 'b' : 'w'].toLowerCase()}`;
  if (status === 'stalemate') return 'Ahogado: tablas';
  if (status === 'check') return `Jaque a los ${SIDE[turn].toLowerCase()}`;
  return `Turno: ${SIDE[turn]}`;
}

// AjedrezTak: dos jugadores en el mismo móvil, por turnos. Se elige la pieza y
// después la casilla; los puntos marcan los movimientos legales. Las piezas son
// figuras de la época y saltan de casilla en casilla.
export default function AjedrezTak() {
  const [board, setBoard] = useState(initialBoard);
  const [turn, setTurn] = useState('w');
  const [selected, setSelected] = useState(null);
  const [log, setLog] = useState(['Empiezan los patriotas.']);
  // Cuando una pieza se come a otra, la que gana se sacude: el soldado pelea.
  const [clash, setClash] = useState(null);
  const { rootRef, hopFromTo, clear, forPiece } = useHop();

  const status = gameStatus(board, turn);
  const moves = selected === null ? [] : legalMoves(board, selected);

  function onSquare(index) {
    if (status === 'checkmate' || status === 'stalemate') return;
    if (selected !== null && moves.includes(index)) {
      const piece = board[selected];
      const victim = board[index];
      const next = movePiece(board, selected, index);
      const text = `${SIDE[piece.color]}: ${PIECE_NAMES[piece.type]} `
        + `${squareName(selected)} → ${squareName(index)}`
        + (victim ? ` (cae ${ROL[victim.type]})` : '');
      hopFromTo('piece', selected, index);
      if (victim) setClash({ index, n: Date.now() });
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
    setLog(['Empiezan los patriotas.']);
    setClash(null);
  }

  return (
    <section className="ct-game" aria-label="AjedrezTak">
      <header className="ct-head">
        <div>
          <h2 className="ct-title">AjedrezTak</h2>
          <p className="ct-sub">
            {ARMIES.w.label} (azul) contra el {ARMIES.b.label.toLowerCase()} (rojo).
            Toca una pieza y después la casilla destino.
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

      {/* La pantalla de la partida va arriba; el tablero, debajo. */}
      <ul className="ct-log" aria-label="Jugadas">
        {log.slice(-3).map((line, i) => (
          <li key={`${i}-${line}`}>{line}</li>
        ))}
      </ul>

      <div className="chess-wrap">
        <div className="chess-board" role="group" aria-label="Tablero de ajedrez" ref={rootRef}>
          {board.map((piece, index) => {
            const row = Math.floor(index / 8);
            const col = index % 8;
            const light = (row + col) % 2 === 0;
            const isMove = moves.includes(index);
            const hop = forPiece('piece', index);
            const fight = clash && clash.index === index ? clash : null;
            return (
              <button
                key={index}
                type="button"
                data-cell={index}
                aria-label={`${squareName(index)}${piece ? `, ${ROL[piece.type]} de los ${SIDE[piece.color].toLowerCase()}` : ''}`}
                className={[
                  'chess-cell',
                  light ? 'light' : 'dark',
                  selected === index ? 'sel' : '',
                  isMove ? 'move' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => onSquare(index)}
              >
                {piece && (
                  <span
                    key={hop ? `hop-${hop.n}` : 'quieta'}
                    className={`chess-piece ${piece.color}${hop ? ' fig-hop' : ''}`}
                    style={hop ? { '--hop-x': `${hop.dx}px`, '--hop-y': `${hop.dy}px` } : undefined}
                    onAnimationEnd={() => hop && clear('piece')}
                  >
                    <span
                      className={`fig-3d${fight ? ' fig-clash' : ''}`}
                      onAnimationEnd={() => fight && setClash(null)}
                    >
                      <ChessFigure kind={piece.type} side={piece.color} />
                    </span>
                  </span>
                )}
                {isMove && !piece && <span className="chess-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {(status === 'checkmate' || status === 'stalemate') && (
        <div className="ct-result" role="status">
          {status === 'checkmate' ? 'Jaque mate. La batalla ha terminado.' : 'Rey ahogado: tablas.'}
          <button type="button" className="ct-btn ghost" onClick={reset}>Nueva partida</button>
        </div>
      )}
    </section>
  );
}
