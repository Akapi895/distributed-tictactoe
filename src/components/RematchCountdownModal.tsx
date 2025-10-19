import React from 'react';

interface RematchCountdownModalProps {
  countdown: number;
}

const RematchCountdownModal: React.FC<RematchCountdownModalProps> = ({ countdown }) => {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 border-2 border-[#1E90FF] rounded-2xl shadow-2xl max-w-md w-full p-8 text-center animate-fade-in">
        {/* Countdown Number */}
        <div className="text-9xl font-bold bg-gradient-to-r from-[#1E90FF] to-[#0066CC] bg-clip-text text-transparent mb-6 animate-pulse">
          {countdown}
        </div>
        
        {/* Message */}
        <h2 className="text-2xl font-bold text-white mb-2">
          Rematch Starting...
        </h2>
        <p className="text-slate-400">
          Get ready to play again!
        </p>
      </div>
    </div>
  );
};

export default RematchCountdownModal;
