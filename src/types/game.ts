import type { PlayerRole, WinnerType } from './websocket';

// Game Room Types
export interface GameRoom {
  id: string;
  players: string[]; // Array of user UIDs
  playerRoles: Record<string, PlayerRole>; // uid -> 'ODD' | 'EVEN'
  spectators: string[]; // Array of spectator UIDs
  status: 'waiting' | 'playing' | 'finished';
  winner?: WinnerType;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
}

// Game History Types
export interface GameHistory {
  id: string;
  roomId: string;
  players: {
    uid: string;
    displayName: string | null;
    role: PlayerRole;
  }[];
  winner: WinnerType;
  winningLine?: number[];
  moves: number;
  duration: number; // in seconds
  createdAt: number;
}

// Matchmaking Queue Types
export interface MatchmakingEntry {
  id: string;
  userId: string;
  userEmail: string;
  userDisplayName: string | null;
  userPhotoURL: string | null;
  joinedAt: number;
}

// Game Invitation Types
export interface GameInvitation {
  id: string;
  fromUserId: string;
  fromUserDisplayName: string | null;
  toUserId: string;
  roomId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: number;
  expiresAt: number;
}
