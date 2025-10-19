import React, { useEffect, useState } from 'react';

interface MatchStartingModalProps {
  opponentName: string;
  opponentPhoto?: string | null;
  onComplete: () => void;
  onDecline?: () => void; // Optional callback to decline match
  acceptedAt?: number; // Timestamp when challenge was accepted (for sync)
}

const MatchStartingModal: React.FC<MatchStartingModalProps> = ({
  opponentName,
  opponentPhoto,
  onComplete,
  onDecline,
  acceptedAt,
}) => {
  const [countdown, setCountdown] = useState(3);
  const [isDeclined, setIsDeclined] = useState(false);

  useEffect(() => {
    if (isDeclined) return; // Don't continue countdown if declined
    
    // If acceptedAt is provided, calculate countdown based on elapsed time
    if (acceptedAt) {
      const elapsed = Math.floor((Date.now() - acceptedAt) / 1000);
      const remaining = Math.max(0, 3 - elapsed);
      setCountdown(remaining);
      
      if (remaining === 0) {
        onComplete();
        return;
      }
    }
    
    if (countdown === 0) {
      onComplete();
      return;
    }

    const timer = setTimeout(() => {
      setCountdown(countdown - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown, onComplete, isDeclined, acceptedAt]);

  const handleDecline = () => {
    setIsDeclined(true);
    if (onDecline) {
      onDecline();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 animate-fadeIn">
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-3xl p-8 max-w-md w-full mx-4 
        border-2 border-[#1E90FF] shadow-2xl shadow-[#1E90FF]/20 animate-scaleIn">
        
        {/* Title */}
        <div className="text-center mb-6">
          <h2 className="text-3xl font-bold text-white mb-2">Match Starting!</h2>
          <p className="text-slate-400">Get ready to play</p>
        </div>

        {/* Opponent Info */}
        <div className="bg-slate-700/50 rounded-2xl p-6 mb-6 border border-slate-600">
          <div className="flex items-center justify-center gap-4">
            {opponentPhoto && (
              <img
                src={opponentPhoto}
                alt={opponentName}
                className="w-16 h-16 rounded-full border-3 border-[#1E90FF]"
              />
            )}
            <div>
              <p className="text-slate-400 text-sm">VS</p>
              <p className="text-white font-bold text-xl">{opponentName}</p>
            </div>
          </div>
        </div>

        {/* Countdown */}
        <div className="text-center">
          <div className="text-8xl font-bold text-[#1E90FF] animate-pulse mb-2">
            {countdown}
          </div>
          <p className="text-slate-400 text-sm">Starting in...</p>
        </div>

        {/* Game Rules */}
        <div className="mt-6 bg-slate-700/30 rounded-xl p-4 border border-slate-600">
          <p className="text-slate-300 text-sm text-center">
            <span className="font-bold text-[#1E90FF]">First player (X)</span> goes first!
            <br />
            <span className="text-slate-400 text-xs">Roles will swap on rematch</span>
          </p>
        </div>

        {/* Decline Button */}
        {onDecline && (
          <button
            onClick={handleDecline}
            disabled={isDeclined}
            className="w-full mt-4 bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-xl
              transition-all duration-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed
              border border-slate-600 hover:border-slate-500"
          >
            {isDeclined ? 'Declined' : 'Decline Match'}
          </button>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        
        @keyframes scaleIn {
          from { 
            opacity: 0;
            transform: scale(0.9);
          }
          to { 
            opacity: 1;
            transform: scale(1);
          }
        }
        
        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }
        
        .animate-scaleIn {
          animation: scaleIn 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default MatchStartingModal;
