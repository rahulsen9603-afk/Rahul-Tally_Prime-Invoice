import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  User,
} from 'lucide-react';
import { BrandCrest } from './BrandCrest';
import { AuthMode, verifyLogin } from '../utils/security';

interface LoginGateProps {
  onAuthenticated: (
    mode: Exclude<AuthMode, 'locked'>,
    ownerToken?: string,
    autoLockMinutes?: number
  ) => void;
  lockReason?: string;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

export const LoginGate: React.FC<LoginGateProps> = ({
  onAuthenticated,
  lockReason,
}) => {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const lockoutUntilRef = useRef<number>(0);

  // Silent Shift modifier tracking (zero visible hint to onlookers)
  const shiftHeldRef = useRef(false);
  const submitShiftRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = false;
    };
    const onBlur = () => {
      shiftHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = Math.ceil((lockoutUntilRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        lockoutUntilRef.current = 0;
        setLockoutSeconds(0);
        setFailedAttempts(0);
        setErrorMsg('');
      } else {
        setLockoutSeconds(remaining);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;

    const shiftActive = submitShiftRef.current || shiftHeldRef.current;
    submitShiftRef.current = false;

    setErrorMsg('');
    if (!userId.trim() || !password) {
      setErrorMsg('Please enter both User ID and Password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await verifyLogin(userId, password, shiftActive);
      if (result.status === 'invalid') {
        const nextCount = failedAttempts + 1;
        setFailedAttempts(nextCount);
        if (nextCount >= MAX_FAILED_ATTEMPTS) {
          lockoutUntilRef.current = Date.now() + LOCKOUT_DURATION_MS;
          setLockoutSeconds(Math.ceil(LOCKOUT_DURATION_MS / 1000));
          setErrorMsg('Too many invalid sign-in attempts. Access temporarily paused.');
        } else {
          const left = MAX_FAILED_ATTEMPTS - nextCount;
          setErrorMsg(
            `Invalid User ID or Password (${left} attempt${left === 1 ? '' : 's'} remaining).`
          );
        }
        return;
      }

      setFailedAttempts(0);
      if (result.status === 'owner' && result.ownerToken) {
        onAuthenticated('owner', result.ownerToken, result.autoLockMinutes ?? 15);
      } else {
        onAuthenticated('demo');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLockedOut = lockoutSeconds > 0;

  return (
    <div
      className="relative min-h-screen w-full flex items-center justify-center p-6 overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 16%, rgba(212, 175, 55, 0.16) 0%, rgba(16, 29, 68, 0.96) 44%, #060b1c 100%)',
      }}
    >
      {/* Subtle Architectural Ledger Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(212,175,55,0.11) 1px, transparent 1px), linear-gradient(to bottom, rgba(212,175,55,0.11) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative z-10 w-full max-w-[440px] animate-fade-up">
        <div className="mb-7">
          <BrandCrest
            size="lg"
            subtitle="Executive Tally Prime Tax Invoice & Bulk ZIP Suite"
          />
        </div>

        <div className="rounded-2xl bg-[#0c1532]/92 backdrop-blur-xl border border-amber-300/25 shadow-[0_28px_70px_rgba(0,0,0,0.62)] p-7 text-slate-100">
          <div className="flex items-center justify-between mb-5 pb-4 border-b border-white/10">
            <div>
              <h2 className="font-display text-base font-semibold text-white tracking-tight">
                Workspace Sign In
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Offline GST Billing · Secure Local Session
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-400/12 border border-amber-300/25 flex items-center justify-center text-amber-300 shrink-0 shadow-inner">
              <Lock className="w-4 h-4" strokeWidth={1.8} />
            </div>
          </div>

          {lockReason && !errorMsg && !isLockedOut && (
            <div className="mb-4 rounded-xl bg-amber-950/50 border border-amber-400/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{lockReason}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                submitShiftRef.current = e.shiftKey || shiftHeldRef.current;
              }
            }}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="loginUserId"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                User ID
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="loginUserId"
                  type="text"
                  autoComplete="username"
                  disabled={isLockedOut}
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="Enter User ID"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#070e23] border border-slate-700/85 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400/75 focus:ring-2 focus:ring-amber-400/20 studio-transition disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="loginPassword"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="loginPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isLockedOut}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#070e23] border border-slate-700/85 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400/75 focus:ring-2 focus:ring-amber-400/20 studio-transition disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-white/5 studio-transition cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            {(errorMsg || isLockedOut) && (
              <div className="rounded-xl bg-red-950/75 border border-red-500/45 px-3.5 py-2.5 text-xs text-red-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-300 shrink-0" />
                <span>
                  {isLockedOut
                    ? `Too many failed attempts. Please wait ${lockoutSeconds}s before trying again.`
                    : errorMsg}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isLockedOut}
              onClick={(e) => {
                submitShiftRef.current = e.shiftKey || shiftHeldRef.current;
              }}
              className="w-full mt-2 py-2.5 px-4 rounded-xl font-display font-semibold text-sm text-[#080f24] bg-gradient-to-r from-[#fae28a] via-[#e7be47] to-[#d4af37] hover:brightness-105 active:scale-[0.99] studio-transition flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(212,175,55,0.3)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>
                {isLockedOut
                  ? `Locked (${lockoutSeconds}s)`
                  : isSubmitting
                    ? 'Verifying...'
                    : 'Access Billing Studio'}
              </span>
              {!isLockedOut && <ArrowRight className="w-4 h-4" strokeWidth={2} />}
            </button>
          </form>

          <div className="mt-5 pt-3.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400 gap-2">
            <span>Offline Encrypted Engine</span>
            <a
              href="/Rahul_Tally_Prime_Invoice.html"
              download="Rahul_Tally_Prime_Invoice.html"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300/30 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 font-medium studio-transition whitespace-nowrap no-underline"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Download HTML</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
