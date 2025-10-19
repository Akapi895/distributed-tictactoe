import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Square from './Square';
import Chat from './Chat';
import RematchCountdownModal from './RematchCountdownModal';
import { useWebSocket } from '../hooks/useWebSocket';
import { useAuth } from '../contexts/AuthContext';
import { cleanupMatchDocuments } from '../firebase/match';

interface BoardProps {
  roomId?: string;
  onDisconnect?: () => void;
}

const Board: React.FC<BoardProps> = ({ roomId, onDisconnect }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  // WebSocket connection
  const {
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
    sendIncrement,
    sendRestart,
    sendChat,
    sendLeaveMatch,
    disconnect,
  } = useWebSocket(roomId, user?.uid, user?.displayName || undefined);
  
  // Expose disconnect to parent
  useEffect(() => {
    if (onDisconnect && disconnect) {
      // Store disconnect function for parent component
      (window as any).__gameDisconnect = disconnect;
    }
    return () => {
      delete (window as any).__gameDisconnect;
    };
  }, [disconnect, onDisconnect]);

  // Local UI state
  const [chaosMode, setChaosMode] = useState<boolean>(false);
  const [pendingSquares, setPendingSquares] = useState<Set<number>>(new Set());
  const [showWinAnimation, setShowWinAnimation] = useState<boolean>(false);

  // Trigger win animation when game ends
  useEffect(() => {
    if (gameStatus === 'finished' && winner !== 'DRAW') {
      setShowWinAnimation(true);
      // Reset animation after it plays
      const timer = setTimeout(() => setShowWinAnimation(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [gameStatus, winner]);
  
  // Auto-navigate to lobby when opponent leaves or room deleted
  useEffect(() => {
    if (gameStatus === 'finished' && (gameOverReason === 'opponent_left' || gameOverReason === 'room_deleted')) {
      const message = gameOverReason === 'room_deleted' 
        ? 'Room no longer exists. Returning to lobby...'
        : 'Opponent left';
      const delay = gameOverReason === 'room_deleted' ? 1000 : 3000; // Faster redirect for deleted room
      
      const timer = setTimeout(() => {
        // Disconnect WebSocket before navigating
        if (disconnect) {
          console.log(`🔌 ${message}, disconnecting WebSocket...`);
          disconnect();
        }
        // Clear session storage
        if (roomId) {
          sessionStorage.removeItem(`tictactoe-session-${roomId}`);
        }
        navigate('/lobby');
      }, delay);
      return () => clearTimeout(timer);
    }
  }, [gameStatus, gameOverReason, navigate, disconnect, roomId]);

  const handleSquareClick = (index: number) => {
    console.log('🖱️ Click square:', index);
    console.log('👤 Player role:', playerRole);
    console.log('🎯 Current turn:', currentTurn);
    console.log('🎮 Game status:', gameStatus);
    console.log('🔌 Connection:', connectionStatus);
    
    // Don't allow clicks if game is over
    if (gameStatus === 'finished') {
      console.log('❌ Blocked: Game finished');
      return;
    }

    // Don't allow clicks if not connected
    if (connectionStatus !== 'Connected') {
      console.log('❌ Blocked: Not connected');
      return;
    }

    // Don't allow clicks if not your turn
    if (currentTurn !== playerRole) {
      console.log('❌ Blocked: Not your turn');
      return;
    }

    console.log('✅ Sending INCREMENT to server');
    // Mark as pending (optimistic UI)
    setPendingSquares(prev => new Set(prev).add(index));

    // Send INCREMENT to server
    sendIncrement(index);

    // Remove pending after 2 seconds (in case server doesn't respond)
    setTimeout(() => {
      setPendingSquares(prev => {
        const newPending = new Set(prev);
        newPending.delete(index);
        return newPending;
      });
    }, 2000);
  };

  // Check if it's my turn
  const isMyTurn = currentTurn === playerRole;

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'Connected':
        return 'bg-[#1E90FF]/20 text-blue-300 border-2 border-[#1E90FF]';
      case 'Disconnected':
        return 'bg-red-500/20 text-red-300 border-2 border-red-500';
      case 'Waiting for opponent...':
        return 'bg-amber-500/20 text-amber-300 border-2 border-amber-500';
      default:
        return 'bg-slate-700 text-slate-400 border-2 border-slate-600';
    }
  };

  const getPlayerRoleColor = () => {
    if (!playerRole) return 'bg-slate-700 text-slate-400 border-2 border-slate-600';
    return playerRole === 'ODD' 
      ? 'bg-sky-500/20 text-sky-300 border-2 border-sky-500' 
      : 'bg-[#1E90FF]/20 text-blue-300 border-2 border-[#1E90FF]';
  };

  return (
    <div className="flex gap-6 p-6 w-full max-w-[1600px] mx-auto">
      {/* Left Side - Game Board */}
      <div className="flex-1 flex flex-col items-center space-y-6">
        {/* Header Section */}
        <div className="w-full max-w-2xl space-y-4">
          {/* Connection & Turn Status */}
          <div className="flex items-center justify-between gap-4">
            {/* Connection Status */}
            <div className={`px-5 py-2.5 rounded-xl font-semibold transition-all duration-300 shadow-lg ${getConnectionStatusColor()}`}>
              <span className="mr-2 inline-block animate-pulse">●</span>
              {connectionStatus}
            </div>

            {/* Turn Indicator */}
            {gameStatus === 'playing' && (
              <div className={`
                px-6 py-2.5 rounded-xl font-bold transition-all duration-500 text-lg
                ${isMyTurn 
                  ? 'bg-gradient-to-r from-[#1E90FF] to-[#0066CC] text-white shadow-xl shadow-[#1E90FF]/30 scale-105 animate-pulse' 
                  : 'bg-slate-700 text-slate-400 border border-slate-600'}
              `}>
                {isMyTurn ? '🎯 Your Turn!' : `⏳ ${currentTurn}'s Turn`}
              </div>
            )}
          </div>

          {/* Player Role */}
          <div className="flex items-center justify-between">
            <div className={`px-5 py-2.5 rounded-xl font-bold transition-all duration-300 shadow-lg ${getPlayerRoleColor()}`}>
              You are: {playerRole || 'Not Assigned'}
            </div>
            
            <button
              onClick={() => setChaosMode(!chaosMode)}
              className={`
                px-4 py-2 rounded-xl font-semibold transition-all duration-300 shadow-md
                ${chaosMode 
                  ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white' 
                  : 'bg-slate-700 text-slate-300 border border-slate-600 hover:bg-slate-600'}
              `}
            >
              Chaos: {chaosMode ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-500/20 border-l-4 border-red-500 text-red-300 px-5 py-3 rounded-xl animate-shake backdrop-blur-sm">
              <span className="font-bold">⚠️ {error}</span>
            </div>
          )}
        </div>

        {/* 5x5 Grid */}
        <div className="grid grid-cols-5 gap-4 bg-slate-800/50 border border-slate-700 p-8 rounded-3xl shadow-2xl transition-all duration-300 backdrop-blur-sm">
          {board.map((value, index) => {
            const isWinningSquare = winningLine?.includes(index) || false;
            const isDisabled = !isMyTurn || gameStatus === 'finished';
            
            return (
              <Square
                key={index}
                value={value}
                isPending={pendingSquares.has(index)}
                isWinning={isWinningSquare && showWinAnimation}
                isDisabled={isDisabled}
                onClick={() => handleSquareClick(index)}
              />
            );
          })}
        </div>

        {/* Game Over Screen */}
        {gameStatus === 'finished' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 animate-fadeIn">
          <div className="bg-slate-800 border-2 border-slate-700 rounded-3xl shadow-2xl p-10 max-w-md w-full text-center transform animate-scaleIn mx-4">
            {/* Winner Announcement */}
            <div className="mb-8">
              {gameOverReason === 'room_deleted' ? (
                <>
                  <div className="text-7xl mb-4">⚠️</div>
                  <h2 className="text-4xl font-bold text-yellow-500 mb-2">Room Closed</h2>
                  <p className="text-slate-400">The game room no longer exists.</p>
                  <p className="text-slate-500 text-sm mt-2">Returning to lobby...</p>
                </>
              ) : winner === 'DRAW' ? (
                <>
                  <div className="text-7xl mb-4 animate-bounce">🤝</div>
                  <h2 className="text-4xl font-bold text-white mb-2">Draw!</h2>
                  <p className="text-slate-400">Well played by both</p>
                </>
              ) : (
                <>
                  <div className="text-7xl mb-4 animate-bounce">🎉</div>
                  <h2 className="text-4xl font-bold bg-gradient-to-r from-[#1E90FF] to-[#0066CC] bg-clip-text text-transparent mb-2">
                    {winnerName || winner} Wins!
                  </h2>
                  <p className="text-slate-400">
                    {winner === playerRole ? 'You won! 🏆' : 'Better luck next time'}
                  </p>
                </>
              )}
            </div>

            {/* Only show stats and rematch if not room_deleted */}
            {gameOverReason !== 'room_deleted' && (
              <>
                {/* Statistics */}
                <div className="bg-slate-700/50 border border-slate-600 rounded-xl p-5 mb-8">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-slate-400 text-sm mb-1">Your Role</div>
                      <div className="font-bold text-white text-lg">{playerRole}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-sm mb-1">Total Moves</div>
                      <div className="font-bold text-white text-lg">
                        {board.filter(v => v !== 0).length}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Play Again Button */}
                  <button
                    onClick={sendRestart}
                    className="bg-gradient-to-r from-[#1E90FF] to-[#0066CC]
                      text-white font-bold py-4 px-6 rounded-xl text-lg
                      transition-all duration-300 transform hover:scale-105 shadow-xl
                      hover:from-[#0080FF] hover:to-[#0055BB] hover:shadow-2xl"
                  >
                    🔄 Play Again
                  </button>
                  
                  {/* Leave Match Button */}
                  <button
                    onClick={async () => {
                      // Send leave match message to server
                      sendLeaveMatch();
                      
                      // Cleanup Firestore documents
                      if (user && roomId) {
                        await cleanupMatchDocuments(roomId, user.uid);
                      }
                      
                      // Navigate after small delay to allow cleanup to complete
                      setTimeout(() => {
                        navigate('/lobby');
                      }, 300);
                    }}
                    className="bg-gradient-to-r from-slate-600 to-slate-700
                      text-white font-bold py-4 px-6 rounded-xl text-lg
                      transition-all duration-300 transform hover:scale-105 shadow-xl
                      hover:from-slate-500 hover:to-slate-600 hover:shadow-2xl
                      border-2 border-slate-500"
                  >
                    🚪 Leave Match
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Right Side - Chat */}
      <div className="w-96">
        <Chat
          messages={chatMessages}
          onSend={sendChat}
          playerRole={playerRole}
        />
      </div>
      
      {/* Rematch Countdown Modal */}
      {rematchCountdown !== null && rematchCountdown > 0 && (
        <RematchCountdownModal countdown={rematchCountdown} />
      )}
    </div>
  );
};

export default Board;
