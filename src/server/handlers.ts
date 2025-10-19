import { WebSocket } from 'ws';
import type { ServerMessage, ClientMessage, IncrementMessage } from '../types/websocket';
import { checkWinCondition, checkDrawCondition } from './gameLogic';
import {
  getRoomByClient,
  updateBoard,
  setGameActive,
  switchTurn,
  resetBoard,
  rooms,
  type RoomState
} from './gameState';
import { sendToClient } from './rateLimit';
import { validateChatMessage } from './utils';

// ============================================
// Message Broadcasting (Room-specific)
// ============================================

export function broadcastToRoom(room: RoomState, message: ServerMessage): void {
  const messageStr = JSON.stringify(message);
  
  // Send to all players in room
  room.players.forEach((_, client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(messageStr);
    }
  });
}

// ============================================
// Message Handlers
// ============================================

export function handleIncrement(message: IncrementMessage, client: WebSocket): void {
  const room = getRoomByClient(client);
  if (!room) {
    sendToClient(client, {
      type: 'ERROR',
      message: 'Not in a valid room'
    });
    return;
  }

  const { square } = message;
  const playerRole = room.players.get(client);

  // Validate square index
  if (square < 0 || square > 24) {
    console.error(`❌ [${room.roomId}] Invalid square index: ${square}`);
    sendToClient(client, {
      type: 'ERROR',
      message: 'Invalid square index'
    });
    return;
  }

  // Check if game is still active
  if (!room.gameActive) {
    sendToClient(client, {
      type: 'ERROR',
      message: 'Game has ended. Please restart.'
    });
    return;
  }

  // Validate it's player's turn
  if (playerRole !== room.currentTurn) {
    console.log(`❌ [${room.roomId}] Not ${playerRole}'s turn (current: ${room.currentTurn})`);
    sendToClient(client, {
      type: 'ERROR',
      message: `Not your turn. Wait for ${room.currentTurn} player.`
    });
    return;
  }

  // Validate square is empty
  if (room.board[square] !== 0) {
    console.log(`❌ [${room.roomId}] Square ${square} already occupied (value: ${room.board[square]})`);
    sendToClient(client, {
      type: 'ERROR',
      message: 'Square already occupied'
    });
    return;
  }

  // Valid move - increment the square
  updateBoard(room, square);
  console.log(`✅ [${room.roomId}] Square ${square} incremented to ${room.board[square]} by ${playerRole}`);

  // Broadcast UPDATE to all clients in room
  broadcastToRoom(room, {
    type: 'UPDATE',
    square,
    value: room.board[square]
  });

  // Check for win condition
  const winResult = checkWinCondition(room.board);
  if (winResult) {
    console.log(`🏆 [${room.roomId}] ${winResult.winner} wins! Winning line: ${winResult.winningLine}`);
    setGameActive(room, false);
    
    const winnerName = winResult.winner === 'ODD' ? room.oddPlayerName : room.evenPlayerName;
    
    broadcastToRoom(room, {
      type: 'GAME_OVER',
      winner: winResult.winner,
      winningLine: winResult.winningLine,
      winnerName
    });
    return;
  }

  // Check for draw
  if (checkDrawCondition(room.board)) {
    console.log(`🤝 [${room.roomId}] Game ended in a draw!`);
    setGameActive(room, false);
    
    broadcastToRoom(room, {
      type: 'GAME_OVER',
      winner: 'DRAW'
    });
    return;
  }

  // Switch turn
  switchTurn(room);
}

export function handleRestart(client: WebSocket): void {
  const room = getRoomByClient(client);
  if (!room) {
    sendToClient(client, {
      type: 'ERROR',
      message: 'Not in a valid room'
    });
    return;
  }

  const playerRole = room.players.get(client);
  
  if (!playerRole) {
    sendToClient(client, {
      type: 'ERROR',
      message: 'Player role not found'
    });
    return;
  }
  
  console.log(`🔄 [${room.roomId}] Restart requested by ${playerRole}`);
  
  // Add player to restart requests
  room.restartRequests.add(playerRole);
  
  // Check if both players agreed
  if (room.restartRequests.has('ODD') && room.restartRequests.has('EVEN')) {
    console.log(`✅ [${room.roomId}] Both players agreed to restart - starting countdown`);
    
    // Clear restart requests for next time
    room.restartRequests.clear();
    
    // Start countdown
    let countdown = 3;
    
    // Send initial countdown
    broadcastToRoom(room, {
      type: 'REMATCH_COUNTDOWN',
      countdown
    });
    
    // Countdown timer
    const countdownInterval = setInterval(() => {
      countdown--;
      
      if (countdown > 0) {
        // Continue countdown
        broadcastToRoom(room, {
          type: 'REMATCH_COUNTDOWN',
          countdown
        });
      } else {
        // Stop countdown and reset board
        clearInterval(countdownInterval);
        
        resetBoard(room);
        
        // Broadcast updated board to all players in room
        room.players.forEach((role, playerClient) => {
          sendToClient(playerClient, {
            type: 'PLAYER_ASSIGNED',
            player: role,
            board: [...room.board],
            oddPlayerName: room.oddPlayerName,
            evenPlayerName: room.evenPlayerName
          });
        });
      }
    }, 1000); // 1 second intervals
  } else {
    // Notify requester that waiting for opponent
    sendToClient(client, {
      type: 'ERROR',
      message: 'Waiting for opponent to agree...'
    });
  }
}

export function handleChat(message: ClientMessage, client: WebSocket): void {
  if (message.type !== 'CHAT') return;

  const room = getRoomByClient(client);
  if (!room) {
    sendToClient(client, {
      type: 'ERROR',
      message: 'Not in a valid room'
    });
    return;
  }

  // Validate chat message
  const validation = validateChatMessage(message.message);
  if (!validation.valid) {
    sendToClient(client, {
      type: 'ERROR',
      message: validation.error || 'Invalid message'
    });
    return;
  }
  
  const playerRole = room.players.get(client);
  
  // Broadcast chat message to all in room
  const chatMessage: ServerMessage = {
    type: 'CHAT_MESSAGE',
    from: playerRole || null,
    message: message.message.trim(),
    timestamp: Date.now()
  };
  broadcastToRoom(room, chatMessage);
  console.log(`💬 [${room.roomId}] Chat from ${playerRole || 'Spectator'}: ${message.message}`);
}

export function handleLeaveMatch(client: WebSocket): void {
  const room = getRoomByClient(client);
  if (!room) {
    sendToClient(client, {
      type: 'ERROR',
      message: 'Not in a valid room'
    });
    return;
  }

  const playerRole = room.players.get(client);
  
  if (!playerRole) {
    console.log(`⚠️ [${room.roomId}] Leave match requested by non-player`);
    return;
  }
  
  console.log(`🚪 [${room.roomId}] ${playerRole} intentionally left the match`);
  
  // Get opponent info before cleanup
  const otherRole = playerRole === 'ODD' ? 'EVEN' : 'ODD';
  const otherPlayer = playerRole === 'ODD' ? room.evenPlayer : room.oddPlayer;
  
  // If game is active and there's an opponent, notify them
  if (room.gameActive && otherPlayer && otherPlayer.readyState === 1) {
    console.log(`📢 [${room.roomId}] Notifying ${otherRole} that opponent left`);
    
    const opponentName = playerRole === 'ODD' ? room.oddPlayerName : room.evenPlayerName;
    
    sendToClient(otherPlayer, {
      type: 'GAME_OVER',
      winner: otherRole,
      reason: 'opponent_left',
      message: `${opponentName || playerRole} left the match. You win!`,
      winnerName: playerRole === 'ODD' ? room.evenPlayerName : room.oddPlayerName
    });
    
    // Mark game as finished
    room.gameActive = false;
  }
  
  // Remove player from room
  room.players.delete(client);
  
  // Delete all sessions for this player (prevent reconnection after intentional leave)
  for (const [sessionId, session] of room.sessions) {
    if (session.socket === client) {
      room.sessions.delete(sessionId);
      console.log(`🗑️ [${room.roomId}] Deleted session ${sessionId} for leaving player`);
    }
  }
  
  // Clear player slot
  if (playerRole === 'ODD') {
    room.oddPlayer = null;
    room.oddPlayerName = null;
  } else {
    room.evenPlayer = null;
    room.evenPlayerName = null;
  }
  
  // Check if room should be deleted
  const hasActivePlayers = Array.from(room.sessions.values()).some(s => s.isActive);
  if (!hasActivePlayers || (!room.oddPlayer && !room.evenPlayer)) {
    console.log(`🗑️ [${room.roomId}] Deleting room after player left`);
    rooms.delete(room.roomId);
    
    // If there's still an opponent connected, notify them room is closing
    if (otherPlayer && otherPlayer.readyState === 1) {
      setTimeout(() => {
        sendToClient(otherPlayer, {
          type: 'GAME_OVER',
          winner: 'DRAW',
          reason: 'room_deleted',
          message: 'Match ended. Returning to lobby...'
        });
      }, 2000); // Small delay so they see the win message first
    }
  }
  
  // Close the leaving player's connection
  client.close(1000, 'Left match');
}
