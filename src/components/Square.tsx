import React from 'react';

interface SquareProps {
  value: number;
  isPending?: boolean;
  isWinning?: boolean;
  isDisabled?: boolean;
  onClick: () => void;
}

const Square: React.FC<SquareProps> = ({ 
  value, 
  isPending = false, 
  isWinning = false,
  isDisabled = false,
  onClick 
}) => {
  // Determine color based on value (odd/even)
  const getSquareColor = () => {
    if (value === 0) {
      return isDisabled 
        ? 'bg-slate-700/30 cursor-not-allowed border-slate-600' 
        : 'bg-slate-700/50 hover:bg-slate-600/70 cursor-pointer border-slate-600 hover:border-[#1E90FF]/50';
    } else if (value % 2 === 0) {
      // Even - dodger blue
      return 'bg-gradient-to-br from-[#1E90FF] to-[#0066CC] border-[#1E90FF] cursor-default';
    } else {
      // Odd - sky blue
      return 'bg-gradient-to-br from-sky-500 to-blue-600 border-sky-400 cursor-default';
    }
  };

  // Winning square animation
  const winningClass = isWinning 
    ? 'ring-4 ring-amber-400 animate-pulse-slow !bg-gradient-to-br !from-amber-300 !to-yellow-400 scale-110' 
    : '';

  // Pending state
  const pendingClass = isPending 
    ? 'ring-2 ring-[#1E90FF] animate-pulse' 
    : '';

  return (
    <button
      onClick={onClick}
      disabled={isDisabled || value !== 0}
      className={`
        ${getSquareColor()}
        ${winningClass || pendingClass}
        w-24 h-24
        rounded-xl
        flex items-center justify-center
        text-3xl font-black
        transition-all duration-200
        border-2
        ${!isDisabled && value === 0 ? 'transform hover:scale-110 active:scale-95 shadow-lg hover:shadow-xl' : 'shadow-md'}
        focus:outline-none focus:ring-2 focus:ring-[#1E90FF]
      `}
    >
      {value !== 0 && (
        <span className={`
          transition-all duration-300 animate-scaleIn drop-shadow-lg
          ${value % 2 === 0 ? 'text-white' : 'text-white'}
        `}>
          {value % 2 === 0 ? 'O' : 'X'}
        </span>
      )}
    </button>
  );
};

export default Square;
