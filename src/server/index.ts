import { WebSocketServer, WebSocket } from 'ws';
import type { ClientMessage } from '../types/websocket';
import { PORT, CLEANUP_INTERVAL } from './config';
import {
  assignPlayer,
  removePlayer,
  cleanupAllExpiredSessions,
  getOrCreateRoom
} from './gameState';
import { checkRateLimit, sendToClient, cleanupRateLimit } from './rateLimit';
import { handleIncrement, handleRestart, handleChat, handleLeaveMatch } from './handlers';

// ============================================
// WebSocket Server Setup
// ============================================

const wss = new WebSocketServer({ port: PORT });

console.log(`🚀 WebSocket Server running on ws://localhost:${PORT}`);

// ============================================
// Connection Handler
// ============================================

wss.on('connection', (ws: WebSocket, req) => {
  console.log('🔌 New connection attempt...');
  
  // Parse URL to get roomId, sessionId, userId, and displayName
  const url = new URL(req.url || '', `http://${req.headers.host}`);
  const roomId = url.searchParams.get('roomId') || 'default_room';
  const reconnectSessionId = url.searchParams.get('sessionId');
  const userId = url.searchParams.get('userId'); // Get userId for role assignment
  const displayName = url.searchParams.get('displayName'); // Get displayName for display

  console.log(`🏠 Connecting to room: ${roomId}${userId ? ` (userId: ${userId})` : ''}`);

  try {
    // Assign player (always succeeds, no spectator mode)
    const assignment = assignPlayer(
      ws, 
      roomId, 
      reconnectSessionId || undefined, 
      userId || undefined,
      displayName || undefined
    );
    const { role, sessionId, isReconnect } = assignment;
    
    if (isReconnect) {
      console.log(`✅ [${roomId}] Player reconnected: ${role} (session: ${sessionId})`);
    } else {
      console.log(`✅ [${roomId}] New player assigned: ${role} (session: ${sessionId})`);
    }

    const room = getOrCreateRoom(roomId);
    
    // Send PLAYER_ASSIGNED with sessionId and player names
    sendToClient(ws, {
      type: 'PLAYER_ASSIGNED',
      player: role,
      board: [...room.board],
      sessionId,
      oddPlayerName: room.oddPlayerName,
      evenPlayerName: room.evenPlayerName
    });
  } catch (error: any) {
    console.error(`❌ Failed to assign player:`, error.message);
    sendToClient(ws, {
      type: 'ERROR',
      message: error.message || 'Failed to join room'
    });
    ws.close(1008, error.message || 'Failed to join room');
    return;
  }

  // ============================================
  // Message Handler
  // ============================================

  ws.on('message', (data: Buffer) => {
    // Rate limiting check
    if (!checkRateLimit(ws)) {
      sendToClient(ws, {
        type: 'ERROR',
        message: 'Too many messages. Please slow down.'
      });
      return;
    }
    
    try {
      const message: ClientMessage = JSON.parse(data.toString());
      console.log('📨 Received:', message);

      switch (message.type) {
        case 'INCREMENT':
          handleIncrement(message, ws);
          break;

        case 'REQUEST_RESTART':
          handleRestart(ws);
          break;
        
        case 'CHAT':
          handleChat(message, ws);
          break;
        
        case 'LEAVE_MATCH':
          handleLeaveMatch(ws);
          break;

        default:
          console.warn('⚠️ Unknown message type:', message);
      }
    } catch (error) {
      console.error('❌ Error parsing message:', error);
      sendToClient(ws, {
        type: 'ERROR',
        message: 'Invalid message format'
      });
    }
  });

  // ============================================
  // Disconnect Handler
  // ============================================

  ws.on('close', () => {
    removePlayer(ws);
    cleanupRateLimit(ws);
  });

  // ============================================
  // Error Handler
  // ============================================

  ws.on('error', (error) => {
    console.error('❌ WebSocket error:', error);
  });
});

// ============================================
// Periodic Cleanup
// ============================================

setInterval(cleanupAllExpiredSessions, CLEANUP_INTERVAL);

// ============================================
// Graceful Shutdown
// ============================================

process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down WebSocket server...');
  wss.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down WebSocket server...');
  wss.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});
