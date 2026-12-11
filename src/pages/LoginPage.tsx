import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  FileText,
  GraduationCap,
  KeyRound,
  Lock,
  Moon,
  Palette,
  School,
  ShieldCheck,
  Sun,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BrandMark, ClassoryLogo } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  BOARD_OPTIONS,
  deriveShortName,
  normalizeSchoolSubdomain,
  type BoardAffiliation,
} from '../shared/schoolRegistration';
import type { PlanTier, UserRole } from '../shared/types';

type AuthMode = 'register-school' | 'login' | 'signup' | 'bootstrap' | 'forgot';

interface LegalDocState {
  name: string;
  privacyPolicyText: string;
  termsOfServiceText: string;
  policyVersion: string;
}

export const LoginPage: React.FC = () => {
  const {
    schoolContext,
    registerSchool,
    login,
    loginWithGoogle,
    bootstrapAdmin,
    signup,
    forgotPassword,
    resetPassword,
    verifyEmail,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  // Default to full School Registration onboarding unless visiting a resolved single-school domain (?school= or custom host)
  const [mode, setMode] = useState<AuthMode>(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('mode') === 'login') return 'login';
    if (q.get('school')) return 'login';
    return schoolContext ? 'login' : 'register-school';
  });

  // School registration fields (shown first on root onboarding)
  const [schoolName, setSchoolName] = useState('');
  const [shortName, setShortName] = useState('');
  const [shortNameTouched, setShortNameTouched] = useState(false);
  const [subdomainInput, setSubdomainInput] = useState('');
  const [subdomainTouched, setSubdomainTouched] = useState(false);
  const [board, setBoard] = useState<BoardAffiliation>('CBSE');
  const [cityAddress, setCityAddress] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [officialPhone, setOfficialPhone] = useState('');
  const [plan, setPlan] = useState<PlanTier>('enterprise_premium');
  const [primaryColor, setPrimaryColor] = useState('#1A6560');
  const [logoUrl, setLogoUrl] = useState('');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [codeLoopEnabled, setCodeLoopEnabled] = useState(true);
  const [allowSelfSignup, setAllowSelfSignup] = useState(true);

  // Administrator fields inside School Registration
  const [regAdminName, setRegAdminName] = useState('');
  const [regAdminRole, setRegAdminRole] = useState<'principal' | 'correspondent'>('principal');
  const [regAdminEmail, setRegAdminEmail] = useState('');
  const [regAdminPhone, setRegAdminPhone] = useState('');
  const [regAdminPassword, setRegAdminPassword] = useState('');

  // Sign-in fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [manualSchoolDomain, setManualSchoolDomain] = useState('');
  const [showDomainInput, setShowDomainInput] = useState(false);

  // Join existing school fields
  const [joinSchoolDomain, setJoinSchoolDomain] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [classLabel, setClassLabel] = useState('Class 11');
  const [studentEmail, setStudentEmail] = useState('');

  // Bootstrap admin fields (when an adminless single school host is opened)
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminRole, setAdminRole] = useState<'principal' | 'correspondent'>('principal');

  // Password reset & verification fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetSchoolDomain, setResetSchoolDomain] = useState('');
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

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('school') && schoolContext && mode === 'register-school') {
      setMode('login');
    }
  }, [schoolContext, location.search]);

  const handleSchoolNameChange = (value: string) => {
    setSchoolName(value);
    if (!shortNameTouched) {
      setShortName(deriveShortName(value));
    }
    if (!subdomainTouched) {
      setSubdomainInput(normalizeSchoolSubdomain(value));
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 320 * 1024) {
      setError('School logo file must be under 320 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const openLegalModal = async () => {
    if (!schoolContext) {
      setLegalDoc({
        name: 'Classory School Platform',
        policyVersion: '2026.1',
        privacyPolicyText:
          'Each registered school operates as an isolated single-school campus workspace. Student academic records, practice completions, exam responses, and optional proctoring metadata are scoped strictly to that school, never sold to advertisers, and remain exportable or erasable by school administrators and linked parents.',
        termsOfServiceText:
          'School administrators manage access for teachers, students, and parents inside their independent school portal. Scheduled exams enforce configured academic integrity controls and optional proctoring requires explicit school and parent consent.',
      });
      setShowLegalModal(true);
      return;
    }

    setError('');
    try {
      const res = await fetch(`/api/public/legal?tenantId=${encodeURIComponent(schoolContext.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load school legal policies.');
      setLegalDoc(data);
      setShowLegalModal(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load legal policies.');
    }
  };

  const handleRegisterSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await registerSchool({
        schoolName,
        shortName: shortName || deriveShortName(schoolName),
        subdomain: subdomainInput || normalizeSchoolSubdomain(schoolName),
        board,
        cityAddress,
        officialEmail: officialEmail || regAdminEmail,
        officialPhone: officialPhone || regAdminPhone,
        plan,
        primaryColor,
        logoUrl,
        aiEnabled,
        allowSelfSignup,
        codeLoopEnabled,
        adminName: regAdminName,
        adminRole: regAdminRole,
        adminEmail: regAdminEmail,
        adminPhone: regAdminPhone,
        adminPassword: regAdminPassword,
      });
      navigate('/app/directory?welcome=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'School registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await login(
        identifier,
        password,
        schoolContext?.id,
        !schoolContext && manualSchoolDomain.trim() ? manualSchoolDomain.trim() : undefined
      );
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
        tenantId: schoolContext?.id,
        schoolSubdomain: !schoolContext ? joinSchoolDomain.trim() : undefined,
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
    if (!schoolContext) return;
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await bootstrapAdmin({
        tenantId: schoolContext.id,
        name: adminName,
        email: adminEmail,
        phone: adminPhone,
        password: adminPassword,
        role: adminRole,
      });
      navigate('/app/directory?welcome=1');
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
      const res = await forgotPassword({
        email: resetEmail,
        tenantId: schoolContext?.id,
        schoolSubdomain: !schoolContext && resetSchoolDomain.trim() ? resetSchoolDomain.trim() : undefined,
      });
      setStatusMsg(res.resetTokenPreview ? `${res.message} Token: ${res.resetTokenPreview}` : res.message);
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
      await loginWithGoogle(
        schoolContext?.id,
        !schoolContext && manualSchoolDomain.trim() ? manualSchoolDomain.trim() : undefined
      );
      navigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink)] flex flex-col">
      <header className="border-b border-[var(--grey-border)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          {schoolContext ? <BrandMark tenant={schoolContext} compact /> : <ClassoryLogo compact showTagline />}
          <div className="flex items-center gap-3 sm:gap-4 text-xs font-semibold text-[var(--grey-text)]">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register-school' : 'login');
                setError('');
              }}
              className="hover:text-[var(--teal-ink)] whitespace-nowrap cursor-pointer"
            >
              {mode === 'login' ? 'Register a new school' : 'Sign in to school'}
            </button>
            <button
              type="button"
              onClick={openLegalModal}
              className="inline-flex items-center gap-1.5 hover:text-[var(--teal-ink)] whitespace-nowrap cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Privacy &amp; Terms</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="login-theme-toggle"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="classory-btn flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-[var(--coral)]" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-7 sm:py-10">
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start">
          {/* Left Column: Either Single Resolved School Identity OR Independent School Onboarding Steps */}
          <section className="lg:col-span-5 classory-card p-6 sm:p-7 space-y-5">
            {schoolContext && mode !== 'register-school' ? (
              <>
                <div>
                  <p className="eyebrow text-[var(--teal-ink)]">Independent School Portal</p>
                  <div className="mt-3">
                    <BrandMark tenant={schoolContext} />
                  </div>
                  {schoolContext.name !== schoolContext.shortName && (
                    <h1 className="mt-2 text-base font-bold text-[var(--ink)]">{schoolContext.name}</h1>
                  )}
                </div>

                <div className="rounded-2xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-2.5 text-xs text-[var(--grey-text)]">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 text-[var(--teal-ink)] shrink-0" />
                    <span className="font-medium text-[var(--ink)]">{schoolContext.subdomain}</span>
                  </div>
                  {schoolContext.branchName && (
                    <div className="flex items-center gap-2">
                      <School className="h-3.5 w-3.5 text-[var(--teal-ink)] shrink-0" />
                      <span>{schoolContext.branchName}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--teal-500)] shrink-0" />
                    <span>Policy v{schoolContext.policyVersion ?? '2026.1'} · Minor privacy controls active</span>
                  </div>
                </div>

                {schoolContext.needsAdminSetup && (
                  <div className="rounded-2xl border border-[var(--teal-500)]/40 bg-[var(--teal-surface)] p-4 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--teal-ink)]">
                      First-time School Setup Required
                    </div>
                    <p className="text-xs text-[var(--ink)]">
                      No principal or correspondent account has been created for{' '}
                      <strong>{schoolContext.shortName}</strong> yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('bootstrap');
                        setError('');
                        setStatusMsg('');
                      }}
                      className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Initialize school administrator
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="border-t border-[var(--grey-border)] pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register-school');
                      setError('');
                    }}
                    className="text-xs font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
                  >
                    Setting up another independent school? Register school workspace →
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--teal-ink)]">
                    <GraduationCap className="h-4 w-4" />
                    <span>Independent School Workspace</span>
                  </div>
                  <h1 className="mt-2 text-2xl font-bold tracking-tight">Register your school first</h1>
                  <p className="mt-2 text-sm text-[var(--grey-text)] leading-relaxed">
                    Launch a private, single-school workspace with your own school identity, domain, curriculum classrooms, and minor-privacy controls.
                  </p>
                </div>

                <ol className="space-y-3 border-t border-[var(--grey-border)] pt-4 text-xs">
                  <li className="flex items-start gap-3 rounded-xl p-2 -mx-2 transition-colors hover:bg-[var(--grey-50)]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-900)] text-white shadow-xs">
                      <School className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="font-semibold text-[var(--ink)]">1. School profile &amp; principal setup</div>
                      <p className="text-[var(--grey-text)] mt-0.5">
                        Configure your school name, board, campus city, custom web address, brand colour, and administrator credentials.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-xl p-2 -mx-2 transition-colors hover:bg-[var(--grey-50)]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                      <Users className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="font-semibold text-[var(--ink)]">2. Add staff, teachers, students &amp; parents</div>
                      <p className="text-[var(--grey-text)] mt-0.5">
                        Land directly in your School Directory to onboard faculty, classes, students, and linked parents or upload CSV sheets.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-xl p-2 -mx-2 transition-colors hover:bg-[var(--grey-50)]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                      <BookOpenCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="font-semibold text-[var(--ink)]">3. Classrooms, Clay AI &amp; scheduled exams</div>
                      <p className="text-[var(--grey-text)] mt-0.5">
                        Subjects, daily practice quizzes, coding labs, and parent reports stay strictly isolated to your school.
                      </p>
                    </div>
                  </li>
                </ol>

                <div className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 flex items-center justify-between gap-3">
                  <div className="text-xs text-[var(--grey-text)]">
                    Already registered your school workspace?
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className="classory-btn rounded-lg border border-[var(--grey-border)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--teal-ink)] hover:border-[var(--teal-500)] whitespace-nowrap cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              </>
            )}
          </section>

          {/* Right Column: Registration / Sign In / Join / Password Reset */}
          <section className="lg:col-span-7 classory-card p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--grey-50)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('register-school');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'register-school' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                }`}
              >
                Register school
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'login' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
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
                className={`flex-1 rounded-lg py-2 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'signup' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                }`}
              >
                Join school
              </button>
              {schoolContext?.needsAdminSetup && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('bootstrap');
                    setError('');
                  }}
                  className={`flex-1 rounded-lg py-2 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'bootstrap' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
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
                className={`flex-1 rounded-lg py-2 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'forgot' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)]'
                }`}
              >
                Reset password
              </button>
            </div>

            {statusMsg && (
              <div
                role="status"
                className="mt-4 rounded-xl bg-[var(--teal-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--teal-ink)]"
              >
                {statusMsg}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl bg-[var(--red-50)] px-3.5 py-2.5 text-xs font-medium text-[var(--red)]"
              >
                {error}
              </div>
            )}

            {/* Mode 1 (Default on clean entry): Full School Registration */}
            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
            {mode === 'register-school' && (
              <form onSubmit={handleRegisterSchool} className="mt-6 space-y-6">
                <div>
                  <h2 className="text-lg font-bold">School Details</h2>
                  <p className="text-xs text-[var(--grey-text)] mt-0.5">
                    Creates a standalone campus workspace. Next step: add staff, teachers, students, and parents.
                  </p>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label htmlFor="reg-school-name" className="block text-xs font-semibold mb-1">
                      School full name
                    </label>
                    <input
                      id="reg-school-name"
                      type="text"
                      required
                      value={schoolName}
                      onChange={(e) => handleSchoolNameChange(e.target.value)}
                      placeholder="e.g. Green Valley Senior Secondary School"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-short-name" className="block text-xs font-semibold mb-1">
                        Short display name
                      </label>
                      <input
                        id="reg-short-name"
                        type="text"
                        maxLength={24}
                        value={shortName}
                        onChange={(e) => {
                          setShortNameTouched(true);
                          setShortName(e.target.value);
                        }}
                        placeholder="Green Valley"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-board" className="block text-xs font-semibold mb-1">
                        Board / Affiliation
                      </label>
                      <select
                        id="reg-board"
                        value={board}
                        onChange={(e) => setBoard(e.target.value as BoardAffiliation)}
                        className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      >
                        {BOARD_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-subdomain" className="block text-xs font-semibold mb-1">
                        School web address / subdomain
                      </label>
                      <input
                        id="reg-subdomain"
                        type="text"
                        required
                        value={subdomainInput}
                        onChange={(e) => {
                          setSubdomainTouched(true);
                          setSubdomainInput(e.target.value);
                        }}
                        placeholder="greenvalley.classory.app"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-city" className="block text-xs font-semibold mb-1">
                        Campus city &amp; address
                      </label>
                      <input
                        id="reg-city"
                        type="text"
                        required
                        value={cityAddress}
                        onChange={(e) => setCityAddress(e.target.value)}
                        placeholder="Coimbatore, Tamil Nadu"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-official-email" className="block text-xs font-semibold mb-1">
                        Official school email
                      </label>
                      <input
                        id="reg-official-email"
                        type="email"
                        value={officialEmail}
                        onChange={(e) => setOfficialEmail(e.target.value)}
                        placeholder="office@greenvalley.edu"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-official-phone" className="block text-xs font-semibold mb-1">
                        Official school phone
                      </label>
                      <input
                        id="reg-official-phone"
                        type="tel"
                        value={officialPhone}
                        onChange={(e) => setOfficialPhone(e.target.value)}
                        placeholder="+91 422 254 0011"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="reg-plan" className="block text-xs font-semibold mb-1">
                        Campus plan
                      </label>
                      <select
                        id="reg-plan"
                        value={plan}
                        onChange={(e) => setPlan(e.target.value as PlanTier)}
                        className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2.5 text-sm"
                      >
                        <option value="enterprise_premium">Enterprise Premium</option>
                        <option value="enterprise_basic">Enterprise Basic</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reg-color" className="block text-xs font-semibold mb-1">
                        Brand colour
                      </label>
                      <div className="flex items-center gap-2 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-1.5">
                        <input
                          id="reg-color"
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="h-7 w-8 rounded border-0 bg-transparent cursor-pointer"
                        />
                        <Palette className="h-3.5 w-3.5 text-[var(--grey-text)] shrink-0" />
                        <span className="text-xs font-mono-tabular uppercase">{primaryColor}</span>
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold mb-1">
                        School crest / logo
                      </span>
                      <label
                        htmlFor="reg-logo-file"
                        className="flex h-[42px] items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--grey-border)] bg-[var(--grey-50)] px-3 text-xs font-medium text-[var(--ink)] hover:border-[var(--teal-500)] cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5 text-[var(--teal-ink)] shrink-0" />
                        <span className="truncate">{logoUrl ? 'Logo attached' : 'Upload image'}</span>
                        <input
                          id="reg-logo-file"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleLogoFile}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-3 sm:grid-cols-3 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiEnabled}
                        onChange={(e) => setAiEnabled(e.target.checked)}
                        className="rounded border-[var(--grey-border)]"
                      />
                      <span>Clay AI Tutor</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={codeLoopEnabled}
                        onChange={(e) => setCodeLoopEnabled(e.target.checked)}
                        className="rounded border-[var(--grey-border)]"
                      />
                      <span>CodeLoop Lab</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowSelfSignup}
                        onChange={(e) => setAllowSelfSignup(e.target.checked)}
                        className="rounded border-[var(--grey-border)]"
                      />
                      <span>Allow self sign-up</span>
                    </label>
                  </div>
                </div>

                <div className="border-t border-[var(--grey-border)] pt-5 space-y-3.5">
                  <div>
                    <h3 className="text-base font-bold">Principal / Administrator Account</h3>
                    <p className="text-xs text-[var(--grey-text)] mt-0.5">
                      Primary school owner who can add teachers, staff, students, and manage branding &amp; privacy.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-adm-name" className="block text-xs font-semibold mb-1">
                        Administrator full name
                      </label>
                      <input
                        id="reg-adm-name"
                        type="text"
                        required
                        value={regAdminName}
                        onChange={(e) => setRegAdminName(e.target.value)}
                        placeholder="Dr. Kavitha Raman"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-adm-role" className="block text-xs font-semibold mb-1">
                        Leadership role
                      </label>
                      <select
                        id="reg-adm-role"
                        value={regAdminRole}
                        onChange={(e) => setRegAdminRole(e.target.value as 'principal' | 'correspondent')}
                        className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm"
                      >
                        <option value="principal">Principal</option>
                        <option value="correspondent">Correspondent / Management</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-adm-email" className="block text-xs font-semibold mb-1">
                        Administrator email
                      </label>
                      <input
                        id="reg-adm-email"
                        type="email"
                        required
                        value={regAdminEmail}
                        onChange={(e) => setRegAdminEmail(e.target.value)}
                        placeholder="principal@greenvalley.edu"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-adm-phone" className="block text-xs font-semibold mb-1">
                        Administrator phone
                      </label>
                      <input
                        id="reg-adm-phone"
                        type="tel"
                        value={regAdminPhone}
                        onChange={(e) => setRegAdminPhone(e.target.value)}
                        placeholder="+91 98421 00000"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-adm-password" className="block text-xs font-semibold mb-1">
                      Administrator password (min 8 characters)
                    </label>
                    <input
                      id="reg-adm-password"
                      type="password"
                      required
                      minLength={8}
                      value={regAdminPassword}
                      onChange={(e) => setRegAdminPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="classory-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 px-4 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <School className="h-4 w-4" />
                  <span>{busy ? 'Creating school workspace…' : 'Create school & add staff / students'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* Mode 2: Sign in (scoped to current school host/param OR user email/optional school domain) */}
            {mode === 'login' && (
              <div className="mt-6 space-y-5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleLogin}
                  className="classory-btn w-full inline-flex items-center justify-center gap-3 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-4 py-3 text-sm font-semibold text-[var(--ink)] shadow-sm hover:bg-[var(--grey-50)] disabled:opacity-60 cursor-pointer"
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

                <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--grey-text)]">
                  <div className="h-px flex-1 bg-[var(--grey-border)]" />
                  <span>or use school credentials</span>
                  <div className="h-px flex-1 bg-[var(--grey-border)]" />
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold">
                      Sign in to {schoolContext ? schoolContext.shortName : 'your school'}
                    </h2>
                    <p className="text-xs text-[var(--grey-text)] mt-1">
                      Enter the school email address or phone number issued by your school.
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
                      placeholder="name@yourschool.edu or +91 98421 00000"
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
                        className="text-[11px] font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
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

                  {!schoolContext && (
                    <div>
                      {!showDomainInput ? (
                        <button
                          type="button"
                          onClick={() => setShowDomainInput(true)}
                          className="text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--teal-ink)] cursor-pointer"
                        >
                          Specify school web address (optional)
                        </button>
                      ) : (
                        <div>
                          <label htmlFor="login-school-domain" className="block text-xs font-semibold mb-1">
                            School web address
                          </label>
                          <input
                            id="login-school-domain"
                            type="text"
                            value={manualSchoolDomain}
                            onChange={(e) => setManualSchoolDomain(e.target.value)}
                            placeholder="greenvalley.classory.app"
                            className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="classory-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    <Lock className="h-4 w-4" />
                    {busy ? 'Signing in…' : 'Sign in to school campus'}
                  </button>

                  <div className="pt-1 text-right">
                    <button
                      type="button"
                      onClick={() => setShowVerifyBox((v) => !v)}
                      className="text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--teal-ink)] cursor-pointer"
                    >
                      Have an email verification token?
                    </button>
                  </div>
                </form>

                {showVerifyBox && (
                  <form
                    onSubmit={handleVerifyEmailToken}
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] p-4 space-y-3"
                  >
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
                        className="flex-1 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Mode 3: Join existing school */}
            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold">
                    Join {schoolContext ? schoolContext.shortName : 'your school'}
                  </h2>
                  <p className="text-xs text-[var(--grey-text)] mt-1">
                    Register as a student, teacher, or parent inside your school&apos;s independent workspace.
                  </p>
                </div>

                {!schoolContext && (
                  <div>
                    <label htmlFor="join-school-domain" className="block text-xs font-semibold mb-1">
                      School web address
                    </label>
                    <input
                      id="join-school-domain"
                      type="text"
                      required
                      value={joinSchoolDomain}
                      onChange={(e) => setJoinSchoolDomain(e.target.value)}
                      placeholder="greenvalley.classory.app"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none"
                    />
                  </div>
                )}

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
                      placeholder="name@yourschool.edu"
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
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm"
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
                      placeholder="student@yourschool.edu"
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
                  className="classory-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  {busy ? 'Creating account…' : 'Create school account'}
                </button>
              </form>
            )}

            {/* Mode 4: Admin setup when an uninitialized single-school host is visited */}
            {mode === 'bootstrap' && schoolContext && (
              <form onSubmit={handleBootstrapAdmin} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold">Initialize school administrator</h2>
                  <p className="text-xs text-[var(--grey-text)] mt-1">
                    Creates the first principal or correspondent account for {schoolContext.name}.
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
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm"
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
                      placeholder="principal@yourschool.edu"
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
                  className="classory-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {busy ? 'Initializing…' : 'Create school administrator'}
                </button>
              </form>
            )}

            {/* Mode 5: Password reset */}
            {mode === 'forgot' && (
              <div className="mt-6 space-y-6">
                <form onSubmit={handleForgotSubmit} className="space-y-3">
                  <div>
                    <h2 className="text-lg font-bold">Request password reset</h2>
                    <p className="text-xs text-[var(--grey-text)] mt-1">
                      Enter your school email to issue a single-use password reset token.
                    </p>
                  </div>
                  {!schoolContext && (
                    <div>
                      <label htmlFor="forgot-school-domain" className="block text-xs font-semibold mb-1">
                        School web address (optional)
                      </label>
                      <input
                        id="forgot-school-domain"
                        type="text"
                        value={resetSchoolDomain}
                        onChange={(e) => setResetSchoolDomain(e.target.value)}
                        placeholder="greenvalley.classory.app"
                        className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  )}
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
                      placeholder="name@yourschool.edu"
                      className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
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
                    className="classory-btn w-full rounded-xl bg-[var(--ink)] py-2.5 text-xs font-semibold text-[var(--surface-canvas)] cursor-pointer"
                  >
                    Update password &amp; sign out old sessions
                  </button>
                </form>
              </div>
            )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex items-center justify-between gap-2 text-xs text-[var(--grey-text)] border-t border-[var(--grey-border)] pt-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--teal-500)] shrink-0" />
                <span>Isolated single-school data · Role-based staff &amp; student directory</span>
              </div>
              <button
                type="button"
                onClick={openLegalModal}
                className="font-semibold text-[var(--teal-ink)] hover:underline shrink-0 cursor-pointer"
              >
                School Terms
              </button>
            </div>
          </section>
        </div>
      </main>

      <AnimatePresence>
        {showLegalModal && legalDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="legal-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="classory-card max-w-xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--teal-ink)]">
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
                  className="classory-btn rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--grey-50)] cursor-pointer"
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
