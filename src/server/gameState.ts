import { WebSocket } from 'ws';
import type { PlayerRole } from '../types/websocket';
import type { PlayerSession } from './types';
import { SESSION_TIMEOUT } from './config';
import { generateSessionId } from './utils';

// ============================================
// Room-based Game State
// ============================================

export interface RoomState {
  roomId: string;
  sessions: Map<string, PlayerSession>;
  players: Map<WebSocket, PlayerRole>;
  oddPlayer: WebSocket | null;
  evenPlayer: WebSocket | null;
  board: number[];
  moveCounter: number;
  currentTurn: PlayerRole;
  gameActive: boolean;
  // Rematch tracking
  rematchCount: number; // Number of times game has been restarted
  initialOddPlayerId: string | null; // Track who was ODD in first game
  initialEvenPlayerId: string | null; // Track who was EVEN in first game
  // Player info for display
  oddPlayerName: string | null;
  evenPlayerName: string | null;
  // Restart request tracking
  restartRequests: Set<PlayerRole>; // Track which players requested restart
}

// Global rooms map (roomId -> RoomState)
export const rooms = new Map<string, RoomState>();

// ============================================
// Room Management
// ============================================

export function getOrCreateRoom(roomId: string): RoomState {
  if (!rooms.has(roomId)) {
    console.log(`🏠 Creating new room: ${roomId}`);
    rooms.set(roomId, {
      roomId,
      sessions: new Map(),
      players: new Map(),
      oddPlayer: null,
      evenPlayer: null,
      board: Array(25).fill(0),
      moveCounter: 0,
      currentTurn: 'ODD',
      gameActive: true,
      rematchCount: 0,
      initialOddPlayerId: null,
      initialEvenPlayerId: null,
      oddPlayerName: null,
      evenPlayerName: null,
      restartRequests: new Set(),
    });
  }
  return rooms.get(roomId)!;
}

export function getRoomByClient(client: WebSocket): RoomState | null {
  for (const room of rooms.values()) {
    if (room.players.has(client)) {
      return room;
    }
  }
  return null;
}

// ============================================
// Player Management (Room-specific)
// ============================================

export function assignPlayer(
  client: WebSocket,
  roomId: string,
  reconnectSessionId?: string,
  userId?: string,
  displayName?: string
): { role: PlayerRole; sessionId: string; isReconnect: boolean } {
  // Check for reconnection first - before creating/getting room
  if (reconnectSessionId) {
    const existingRoom = rooms.get(roomId);
    
    // If room doesn't exist, reject reconnection
    if (!existingRoom) {
      console.log(`❌ [${roomId}] Room not found for reconnection with session ${reconnectSessionId}`);
      throw new Error('Room no longer exists. Please start a new game.');
    }
    
    // Check if session exists
    if (existingRoom.sessions.has(reconnectSessionId)) {
      const session = existingRoom.sessions.get(reconnectSessionId)!;
      console.log(`🔄 [${roomId}] Reconnecting session: ${reconnectSessionId} (${session.role})`);
      
      // Update session
      session.socket = client;
      session.isActive = true;
      session.lastSeen = Date.now();
      
      // Update player references
      existingRoom.players.set(client, session.role);
      if (session.role === 'ODD') {
        existingRoom.oddPlayer = client;
      } else {
        existingRoom.evenPlayer = client;
      }
      
      return { role: session.role, sessionId: reconnectSessionId, isReconnect: true };
    } else {
      console.log(`⚠️ [${roomId}] Session ${reconnectSessionId} not found or expired`);
      // Continue to assign as new player
    }
  }
  
  const room = getOrCreateRoom(roomId);
  
  // Clean up expired sessions first
  cleanupExpiredSessions(room);
  
  // Assign new player
  let role: PlayerRole;
  
  // If we have userId and room metadata, assign based on challenge
  if (userId && roomId.startsWith('room_')) {
    // First player to join with userId gets ODD (challenger)
    // Second player gets EVEN (accepter)
    if (!room.oddPlayer) {
      role = 'ODD';
      room.oddPlayer = client;
      if (displayName) room.oddPlayerName = displayName;
      // Store userId for future validation
      if (!room.initialOddPlayerId) {
        room.initialOddPlayerId = userId;
      }
    } else if (!room.evenPlayer) {
      role = 'EVEN';
      room.evenPlayer = client;
      if (displayName) room.evenPlayerName = displayName;
      // Store userId for future validation
      if (!room.initialEvenPlayerId) {
        room.initialEvenPlayerId = userId;
      }
    } else {
      // Room is full - kick oldest inactive session and take their spot
      console.log(`⚠️ [${roomId}] Room full, replacing oldest inactive session`);
      let oldestInactive: [string, PlayerSession] | null = null;
      for (const [sid, sess] of room.sessions) {
        if (!sess.isActive) {
          if (!oldestInactive || sess.lastSeen < oldestInactive[1].lastSeen) {
            oldestInactive = [sid, sess];
          }
        }
      }
      
      if (oldestInactive) {
        const [oldSid, oldSess] = oldestInactive;
        role = oldSess.role;
        room.sessions.delete(oldSid);
        console.log(`🔄 [${roomId}] Replaced inactive session ${oldSid} (${role})`);
      } else {
        // No inactive sessions, take ODD slot (should not happen)
        role = 'ODD';
        console.warn(`⚠️ [${roomId}] Force assigning ODD despite room being full`);
      }
      
      if (role === 'ODD') {
        room.oddPlayer = client;
        if (displayName) room.oddPlayerName = displayName;
      } else {
        room.evenPlayer = client;
        if (displayName) room.evenPlayerName = displayName;
      }
    }
  } else {
    // Fallback to old behavior (first come first serve)
    if (!room.oddPlayer) {
      role = 'ODD';
      room.oddPlayer = client;
      if (displayName) room.oddPlayerName = displayName;
    } else if (!room.evenPlayer) {
      role = 'EVEN';
      room.evenPlayer = client;
      if (displayName) room.evenPlayerName = displayName;
    } else {
      // Room full - take ODD slot (force replace)
      role = 'ODD';
      room.oddPlayer = client;
      if (displayName) room.oddPlayerName = displayName;
      console.warn(`⚠️ [${roomId}] Force replacing ODD player`);
    }
  }
  
  const sessionId = generateSessionId();
  const session: PlayerSession = {
    role,
    socket: client,
    sessionId,
    lastSeen: Date.now(),
    isActive: true
  };
  
  room.sessions.set(sessionId, session);
  room.players.set(client, role);
  
  console.log(`✅ [${roomId}] New player assigned: ${role} (session: ${sessionId})`);
  return { role, sessionId, isReconnect: false };
}

export function removePlayer(client: WebSocket): void {
  const room = getRoomByClient(client);
  if (!room) return;
  
  const role = room.players.get(client);
  
  if (role) {
    // Mark session as inactive but keep it for reconnection
    for (const [sessionId, session] of room.sessions) {
      if (session.socket === client) {
        session.isActive = false;
        session.lastSeen = Date.now();
        console.log(`⏸️ [${room.roomId}] Player ${role} disconnected. Session ${sessionId} kept for reconnection (5 min)`);
        break;
      }
    }
    
    // If game is active, notify the other player they won
    if (room.gameActive) {
      const otherRole = role === 'ODD' ? 'EVEN' : 'ODD';
      const otherPlayer = role === 'ODD' ? room.evenPlayer : room.oddPlayer;
      
      if (otherPlayer && otherPlayer.readyState === 1) { // WebSocket.OPEN = 1
        console.log(`🏆 [${room.roomId}] ${role} left, ${otherRole} wins by forfeit`);
        
        // Send game over message to the remaining player
        const gameOverMsg: any = {
          type: 'GAME_OVER',
          winner: otherRole,
          reason: 'opponent_left',
          message: 'Your opponent left the match. You win!'
        };
        
        otherPlayer.send(JSON.stringify(gameOverMsg));
        
        // Mark game as finished
        room.gameActive = false;
      }
    }
    
    // Don't immediately null the player slots - allow reconnection
    room.players.delete(client);
    
    // Check if room should be deleted (no active players remaining)
    const hasActivePlayers = Array.from(room.sessions.values()).some(s => s.isActive);
    if (!hasActivePlayers) {
      console.log(`🗑️ [${room.roomId}] No active players remaining - deleting room`);
      rooms.delete(room.roomId);
      return;
    }
  }
}

export function cleanupExpiredSessions(room: RoomState): void {
  const now = Date.now();
  const expired: string[] = [];
  
  room.sessions.forEach((session, sessionId) => {
    if (!session.isActive && now - session.lastSeen > SESSION_TIMEOUT) {
      expired.push(sessionId);
    }
  });
  
  expired.forEach(sessionId => {
    const session = room.sessions.get(sessionId);
    if (session) {
      console.log(`🧹 [${room.roomId}] Cleaning up expired session: ${sessionId} (${session.role})`);
      
      // Free up the slot
      if (session.role === 'ODD') {
        room.oddPlayer = null;
      } else if (session.role === 'EVEN') {
        room.evenPlayer = null;
      }
      
      room.sessions.delete(sessionId);
    }
  });
  
  if (expired.length > 0) {
    console.log(`🧹 [${room.roomId}] Session cleanup: Removed ${expired.length} expired sessions`);
  }
}

export function cleanupAllExpiredSessions(): void {
  rooms.forEach(room => cleanupExpiredSessions(room));
}

export function resetBoard(room: RoomState): void {
  room.board.fill(0);
  room.moveCounter = 0;
  room.currentTurn = 'ODD';
  room.gameActive = true;
  room.rematchCount++;
  
  // Swap roles every rematch (odd rematches = swap, even rematches = original)
  if (room.rematchCount % 2 === 1) {
    // Swap roles
    const tempOdd = room.oddPlayer;
    room.oddPlayer = room.evenPlayer;
    room.evenPlayer = tempOdd;
    
    // Update player roles in map
    if (room.oddPlayer) room.players.set(room.oddPlayer, 'ODD');
    if (room.evenPlayer) room.players.set(room.evenPlayer, 'EVEN');
    
    console.log(`🔄 [${room.roomId}] Rematch ${room.rematchCount}: Roles SWAPPED (ODD ↔ EVEN)`);
  } else {
    console.log(`🔄 [${room.roomId}] Rematch ${room.rematchCount}: Roles RESTORED to original`);
  }
  
  console.log(`🔄 [${room.roomId}] Board reset, game restarted`);
}

export function updateBoard(room: RoomState, square: number): void {
  room.moveCounter++;
  room.board[square] = room.moveCounter;
}

export function setGameActive(room: RoomState, active: boolean): void {
  room.gameActive = active;
}

export function switchTurn(room: RoomState): void {
  room.currentTurn = room.currentTurn === 'ODD' ? 'EVEN' : 'ODD';
  console.log(`🔄 [${room.roomId}] Turn switched to ${room.currentTurn}`);
}
