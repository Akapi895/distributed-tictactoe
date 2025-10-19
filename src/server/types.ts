import { WebSocket } from 'ws';
import type { PlayerRole } from '../types/websocket';

// ============================================
// Server Types
// ============================================

export interface PlayerSession {
  role: PlayerRole;
  socket: WebSocket;
  sessionId: string;
  lastSeen: number;
  isActive: boolean;
}

export interface GameRoom {
  id: string;
  board: number[];
  moveCounter: number;
  currentTurn: PlayerRole;
  gameActive: boolean;
  players: Map<WebSocket, PlayerRole>;
  oddPlayer: WebSocket | null;
  evenPlayer: WebSocket | null;
  spectators: Set<WebSocket>;
  sessions: Map<string, PlayerSession>;
  createdAt: number;
  lastActivity: number;
}

export interface RateLimitInfo {
  messageCount: number;
  lastReset: number;
  violations: number;
}

export interface ExtendedWebSocket extends WebSocket {
  roomId?: string;
  sessionId?: string;
}
