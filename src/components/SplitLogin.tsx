import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail } from 'lucide-react';
import { ClassoryLogo } from './BrandMark';
import type { TenantBranding } from '../shared/types';

interface SplitLoginProps {
  schoolContext: TenantBranding | null;
  identifier: string;
  password: string;
  manualSchoolDomain: string;
  busy: boolean;
  error: string;
  statusMsg: string;
  onIdentifierChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onManualSchoolDomainChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onGoogle: () => void;
  onForgot: () => void;
  onSignUp: () => void;
  onRegisterSchool: () => void;
  footerSlot?: React.ReactNode;
}

const GoogleIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
  </svg>
);

const MicrosoftIcon: React.FC = () => (
  <svg viewBox="0 0 21 21" className="h-4 w-4 shrink-0" aria-hidden="true">
    <rect x="1" y="1" width="9" height="9" fill="#F25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
    <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
    <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
  </svg>
);

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

/**
 * Split-screen sign-in. Layout follows the reference recording (frames 0021 and 0177):
 * form on the left, brand panel on the right. A school-specific host shows the school's own
 * identity on the right instead of the platform marketing panel.
 */
export const SplitLogin: React.FC<SplitLoginProps> = ({
  schoolContext,
  identifier,
  password,
  manualSchoolDomain,
  busy,
  error,
  statusMsg,
  onIdentifierChange,
  onPasswordChange,
  onManualSchoolDomainChange,
  onSubmit,
  onGoogle,
  onForgot,
  onSignUp,
  onRegisterSchool,
  footerSlot,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !busy;
  const allowSignUp = schoolContext ? schoolContext.allowSelfSignup : true;

  return (
    <div className="min-h-screen bg-white text-slate-900 lg:grid lg:grid-cols-2" data-testid="split-login">
      {/* Left: form */}
      <div className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-[348px]">
          {schoolContext && (
            <div className="mb-8 flex items-center justify-center gap-2.5">
              {schoolContext.logoUrl ? (
                <img src={schoolContext.logoUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />
              ) : (
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-bold text-white"
                  style={{ backgroundColor: schoolContext.primaryColor || '#1A6560' }}
                >
                  {initialsOf(schoolContext.shortName || schoolContext.name)}
                </span>
              )}
              <span className="text-sm font-semibold">{schoolContext.shortName || schoolContext.name}</span>
            </div>
          )}

          <h1 className="text-center text-[26px] font-semibold tracking-tight">Smart brain logged in.</h1>
          <p className="mt-2 text-center text-[13px] text-slate-500">AI powered Learning management system</p>

          <div className="mt-9 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onGoogle}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-sm transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <GoogleIcon />
              Google
            </button>
            <button
              type="button"
              disabled
              title="Microsoft sign-in is not available yet"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-3 text-sm font-medium opacity-50 shadow-sm cursor-not-allowed"
            >
              <MicrosoftIcon />
              Microsoft
            </button>
          </div>

          <div className="my-5 flex items-center gap-3 text-[12px] text-slate-500">
            <div className="h-px flex-1 bg-slate-200" />
            <span>Continue with your e-mail address</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={onSubmit} className="space-y-3.5" noValidate>
            <label className="relative block">
              <span className="sr-only">Email or phone number</span>
              <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => onIdentifierChange(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-full border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm placeholder:text-slate-400 focus:border-[#4AA494] focus:outline-none focus:ring-2 focus:ring-[#4AA494]/20"
              />
            </label>

            <label className="relative block">
              <span className="sr-only">Password</span>
              <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder="Password"
                className="w-full rounded-full border border-slate-200 bg-white py-3 pl-11 pr-11 text-sm placeholder:text-slate-400 focus:border-[#4AA494] focus:outline-none focus:ring-2 focus:ring-[#4AA494]/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </label>

            {!schoolContext && (
              <input
                id="login-school-domain"
                type="text"
                value={manualSchoolDomain}
                onChange={(e) => onManualSchoolDomainChange(e.target.value)}
                placeholder="School web address (optional)"
                aria-label="School web address (optional)"
                className="w-full rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs placeholder:text-slate-400 focus:border-[#4AA494] focus:outline-none focus:ring-2 focus:ring-[#4AA494]/20"
              />
            )}

            <div className="text-right">
              <button
                type="button"
                onClick={onForgot}
                className="text-[13px] font-medium text-[#4AA494] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </p>
            )}
            {statusMsg && !error && (
              <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                {statusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full rounded-full bg-[#4AA494] py-3 text-sm font-semibold text-white transition enabled:hover:bg-[#3d9082] disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy ? 'Signing in…' : 'Login Now'}
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-slate-500">
            {allowSignUp ? (
              <>
                Don&apos;t have an account?{' '}
                <button type="button" onClick={onSignUp} className="font-semibold text-[#4AA494] hover:underline cursor-pointer">
                  Sign up
                </button>
              </>
            ) : (
              <>Accounts are issued by your school.</>
            )}
          </p>
          {!schoolContext && (
            <p className="mt-2 text-center text-[13px] text-slate-500">
              Setting up a school?{' '}
              <button type="button" onClick={onRegisterSchool} className="font-semibold text-[#4AA494] hover:underline cursor-pointer">
                Register your school
              </button>
            </p>
          )}

          {footerSlot}

          {!(schoolContext && schoolContext.hideClassoryBranding) && (
            <div className="mt-6 flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-600 shadow-sm">
                Powered by <ClassoryLogo compact showTagline={false} className="[&_span]:text-xs" />
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Right: brand panel */}
      <aside
        className="relative hidden overflow-hidden text-white lg:flex lg:items-center lg:justify-center"
        style={{
          background: schoolContext
            ? 'radial-gradient(120% 90% at 50% 40%, #2a2d2e 0%, #0e0f10 70%)'
            : 'radial-gradient(90% 70% at 85% 10%, #4f8f84 0%, rgba(79,143,132,0) 60%), radial-gradient(80% 60% at 20% 100%, #3f7a70 0%, rgba(63,122,112,0) 60%), #2c5a53',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden="true"
        />

        {schoolContext ? (
          <div className="relative flex flex-col items-center gap-5 px-10 text-center">
            {schoolContext.logoUrl ? (
              <img src={schoolContext.logoUrl} alt="" className="h-28 w-28 rounded-3xl object-cover shadow-2xl" />
            ) : (
              <span
                className="flex h-28 w-28 items-center justify-center rounded-3xl text-4xl font-bold shadow-2xl"
                style={{ backgroundColor: '#ffffff', color: '#111' }}
              >
                {initialsOf(schoolContext.shortName || schoolContext.name)}
              </span>
            )}
            <p className="text-xl font-semibold">{schoolContext.name}</p>
          </div>
        ) : (
          <div className="relative w-full max-w-[470px] px-10">
            <div className="[&_span_span]:!text-emerald-300">
              <ClassoryLogo dark showTagline={false} />
            </div>
            <span className="mt-6 flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Welcome back
            </span>
            <h2 className="mt-5 text-[40px] font-semibold leading-[1.12] tracking-tight">
              One Classroom,
              <br />
              Millions of Stories.
            </h2>
            <p className="mt-5 text-[15px] leading-relaxed text-white/80">
              The school workspace for daily practice, auto-checked tests and an AI tutor that explains, unified in one place.
            </p>
            <p className="mt-6 text-base font-semibold">Your school. Your domain. Your rules.</p>
            <ul className="mt-5 space-y-2.5 text-sm text-white/85">
              <li className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">Monk AI tutor for every student</li>
              <li className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">Tests checked automatically, reviewed by teachers</li>
              <li className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">Weekly progress for every class</li>
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
};
