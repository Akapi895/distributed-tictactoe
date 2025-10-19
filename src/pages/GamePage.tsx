import { useParams, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Board from '../components/Board';
import { setUserInGame } from '../firebase/realtime';
import { cleanupMatchDocuments } from '../firebase/match';

export default function GamePage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Handle leave match with proper disconnect
  const handleLeaveMatch = async () => {
    if (window.confirm('Are you sure you want to leave this match? Your opponent will be notified.')) {
      // 1. Disconnect WebSocket first
      if ((window as any).__gameDisconnect) {
        console.log('🔌 Disconnecting WebSocket before leaving...');
        (window as any).__gameDisconnect();
      }
      
      // 2. Clear session storage to prevent auto re-connect
      sessionStorage.removeItem(`tictactoe-session-${roomId}`);
      
      // 3. Cleanup Firestore documents (active_match, challenges)
      if (user && roomId) {
        await cleanupMatchDocuments(roomId, user.uid);
      }
      
      // 4. Update Firebase status
      if (user) {
        setUserInGame(user.uid, false);
      }
      
      // 5. Navigate to lobby after a short delay to ensure disconnect completes
      setTimeout(() => {
        navigate('/lobby');
      }, 100);
    }
  };

  useEffect(() => {
    // Redirect if not authenticated
    if (!user) {
      navigate('/login');
      return;
    }

    // Redirect if no room ID
    if (!roomId) {
      navigate('/lobby');
      return;
    }

    // Set user in-game status
    setUserInGame(user.uid, true, roomId);

    // Cleanup: Set user not in-game when leaving
    return () => {
      if (user && roomId) {
        setUserInGame(user.uid, false);
        // Cleanup match documents when component unmounts
        cleanupMatchDocuments(roomId, user.uid).catch(console.error);
      }
    };
  }, [user, roomId, navigate]);

  if (!user || !roomId) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-[#1E90FF] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <div className="text-white text-xl font-semibold">Loading game...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex flex-col">
      {/* Header with Back Button */}
      <div className="p-6 flex items-center justify-between border-b border-slate-700/50 backdrop-blur-sm">
        <button
          onClick={handleLeaveMatch}
          className="bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl 
            border border-slate-700 transition-all duration-200 flex items-center gap-2 font-semibold
            shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
        >
          <span>←</span>
          <span>Leave Match</span>
        </button>
        
        <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 shadow-lg">
          <span className="text-slate-400 text-sm">Room ID: </span>
          <span className="font-mono font-bold text-[#1E90FF]">{roomId.slice(0, 15)}...</span>
        </div>
      </div>

      {/* Game Board */}
      <div className="flex-1 flex items-center justify-center">
        <Board roomId={roomId} onDisconnect={() => {}} />
      </div>
    </div>
  );
}
