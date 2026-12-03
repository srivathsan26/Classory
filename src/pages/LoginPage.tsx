import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { BrandMark, ClassoryLogo } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import type { UserProfile, UserRole } from '../shared/types';

type AuthMode = 'login' | 'signup' | 'bootstrap' | 'forgot';

interface LegalDocState {
  name: string;
  privacyPolicyText: string;
  termsOfServiceText: string;
  policyVersion: string;
}

export const LoginPage: React.FC = () => {
  const {
    allTenants,
    demoMode,
    login,
    loginWithGoogle,
    demoSwitch,
    bootstrapAdmin,
    signup,
    forgotPassword,
    resetPassword,
    verifyEmail,
  } = useAuth();
  const navigate = useNavigate();

  const [selectedTenantId, setSelectedTenantId] = useState<string>('tenant_st_marys');
  const [mode, setMode] = useState<AuthMode>('login');
  const [demoUsers, setDemoUsers] = useState<UserProfile[]>([]);

  // Sign-in fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Sign-up fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [classLabel, setClassLabel] = useState('Class 11');
  const [studentEmail, setStudentEmail] = useState('');

  // Bootstrap admin fields
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminRole, setAdminRole] = useState<'principal' | 'correspondent'>('principal');

  // Password reset & verification fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [showVerifyBox, setShowVerifyBox] = useState(false);

  // Legal modal
  const [legalDoc, setLegalDoc] = useState<LegalDocState | null>(null);
  const [showLegalModal, setShowLegalModal] = useState(false);

  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedTenant = useMemo(
    () => allTenants.find((t) => t.id === selectedTenantId) ?? allTenants[0] ?? null,
    [allTenants, selectedTenantId]
  );

  useEffect(() => {
    if (allTenants.length > 0 && !allTenants.some((t) => t.id === selectedTenantId)) {
      setSelectedTenantId(allTenants[0].id);
    }
  }, [allTenants, selectedTenantId]);

  useEffect(() => {
    if (!demoMode || !selectedTenant?.isDemo) {
      setDemoUsers([]);
      return;
    }
    let active = true;
    fetch(`/api/public/demo-users?tenantId=${encodeURIComponent(selectedTenant.id)}`)
      .then((r) => (r.ok ? r.json() : { users: [] }))
      .then((data) => {
        if (active) setDemoUsers(data.users ?? []);
      })
      .catch(() => {
        if (active) setDemoUsers([]);
      });
    return () => {
      active = false;
    };
  }, [demoMode, selectedTenant]);

  const openLegalModal = async () => {
    setError('');
    try {
      const res = await fetch(`/api/public/legal?tenantId=${encodeURIComponent(selectedTenantId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load school legal policies.');
      setLegalDoc(data);
      setShowLegalModal(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load legal policies.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await login(identifier, password, selectedTenantId);
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await signup({
        tenantId: selectedTenantId,
        name,
        email,
        phone,
        password: signupPassword,
        role,
        classLabel,
        studentEmail: role === 'parent' ? studentEmail : undefined,
      });
      if (res.verifyTokenPreview) {
        setStatusMsg(`Account created. Verification token issued: ${res.verifyTokenPreview}`);
      }
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await bootstrapAdmin({
        tenantId: selectedTenantId,
        name: adminName,
        email: adminEmail,
        phone: adminPhone,
        password: adminPassword,
        role: adminRole,
      });
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin initialization failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await forgotPassword(selectedTenantId, resetEmail);
      setStatusMsg(
        res.resetTokenPreview
          ? `${res.message} Token: ${res.resetTokenPreview}`
          : res.message
      );
      if (res.resetTokenPreview) {
        setResetToken(res.resetTokenPreview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await resetPassword(resetToken, newPassword);
      setStatusMsg(res.message);
      setMode('login');
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await verifyEmail(verifyTokenInput);
      setStatusMsg('Email verified! You can sign in now.');
      setVerifyTokenInput('');
      setShowVerifyBox(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setBusy(true);
    try {
      await loginWithGoogle(selectedTenantId);
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLaunch = async (userId: string) => {
    if (!selectedTenant) return;
    setError('');
    setBusy(true);
    try {
      await demoSwitch(userId, selectedTenant.id);
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch demo workspace.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--grey-50)] text-[var(--ink)] flex flex-col">
      <header className="border-b border-[var(--grey-border)] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
          <ClassoryLogo compact showTagline />
          <div className="flex items-center gap-4 text-xs font-semibold text-[var(--grey-text)]">
            <button
              type="button"
              onClick={openLegalModal}
              className="inline-flex items-center gap-1.5 hover:text-[var(--teal-900)] cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Privacy &amp; Terms</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left: School Tenant Workspace Selector & Governance Summary */}
          <section className="lg:col-span-5 classory-card p-6 sm:p-7 space-y-5">
            <div>
              <p className="eyebrow text-[var(--teal-900)]">School Campus Workspace</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight">Select your school</h1>
              <p className="mt-1.5 text-sm text-[var(--grey-text)]">
                Every school operates in an isolated workspace with its own subdomain, policies, and student records.
              </p>
            </div>

            <div>
              <label htmlFor="tenant-select" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                School tenant
              </label>
              <select
                id="tenant-select"
                value={selectedTenantId}
                onChange={(e) => {
                  setSelectedTenantId(e.target.value);
                  setError('');
                  setStatusMsg('');
                }}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[var(--teal-900)] focus:outline-none"
              >
                {allTenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.subdomain})
                  </option>
                ))}
              </select>
            </div>

            {selectedTenant && (
              <div className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-3">
                <BrandMark tenant={selectedTenant} />
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--grey-text)]">
                  <Building2 className="h-3.5 w-3.5 text-[var(--teal-900)]" />
                  <span>{selectedTenant.subdomain}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedTenant.plan === 'enterprise_premium' ? 'Enterprise Premium' : 'Enterprise Basic'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--grey-text)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--teal-500)] shrink-0" />
                  <span>
                    Policy v{selectedTenant.policyVersion ?? '2026.1'} · Minor privacy controls active
                  </span>
                </div>
              </div>
            )}

            {selectedTenant?.needsAdminSetup && (
              <div className="rounded-2xl border border-[var(--teal-500)]/40 bg-[var(--teal-50)] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--teal-900)]">
                  First-time School Setup Required
                </div>
                <p className="text-xs text-[var(--ink)]">
                  No principal or correspondent account has been created for{' '}
                  <strong>{selectedTenant.shortName}</strong> yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('bootstrap');
                    setError('');
                    setStatusMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Initialize school administrator
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Isolated Demo Sandbox ONLY when DEMO_MODE=true and demo tenant selected */}
            {demoMode && selectedTenant?.isDemo && demoUsers.length > 0 && (
              <div className="border-t border-[var(--grey-border)] pt-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--teal-900)]">
                  Isolated Demo Sandbox ({selectedTenant.subdomain})
                </div>
                {demoUsers.map((du) => (
                  <button
                    key={du.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleDemoLaunch(du.id)}
                    className="w-full flex items-center justify-between rounded-xl border border-[var(--grey-border)] bg-white px-3.5 py-2.5 text-left hover:border-[var(--teal-500)] cursor-pointer disabled:opacity-60"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink)]">{du.name}</div>
                      <div className="text-[11px] text-[var(--grey-text)] capitalize">
                        {du.role} · {du.classLabel}
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--teal-900)]" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Right: Authentication Forms */}
          <section className="lg:col-span-7 classory-card p-6 sm:p-8">
            <div className="mb-5">
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-[var(--grey-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--ink)] shadow-sm hover:bg-[var(--grey-50)] transition-colors disabled:opacity-60 cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 shrink-0" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
              </button>

              <div className="mt-4 flex items-center gap-3 text-[11px] font-medium text-[var(--grey-text)]">
                <div className="h-px flex-1 bg-[var(--grey-border)]" />
                <span>or use school credentials</span>
                <div className="h-px flex-1 bg-[var(--grey-border)]" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--grey-50)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'signup' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                }`}
              >
                Create account
              </button>
              {selectedTenant?.needsAdminSetup && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('bootstrap');
                    setError('');
                  }}
                  className={`flex-1 rounded-lg py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'bootstrap' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                  }`}
                >
                  Admin setup
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'forgot' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                }`}
              >
                Reset password
              </button>
            </div>

            {statusMsg && (
              <div role="status" className="mt-4 rounded-xl bg-[var(--teal-50)] px-3.5 py-2.5 text-xs font-medium text-[var(--teal-900)]">
                {statusMsg}
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 rounded-xl bg-[var(--red-50)] px-3.5 py-2.5 text-xs font-medium text-[var(--red)]">
                {error}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold">Sign in to {selectedTenant?.shortName ?? 'campus'}</h2>
                  <p className="text-xs text-[var(--grey-text)] mt-1">
                    Use your registered school email address or phone number.
                  </p>
                </div>

                <div>
                  <label htmlFor="login-identifier" className="block text-xs font-semibold mb-1">
                    Email or phone number
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@yourschool.in or +91 98421 00000"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="login-password" className="block text-xs font-semibold">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError('');
                      }}
                      className="text-[11px] font-semibold text-[var(--teal-900)] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  {busy ? 'Signing in…' : 'Sign in to school campus'}
                </button>

                <div className="pt-1 text-right">
                  <button
                    type="button"
                    onClick={() => setShowVerifyBox((v) => !v)}
                    className="text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--teal-900)] cursor-pointer"
                  >
                    Have an email verification token?
                  </button>
                </div>
              </form>
            )}

            {showVerifyBox && (
              <form onSubmit={handleVerifyEmailToken} className="mt-4 rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-3">
                <label htmlFor="verify-token-input" className="block text-xs font-semibold">
                  Verify email address with token
                </label>
                <div className="flex gap-2">
                  <input
                    id="verify-token-input"
                    type="text"
                    required
                    value={verifyTokenInput}
                    onChange={(e) => setVerifyTokenInput(e.target.value)}
                    placeholder="Paste verification token"
                    className="flex-1 rounded-xl border border-[var(--grey-border)] bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold">Join {selectedTenant?.shortName ?? 'your school'}</h2>
                  <p className="text-xs text-[var(--grey-text)] mt-1">
                    Register as a student, teacher, or parent on {selectedTenant?.subdomain ?? 'your school domain'}.
                  </p>
                </div>

                <div>
                  <label htmlFor="signup-name" className="block text-xs font-semibold mb-1">
                    Full name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya R"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signup-email" className="block text-xs font-semibold mb-1">
                      Email
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@yourschool.in"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-phone" className="block text-xs font-semibold mb-1">
                      Phone number
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98421 00001"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signup-role" className="block text-xs font-semibold mb-1">
                      Role
                    </label>
                    <select
                      id="signup-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-white px-3.5 py-2.5 text-sm"
                    >
                      <option value="student">Student</option>
                      <option value="teacher">Teacher</option>
                      <option value="parent">Parent</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="signup-class" className="block text-xs font-semibold mb-1">
                      Class / Department
                    </label>
                    <input
                      id="signup-class"
                      type="text"
                      value={classLabel}
                      onChange={(e) => setClassLabel(e.target.value)}
                      placeholder="Class 11"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {role === 'parent' && (
                  <div>
                    <label htmlFor="signup-student-email" className="block text-xs font-semibold mb-1">
                      Child&apos;s student email (optional link)
                    </label>
                    <input
                      id="signup-student-email"
                      type="email"
                      value={studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                      placeholder="student@yourschool.in"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="signup-password" className="block text-xs font-semibold mb-1">
                    Create password (min 8 characters)
                  </label>
                  <input
                    id="signup-password"
                    type="password"
                    required
                    minLength={8}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  {busy ? 'Creating account…' : 'Create school account'}
                </button>
              </form>
            )}

            {mode === 'bootstrap' && (
              <form onSubmit={handleBootstrapAdmin} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold">Initialize first school administrator</h2>
                  <p className="text-xs text-[var(--grey-text)] mt-1">
                    Creates the first principal or correspondent account for {selectedTenant?.name}. This endpoint locks permanently once an administrator exists.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="adm-name" className="block text-xs font-semibold mb-1">
                      Administrator name
                    </label>
                    <input
                      id="adm-name"
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Dr. Kavitha Raman"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-role" className="block text-xs font-semibold mb-1">
                      Leadership role
                    </label>
                    <select
                      id="adm-role"
                      value={adminRole}
                      onChange={(e) => setAdminRole(e.target.value as 'principal' | 'correspondent')}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-white px-3.5 py-2.5 text-sm"
                    >
                      <option value="principal">Principal</option>
                      <option value="correspondent">Correspondent / Trust Office</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="adm-email" className="block text-xs font-semibold mb-1">
                      Official email
                    </label>
                    <input
                      id="adm-email"
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="principal@yourschool.in"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-phone" className="block text-xs font-semibold mb-1">
                      Phone number
                    </label>
                    <input
                      id="adm-phone"
                      type="tel"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="+91 98421 00000"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="adm-password" className="block text-xs font-semibold mb-1">
                    Administrator password (min 8 characters)
                  </label>
                  <input
                    id="adm-password"
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {busy ? 'Initializing…' : 'Create school administrator'}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <div className="mt-6 space-y-6">
                <form onSubmit={handleForgotSubmit} className="space-y-3">
                  <div>
                    <h2 className="text-lg font-bold">Request password reset</h2>
                    <p className="text-xs text-[var(--grey-text)] mt-1">
                      Enter your school email to issue a single-use password reset token.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="forgot-email" className="block text-xs font-semibold mb-1">
                      School email
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@yourschool.in"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Send reset token
                  </button>
                </form>

                <form onSubmit={handleResetSubmit} className="border-t border-[var(--grey-border)] pt-5 space-y-3">
                  <h3 className="text-sm font-bold">Complete password reset</h3>
                  <div>
                    <label htmlFor="reset-token" className="block text-xs font-semibold mb-1">
                      Reset token
                    </label>
                    <input
                      id="reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste reset token"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-new-password" className="block text-xs font-semibold mb-1">
                      New password (min 8 characters)
                    </label>
                    <input
                      id="reset-new-password"
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-[var(--ink)] py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Update password &amp; sign out old sessions
                  </button>
                </form>
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-2 text-xs text-[var(--grey-text)]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--teal-500)] shrink-0" />
                <span>Single sign-on (SSO) ready · Tenant data isolated per school</span>
              </div>
              <button
                type="button"
                onClick={openLegalModal}
                className="font-semibold text-[var(--teal-900)] hover:underline shrink-0 cursor-pointer"
              >
                School Terms
              </button>
            </div>
          </section>
        </div>
      </main>

      {showLegalModal && legalDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="classory-card max-w-xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-900)]">
                  Policy Version {legalDoc.policyVersion}
                </div>
                <h2 id="legal-modal-title" className="text-lg font-bold">
                  {legalDoc.name} — Privacy &amp; Terms
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowLegalModal(false)}
                aria-label="Close legal dialog"
                className="rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--grey-50)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-[var(--grey-text)]">
              <div>
                <h3 className="text-sm font-bold text-[var(--ink)] mb-1">Privacy Policy</h3>
                <p className="whitespace-pre-line">{legalDoc.privacyPolicyText}</p>
              </div>
              <div className="border-t border-[var(--grey-border)] pt-3">
                <h3 className="text-sm font-bold text-[var(--ink)] mb-1">Terms of Service</h3>
                <p className="whitespace-pre-line">{legalDoc.termsOfServiceText}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
