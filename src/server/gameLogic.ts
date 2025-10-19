import type { WinnerType } from '../types/websocket';

// ============================================
// Game Logic Functions
// ============================================

export function checkWinCondition(board: number[]): { winner: WinnerType; winningLine: number[] } | null {
  const checkLine = (indices: number[]): boolean => {
    const values = indices.map(i => board[i]);
    
    // All must be non-zero
    if (values.some(v => v === 0)) return false;
    
    // Check if all odd or all even
    const allOdd = values.every(v => v % 2 === 1);
    const allEven = values.every(v => v % 2 === 0);
    
    return allOdd || allEven;
  };

  // Check all horizontal lines (5 rows)
  for (let row = 0; row < 5; row++) {
    const line = [row * 5, row * 5 + 1, row * 5 + 2, row * 5 + 3, row * 5 + 4];
    if (checkLine(line)) {
      const isOdd = board[line[0]] % 2 === 1;
      return { winner: isOdd ? 'ODD' : 'EVEN', winningLine: line };
    }
  }

  // Check all vertical lines (5 columns)
  for (let col = 0; col < 5; col++) {
    const line = [col, col + 5, col + 10, col + 15, col + 20];
    if (checkLine(line)) {
      const isOdd = board[line[0]] % 2 === 1;
      return { winner: isOdd ? 'ODD' : 'EVEN', winningLine: line };
    }
  }

  // Check diagonal (top-left to bottom-right)
  const diag1 = [0, 6, 12, 18, 24];
  if (checkLine(diag1)) {
    const isOdd = board[diag1[0]] % 2 === 1;
    return { winner: isOdd ? 'ODD' : 'EVEN', winningLine: diag1 };
  }

  // Check diagonal (top-right to bottom-left)
  const diag2 = [4, 8, 12, 16, 20];
  if (checkLine(diag2)) {
    const isOdd = board[diag2[0]] % 2 === 1;
    return { winner: isOdd ? 'ODD' : 'EVEN', winningLine: diag2 };
  }

  return null;
}

export function checkDrawCondition(board: number[]): boolean {
  // Board is full (all non-zero) and no winner
  return board.every((v: number) => v !== 0) && checkWinCondition(board) === null;
}
