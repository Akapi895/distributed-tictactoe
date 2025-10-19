// WebSocket Message Types for Distributed Tic-Tac-Toe

// ============================================
// Client → Server Messages
// ============================================

export interface IncrementMessage {
  type: 'INCREMENT';
  square: number; // 0-24 for 5x5 grid
}

export interface RequestRestartMessage {
  type: 'REQUEST_RESTART';
}

export interface ChatMessage {
  type: 'CHAT';
  message: string;
}

export interface LeaveMatchMessage {
  type: 'LEAVE_MATCH';
}

export type ClientMessage = IncrementMessage | RequestRestartMessage | ChatMessage | LeaveMatchMessage;

// ============================================
// Server → Client Messages
// ============================================

export type PlayerRole = 'ODD' | 'EVEN' | 'SPECTATOR' | null;
export type WinnerType = 'ODD' | 'EVEN' | 'DRAW';

export interface PlayerAssignedMessage {
  type: 'PLAYER_ASSIGNED';
  player: PlayerRole;
  board: number[]; // Array of 25 numbers (initial state)
  sessionId?: string; // Optional: for reconnection support
  isSpectator?: boolean; // Optional: indicates if this is a spectator
  oddPlayerName?: string | null; // Optional: display name of ODD player
  evenPlayerName?: string | null; // Optional: display name of EVEN player
}

export interface UpdateMessage {
  type: 'UPDATE';
  square: number; // Index of updated square (0-24)
  value: number;  // New value of the square
}

export interface GameOverMessage {
  type: 'GAME_OVER';
  winner: WinnerType;
  winningLine?: number[]; // Optional: indices of winning squares
  reason?: 'win' | 'draw' | 'opponent_left'; // Optional: reason for game over
  message?: string; // Optional: custom message
  winnerName?: string | null; // Optional: display name of winner
}

export interface ErrorMessage {
  type: 'ERROR';
  message: string;
}

export interface ChatBroadcastMessage {
  type: 'CHAT_MESSAGE';
  from: PlayerRole;
  message: string;
  timestamp: number;
}

export interface RematchCountdownMessage {
  type: 'REMATCH_COUNTDOWN';
  countdown: number;
}

export type ServerMessage = 
  | PlayerAssignedMessage 
  | UpdateMessage 
  | GameOverMessage 
  | ErrorMessage
  | ChatBroadcastMessage
  | RematchCountdownMessage;

// ============================================
// Helper Types
// ============================================

export interface GameState {
  board: number[];
  currentTurn: PlayerRole;
  playerRole: PlayerRole;
  gameStatus: 'waiting' | 'playing' | 'finished';
  winner?: WinnerType;
  winningLine?: number[];
}

// ============================================
// Message Examples (for documentation)
// ============================================

/*
CLIENT → SERVER EXAMPLES:

1. Increment Square
{
  "type": "INCREMENT",
  "square": 12
}

2. Request Restart
{
  "type": "REQUEST_RESTART"
}

---

SERVER → CLIENT EXAMPLES:

1. Player Assigned
{
  "type": "PLAYER_ASSIGNED",
  "player": "ODD",
  "board": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
}

2. Update Square
{
  "type": "UPDATE",
  "square": 12,
  "value": 5
}

3. Game Over
{
  "type": "GAME_OVER",
  "winner": "ODD",
  "winningLine": [0, 1, 2, 3, 4]
}

4. Error
{
  "type": "ERROR",
  "message": "Not your turn"
}
*/
