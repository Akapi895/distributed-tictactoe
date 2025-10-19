import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  ServerMessage,
  ClientMessage,
  PlayerRole,
  WinnerType,
} from '../types/websocket';

type ConnectionStatus = 'Connected' | 'Disconnected' | 'Connecting' | 'Waiting for opponent...';

interface UseWebSocketReturn {
  // State
  board: number[];
  playerRole: PlayerRole;
  connectionStatus: ConnectionStatus;
  gameStatus: 'waiting' | 'playing' | 'finished';
  winner: WinnerType | null;
  winningLine: number[] | null;
  error: string | null;
  currentTurn: PlayerRole;
  chatMessages: Array<{ from: PlayerRole; message: string; timestamp: number }>;
  gameOverReason: 'win' | 'draw' | 'opponent_left' | 'room_deleted' | null;
  oddPlayerName: string | null;
  evenPlayerName: string | null;
  winnerName: string | null;
  rematchCountdown: number | null;
  
  // Actions
  sendIncrement: (square: number) => void;
  sendRestart: () => void;
  sendChat: (message: string) => void;
  sendLeaveMatch: () => void;
  connect: () => void;
  disconnect: () => void;
}

// Get WebSocket URL from environment variable or default to localhost
const WEBSOCKET_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080';
const SESSION_STORAGE_KEY = 'tictactoe_session_id';

export const useWebSocket = (roomId?: string, userId?: string, displayName?: string): UseWebSocketReturn => {
  // WebSocket ref
  const ws = useRef<WebSocket | null>(null);
  const reconnectTimeout = useRef<NodeJS.Timeout | null>(null);
  const sessionId = useRef<string | null>(null);

  // State
  const [board, setBoard] = useState<number[]>(Array(25).fill(0));
  const [playerRole, setPlayerRole] = useState<PlayerRole>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('Disconnected');
  const [gameStatus, setGameStatus] = useState<'waiting' | 'playing' | 'finished'>('waiting');
  const [winner, setWinner] = useState<WinnerType | null>(null);
  const [winningLine, setWinningLine] = useState<number[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentTurn, setCurrentTurn] = useState<PlayerRole>('ODD');
  const [chatMessages, setChatMessages] = useState<Array<{ from: PlayerRole; message: string; timestamp: number }>>([]);
  const [gameOverReason, setGameOverReason] = useState<'win' | 'draw' | 'opponent_left' | 'room_deleted' | null>(null);
  const [oddPlayerName, setOddPlayerName] = useState<string | null>(null);
  const [evenPlayerName, setEvenPlayerName] = useState<string | null>(null);
  const [winnerName, setWinnerName] = useState<string | null>(null);
  const [rematchCountdown, setRematchCountdown] = useState<number | null>(null);

  // Handle server messages
  const handleMessage = useCallback((message: ServerMessage) => {
    console.log('📨 Received message:', message);

    switch (message.type) {
      case 'PLAYER_ASSIGNED':
        setPlayerRole(message.player);
        setBoard([...message.board]);
        setGameStatus('playing');
        setError(null);
        setGameOverReason(null); // Clear any previous game over reason
        setWinner(null); // Clear previous winner
        setWinningLine(null); // Clear previous winning line
        setWinnerName(null); // Clear previous winner name
        setRematchCountdown(null); // Clear countdown
        
        // Store player names
        setOddPlayerName(message.oddPlayerName || null);
        setEvenPlayerName(message.evenPlayerName || null);
        
        // Save sessionId for reconnection
        if (message.sessionId) {
          sessionId.current = message.sessionId;
          sessionStorage.setItem(SESSION_STORAGE_KEY, message.sessionId);
        }
        
        // Set connected - game is ready to start
        setConnectionStatus('Connected');
        console.log(`✅ Assigned as ${message.player} player - Game ready!`);
        break;

      case 'UPDATE':
        setBoard(prev => {
          const newBoard = [...prev];
          newBoard[message.square] = message.value;
          return newBoard;
        });
        setGameStatus('playing');
        setConnectionStatus('Connected');
        
        // Toggle turn after each move
        setCurrentTurn(prev => prev === 'ODD' ? 'EVEN' : 'ODD');
        
        console.log(`🔄 Square ${message.square} updated to ${message.value}`);
        break;

      case 'GAME_OVER':
        setWinner(message.winner);
        setWinningLine(message.winningLine || null);
        setGameStatus('finished');
        setGameOverReason(message.reason || (message.winner === 'DRAW' ? 'draw' : 'win'));
        setWinnerName(message.winnerName || null);
        console.log(`🏁 Game Over! Winner: ${message.winner}${message.reason ? ` (${message.reason})` : ''}`);
        
        // Show custom message if provided
        if (message.message) {
          alert(message.message);
        }
        break;
      
      case 'CHAT_MESSAGE':
        setChatMessages(prev => [...prev, {
          from: message.from,
          message: message.message,
          timestamp: message.timestamp
        }]);
        console.log(`💬 Chat from ${message.from}: ${message.message}`);
        break;
      
      case 'REMATCH_COUNTDOWN':
        setRematchCountdown(message.countdown);
        console.log(`⏰ Rematch countdown: ${message.countdown}`);
        break;

      case 'ERROR':
        setError(message.message);
        console.error('❌ Server error:', message.message);
        
        // If error is about room/session not existing, clear sessionStorage and trigger navigation
        if (message.message.includes('no longer exists') || 
            message.message.includes('not found') ||
            message.message.includes('Room no longer exists')) {
          console.log('🧹 Room no longer exists - clearing session and triggering cleanup');
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          sessionId.current = null;
          
          // Set a special error state that GamePage can detect
          setGameOverReason('room_deleted');
          setGameStatus('finished');
        } else if (message.message.includes('room') || message.message.includes('session')) {
          // Other room/session errors - just clear storage
          console.log('🧹 Clearing session storage due to room/session error');
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          sessionId.current = null;
        }
        
        // Auto-clear error after 3 seconds
        setTimeout(() => setError(null), 3000);
        break;

      default:
        console.warn('⚠️ Unknown message type:', message);
    }
  }, []);

  // Connect to WebSocket
  const connect = useCallback(() => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      console.log('⚠️ Already connected');
      return;
    }

    console.log('🔌 Connecting to WebSocket server...');
    setConnectionStatus('Connecting');
    setError(null);

    try {
      // Build WebSocket URL with query parameters
      const savedSessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);
      const url = new URL(WEBSOCKET_URL);
      
      // Add roomId if provided
      if (roomId) {
        url.searchParams.set('roomId', roomId);
      }
      
      // Add userId if provided (for role assignment)
      if (userId) {
        url.searchParams.set('userId', userId);
      }
      
      // Add displayName if provided
      if (displayName) {
        url.searchParams.set('displayName', displayName);
      }
      
      // Add sessionId for reconnection
      if (savedSessionId) {
        url.searchParams.set('sessionId', savedSessionId);
        console.log('🔄 Attempting reconnection with session:', savedSessionId);
      }
      
      console.log('🔌 Connecting to:', url.toString());
      ws.current = new WebSocket(url.toString());

      ws.current.onopen = () => {
        console.log('✅ WebSocket connected');
        setConnectionStatus('Waiting for opponent...');
      };

      ws.current.onmessage = (event) => {
        try {
          const message: ServerMessage = JSON.parse(event.data);
          handleMessage(message);
        } catch (err) {
          console.error('❌ Failed to parse message:', err);
          setError('Invalid message format');
        }
      };

      ws.current.onerror = (event) => {
        console.error('❌ WebSocket error:', event);
        setError('Connection error');
        setConnectionStatus('Disconnected');
      };

      ws.current.onclose = (event) => {
        console.log('🔌 WebSocket disconnected', event.code, event.reason);
        setConnectionStatus('Disconnected');
        
        // Auto-reconnect after 3 seconds if not manually closed
        if (event.code !== 1000) {
          console.log('🔄 Attempting to reconnect in 3 seconds...');
          reconnectTimeout.current = setTimeout(() => {
            connect();
          }, 3000);
        }
      };
    } catch (err) {
      console.error('❌ Failed to create WebSocket:', err);
      setError('Failed to connect');
      setConnectionStatus('Disconnected');
    }
  }, [handleMessage, roomId]);

  // Disconnect from WebSocket
  const disconnect = useCallback(() => {
    if (reconnectTimeout.current) {
      clearTimeout(reconnectTimeout.current);
      reconnectTimeout.current = null;
    }

    if (ws.current) {
      console.log('🔌 Disconnecting...');
      ws.current.close(1000, 'User disconnected');
      ws.current = null;
    }

    setConnectionStatus('Disconnected');
    setPlayerRole(null);
    setGameStatus('waiting');
  }, []);

  // Send message to server
  const sendMessage = useCallback((message: ClientMessage) => {
    if (!ws.current || ws.current.readyState !== WebSocket.OPEN) {
      console.error('❌ WebSocket not connected');
      setError('Not connected to server');
      return;
    }

    try {
      ws.current.send(JSON.stringify(message));
      console.log('📤 Sent message:', message);
    } catch (err) {
      console.error('❌ Failed to send message:', err);
      setError('Failed to send message');
    }
  }, []);

  // Send INCREMENT message
  const sendIncrement = useCallback((square: number) => {
    if (gameStatus === 'finished') {
      setError('Game has ended. Please restart.');
      return;
    }

    sendMessage({
      type: 'INCREMENT',
      square,
    });
  }, [gameStatus, sendMessage]);

  // Send REQUEST_RESTART message
  const sendRestart = useCallback(() => {
    console.log('🔄 Requesting game restart...');
    
    sendMessage({
      type: 'REQUEST_RESTART',
    });

    // Reset local state (but keep gameStatus - server will set it via PLAYER_ASSIGNED)
    setWinner(null);
    setWinningLine(null);
    setError(null);
    setGameOverReason(null);
    setCurrentTurn('ODD'); // Reset to ODD player's turn
    // Note: Keep chat messages - don't clear on restart
    // Note: gameStatus will be set to 'playing' when receiving PLAYER_ASSIGNED
  }, [sendMessage]);
  
  // Send CHAT message
  const sendChat = useCallback((message: string) => {
    if (!message.trim()) return;
    
    sendMessage({
      type: 'CHAT',
      message: message.trim(),
    });
  }, [sendMessage]);
  
  // Send LEAVE_MATCH message
  const sendLeaveMatch = useCallback(() => {
    sendMessage({
      type: 'LEAVE_MATCH',
    });
    
    // Disconnect after sending leave message
    setTimeout(() => {
      disconnect();
    }, 100);
  }, [sendMessage, disconnect]);

  // Auto-connect on mount
  useEffect(() => {
    connect();

    // Cleanup on unmount
    return () => {
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current);
      }
      if (ws.current) {
        ws.current.close(1000, 'Component unmounted');
      }
    };
  }, [connect]);

  return {
    // State
    board,
    playerRole,
    connectionStatus,
    gameStatus,
    winner,
    winningLine,
    error,
    currentTurn,
    chatMessages,
    gameOverReason,
    oddPlayerName,
    evenPlayerName,
    winnerName,
    rematchCountdown,
    
    // Actions
    sendIncrement,
    sendRestart,
    sendChat,
    sendLeaveMatch,
    connect,
    disconnect,
  };
};
