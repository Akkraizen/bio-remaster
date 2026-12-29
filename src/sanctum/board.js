import { $ } from "./dom.js";

$('board').innerHTML = ['♜♞♝♛♚♝♞♜', '♟♟♟♟♟♟♟♟', '', '', '', '     ♘  ', '♙♙♙♙♙♙♙♙', '♖♘♗♕♔♗ ♖']
  .map((row, y) => Array.from({ length: 8 }, (_, x) => {
    const moved = (x === 5 && y === 5) || (x === 6 && y === 7);
    const piece = (row[x] ?? '').trim();
    return `<i class="${(x + y) % 2 ? 'd' : ''}${moved ? ' m' : ''}">${piece && piece + '\uFE0E'}</i>`;
  }).join('')).join('');
