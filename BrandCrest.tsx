import React from 'react';

interface BrandCrestProps {
  size?: 'sm' | 'lg';
  subtitle?: string;
}

export const BrandCrest: React.FC<BrandCrestProps> = ({
  size = 'sm',
  subtitle,
}) => {
  const isLarge = size === 'lg';
  const outerDim = isLarge ? 132 : 52;
  const innerInset = isLarge ? 10 : 4;

  return (
    <div
      className={`group flex ${
        isLarge
          ? 'flex-col items-center text-center gap-4 brand-enter'
          : 'items-center gap-3.5'
      }`}
    >
      <div
        className={`relative flex items-center justify-center shrink-0 select-none ${
          isLarge ? 'crest-float' : ''
        }`}
        style={{ width: outerDim, height: outerDim }}
      >
        {/* Ambient Pulsing Royal Gold & Blue Halo */}
        <div
          aria-hidden="true"
          className="logo-aura pointer-events-none absolute -inset-1.5 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(247, 220, 121, 0.42) 0%, rgba(37, 99, 235, 0.25) 52%, transparent 74%)',
            filter: isLarge ? 'blur(10px)' : 'blur(5px)',
          }}
        />

        {/* Rotating Precision Gold Orbital Rings */}
        <svg
          width={outerDim}
          height={outerDim}
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            <linearGradient id="rtpiGoldOrbit" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF6CC" />
              <stop offset="35%" stopColor="#F7DC79" />
              <stop offset="72%" stopColor="#D4AF37" />
              <stop offset="100%" stopColor="#946B0D" />
            </linearGradient>
          </defs>

          <g className="crest-orbit">
            <circle
              cx="50"
              cy="50"
              r="48"
              stroke="url(#rtpiGoldOrbit)"
              strokeWidth={isLarge ? '1.35' : '1.7'}
              strokeDasharray="18 7 4 7"
              strokeOpacity="0.9"
            />
            <circle cx="50" cy="2" r={isLarge ? '2.3' : '2.7'} fill="#FFF3B8" />
            <circle cx="50" cy="98" r={isLarge ? '1.8' : '2.2'} fill="#D4AF37" opacity="0.85" />
          </g>

          {isLarge && (
            <g className="crest-orbit-reverse">
              <circle
                cx="50"
                cy="50"
                r="43.8"
                stroke="#F5C451"
                strokeWidth="0.9"
                strokeDasharray="3 5"
                strokeOpacity="0.65"
              />
            </g>
          )}
        </svg>

        {/* Circular Clipped User Emblem + Diagonal Specular Light Sweep */}
        <div
          className="relative rounded-full overflow-hidden ring-2 ring-amber-300/80 shadow-[0_8px_26px_rgba(212,175,55,0.38)] bg-[#060d24] transition-transform duration-300 ease-out group-hover:scale-105"
          style={{
            width: outerDim - innerInset * 2,
            height: outerDim - innerInset * 2,
          }}
        >
          <img
            src="/assets/aistudio/rahul__ae4ab253.png"
            alt="Rahul Sen AI Tally Accountant Logo"
            className="w-full h-full object-cover rounded-full scale-[1.035] select-none"
            draggable={false}
          />
          <div
            aria-hidden="true"
            className="crest-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/2"
            style={{
              background:
                'linear-gradient(105deg, transparent 0%, rgba(255,250,220,0.48) 50%, transparent 100%)',
            }}
          />
        </div>
      </div>

      <div className={isLarge ? 'space-y-1.5' : 'min-w-0'}>
        <h1
          className={`font-display font-bold tracking-tight shimmer-title leading-tight ${
            isLarge ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl whitespace-nowrap'
          }`}
          style={{ textWrap: 'balance' }}
        >
          Rahul Tally Prime Invoice
        </h1>
        {subtitle && (
          <p
            className={`${
              isLarge ? 'text-xs sm:text-sm text-indigo-200/85' : 'text-xs text-indigo-100/85 truncate'
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};
