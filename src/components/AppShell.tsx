import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Building,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Code2,
  Database,
  Eye,
  FolderKanban,
  GraduationCap,
  Grid,
  HardDrive,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Palette,
  RefreshCw,
  ShieldOff,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import type { UserProfile } from '../shared/types';

export const AppShell: React.FC = () => {
  const { user, tenant, demoMode, demoSwitch, logout, logoutAll, resendVerification, verifyEmail } = useAuth();
  const navigate = useNavigate();
  const [demoUsers, setDemoUsers] = useState<UserProfile[]>([]);
  const [switching, setSwitching] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState('');

  const isStaff = user?.role === 'principal' || user?.role === 'correspondent' || user?.role === 'teacher';
  const isAdmin = user?.role === 'principal' || user?.role === 'correspondent';
  const [spaceOpen, setSpaceOpen] = useState(Boolean(isStaff));

  useEffect(() => {
    setSpaceOpen(Boolean(isStaff));
  }, [isStaff]);

  useEffect(() => {
    if (!demoMode || !tenant?.id || !tenant.isDemo) {
      setDemoUsers([]);
      return;
    }
    fetch(`/api/public/demo-users?tenantId=${encodeURIComponent(tenant.id)}`)
      .then((r) => (r.ok ? r.json() : { users: [] }))
      .then((data) => setDemoUsers(data.users ?? []))
      .catch(() => setDemoUsers([]));
  }, [demoMode, tenant?.id, tenant?.isDemo]);

  if (!user || !tenant) return null;

  // Wireframe 4-pillar primary navigation: Dash, Classrooms, Clay AI, Exams
  const primaryNav = [
    { to: '/app', label: 'Dash', icon: LayoutDashboard, end: true, show: true },
    { to: '/app/classrooms', label: 'Classrooms', icon: BookOpen, end: false, show: true },
    { to: '/app/clay', label: 'Clay AI', icon: Bot, end: false, show: user.role !== 'parent' },
    { to: '/app/exams', label: 'Exams', icon: ClipboardList, end: false, show: user.role !== 'parent' },
  ].filter((item) => item.show);

  // Secondary tools grouped cleanly inside "Space" (bottom-left wireframe slot)
  const spaceNav = [
    { to: '/app/directory', label: 'Staff & Students', icon: Users, show: isStaff },
    { to: '/app/courses', label: 'Courses', icon: GraduationCap, show: user.role !== 'parent' },
    { to: '/app/neet-jee', label: 'NEET & JEE', icon: Award, show: user.role !== 'parent' },
    { to: '/app/games', label: 'Games', icon: Grid, show: user.role === 'student' },
    { to: '/app/drive', label: 'Drive', icon: HardDrive, show: user.role !== 'parent' },
    { to: '/app/codeloop', label: 'CodeLoop Lab', icon: Code2, show: user.role !== 'parent' },
    { to: '/app/question-bank', label: 'Question bank', icon: Database, show: isStaff },
    { to: '/app/proctoring', label: 'Proctoring', icon: Eye, show: isStaff },
    { to: '/app/analytics', label: 'Analytics', icon: BarChart3, show: isStaff },
    { to: '/app/group', label: 'Group & branches', icon: Building, show: isAdmin },
    { to: '/app/branding', label: 'Branding & AI', icon: Palette, show: isAdmin },
    { to: '/app/coming-next', label: 'Coming next', icon: CalendarClock, show: true },
  ].filter((item) => item.show);

  const mobileTabs = primaryNav.slice(0, 4);

  const handleQuickRoleSwitch = async (targetUserId: string) => {
    setSwitching(true);
    try {
      await demoSwitch(targetUserId, tenant.id);
      navigate('/app');
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    navigate('/login');
  };

  const handleResendVerify = async () => {
    setVerifyFeedback('');
    try {
      const res = await resendVerification();
      setVerifyFeedback(
        res.verifyTokenPreview
          ? `Verification token issued: ${res.verifyTokenPreview}`
          : 'Verification instructions sent to your email.'
      );
      setVerifyOpen(true);
    } catch (err) {
      setVerifyFeedback(err instanceof Error ? err.message : 'Failed to issue token.');
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyFeedback('');
    try {
      await verifyEmail(verifyToken);
      setVerifyOpen(false);
      setVerifyToken('');
      setVerifyFeedback('Email verified!');
    } catch (err) {
      setVerifyFeedback(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--grey-50)] text-[var(--ink)] flex flex-col md:flex-row">
      {/* Desktop Left Sidebar matching wireframe 4-pillar structure + bottom Space */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--grey-border)] bg-white z-30">
        <div className="p-5 border-b border-[var(--grey-border)]">
          <Link to="/app" className="block">
            <BrandMark tenant={tenant} role={user.role} />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 flex flex-col justify-between gap-4" aria-label="Primary sidebar">
          <div className="space-y-1.5">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--teal-50)] text-[var(--teal-900)] font-semibold border border-[var(--teal-500)]/25'
                        : 'text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--ink)] border border-transparent'
                    }`
                  }
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>

          {/* Bottom-left "Space" drawer matching Page 3 wireframe */}
          <div className="border-t border-[var(--grey-border)] pt-3">
            <button
              type="button"
              onClick={() => setSpaceOpen((v) => !v)}
              aria-expanded={spaceOpen}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--ink)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FolderKanban className="h-3.5 w-3.5" />
                Space
              </span>
              {spaceOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>

            {spaceOpen && (
              <div className="mt-1 space-y-0.5 pl-1">
                {spaceNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-[var(--teal-50)] text-[var(--teal-900)] font-semibold'
                            : 'text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--ink)]'
                        }`
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div className="border-t border-[var(--grey-border)] p-4 space-y-3">
          {demoMode && tenant.isDemo && demoUsers.length > 0 && (
            <div>
              <label htmlFor="sidebar-role-switch" className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--grey-text)] mb-1">
                <RefreshCw className="h-3 w-3" />
                Demo sandbox switcher
              </label>
              <select
                id="sidebar-role-switch"
                value={user.id}
                disabled={switching}
                onChange={(e) => handleQuickRoleSwitch(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] focus:outline-none"
              >
                {demoUsers.map((du) => (
                  <option key={du.id} value={du.id}>
                    {du.role.charAt(0).toUpperCase() + du.role.slice(1)} — {du.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {user.emailVerified === false && (
            <div className="rounded-xl bg-[var(--peach-50)] px-3 py-2 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-semibold text-[var(--red)]">
                <span className="inline-flex items-center gap-1">
                  <MailCheck className="h-3.5 w-3.5" />
                  Email unverified
                </span>
                <button
                  type="button"
                  onClick={handleResendVerify}
                  className="underline cursor-pointer"
                >
                  Verify
                </button>
              </div>
              {verifyOpen && (
                <form onSubmit={handleVerifySubmit} className="flex gap-1">
                  <input
                    type="text"
                    required
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    placeholder="Token"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--grey-border)] bg-white px-2 py-1 text-[11px]"
                  />
                  <button type="submit" className="rounded-lg bg-[var(--teal-900)] px-2 py-1 text-[10px] font-semibold text-white cursor-pointer">
                    OK
                  </button>
                </form>
              )}
              {verifyFeedback && <div className="text-[10px] text-[var(--ink)] break-all">{verifyFeedback}</div>}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{user.name}</div>
              <div className="text-[11px] text-[var(--grey-text)] capitalize truncate">
                {user.role} · {user.classLabel}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleLogoutAll}
                title="Sign out all devices"
                aria-label="Sign out all devices"
                className="rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--red)] cursor-pointer"
              >
                <ShieldOff className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1.5 text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--red)] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          <PWAInstallButton />
        </div>
      </aside>

      {/* Mobile Compact Top Header (<=52px) */}
      <header className="no-print sticky top-0 z-30 flex h-[52px] items-center justify-between gap-2 border-b border-[var(--grey-border)] bg-white/95 px-4 backdrop-blur-md md:hidden">
        <BrandMark tenant={tenant} role={user.role} compact />
        <div className="flex items-center gap-2 shrink-0">
          {demoMode && tenant.isDemo && demoUsers.length > 0 ? (
            <select
              aria-label="Switch demo role"
              value={user.id}
              disabled={switching}
              onChange={(e) => handleQuickRoleSwitch(e.target.value)}
              className="max-w-[140px] rounded-lg border border-[var(--grey-border)] bg-[var(--grey-50)] px-2 py-1 text-xs font-medium"
            >
              {demoUsers.map((du) => (
                <option key={du.id} value={du.id}>
                  {du.role}: {du.name}
                </option>
              ))}
            </select>
          ) : (
            <Link
              to="/app/drive"
              className="rounded-lg border border-[var(--grey-border)] px-2.5 py-1 text-xs font-medium text-[var(--grey-text)] hover:text-[var(--ink)] whitespace-nowrap"
            >
              Space
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--grey-text)] hover:bg-[var(--grey-50)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-8">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (56px, exact 4 wireframe pillars) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 grid h-14 border-t border-[var(--grey-border)] bg-white/95 backdrop-blur-md md:hidden"
        style={{ gridTemplateColumns: `repeat(${mobileTabs.length}, minmax(0, 1fr))` }}
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  isActive ? 'text-[var(--teal-900)] font-semibold' : 'text-[var(--grey-text)]'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
