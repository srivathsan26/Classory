import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  CalendarDays,
  ClipboardCheck,
  Code2,
  Compass,
  FileCheck2,
  FolderOpen,
  Headset,
  Layers,
  LogOut,
  MailCheck,
  Menu,
  Moon,
  Network,
  Package,
  Palette,
  Pencil,
  Route as RouteIcon,
  Shield,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { AppNotificationItem } from '../shared/types';
import { ClassoryLogo, ManagingWorkspacePill } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import { WorkspaceTrialBanner } from './WorkspaceTrialBanner';

interface NavItemConfig {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  aliases?: string[];
  badge?: string;
  badgeStyle?: string;
}

interface NavGroupConfig {
  heading?: string;
  items: NavItemConfig[];
}

export const AppShell: React.FC = () => {
  const { user, tenant, apiFetch, logout, logoutAll, resendVerification, verifyEmail } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = user?.role === 'principal' || user?.role === 'correspondent';
  const isTeacher = user?.role === 'teacher';
  const isStudent = user?.role === 'student';

  const navGroups: NavGroupConfig[] = useMemo(() => {
    const upgradeBadge = {
      badge: 'UPGRADE',
      badgeStyle:
        'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    };

    if (user?.role === 'parent') {
      return [
        {
          items: [
            { to: '/app', label: 'Dashboard', icon: Compass, end: true },
            { to: '/app/classrooms', label: 'Classrooms', icon: BookOpen },
            { to: '#support', label: 'Support', icon: Headset },
          ],
        },
      ];
    }

    if (isStudent) {
      return [
        {
          items: [
            { to: '/app', label: 'Dashboard', icon: Compass, end: true },
            { to: '/app/classrooms', label: 'Classrooms', icon: BookOpen },
            { to: '/app/monk-ai', label: 'Monk AI', icon: Bot, aliases: ['/app/clay'] },
            { to: '/app/exams', label: 'Exams', icon: FileCheck2 },
            { to: '/app/timetable', label: 'Timetable', icon: CalendarDays },
          ],
        },
        {
          heading: 'Space',
          items: [
            { to: '/app/space/question-bank', label: 'Question Bank', icon: Layers, aliases: ['/app/question-bank'] },
            { to: '/app/space/drive', label: 'Drive', icon: FolderOpen, aliases: ['/app/drive'] },
            { to: '/app/space/analytics', label: 'Analytics', icon: BarChart3, aliases: ['/app/analytics'] },
          ],
        },
        {
          heading: 'Explore',
          items: [
            { to: '/app/courses', label: 'Courses', icon: Award },
            { to: '/app/skill-test', label: 'Skill Test', icon: ClipboardCheck },
            { to: '/app/codeloop', label: 'CodeLoop', icon: Code2, ...upgradeBadge },
            { to: '/app/learning-paths', label: 'Learning Path', icon: RouteIcon },
            { to: '/app/planners', label: 'Planners', icon: Calendar },
            { to: '#support', label: 'Support', icon: Headset },
          ],
        },
      ];
    }

    // Teacher, Principal, or Correspondent
    return [
      {
        items: [
          { to: '/app', label: 'Dashboard', icon: Compass, end: true },
          { to: '/app/classrooms', label: 'Classroom', icon: Pencil },
          { to: '/app/monk-ai', label: 'Monk AI', icon: Bot, aliases: ['/app/clay'] },
          { to: '/app/exams', label: isTeacher ? 'Exams' : 'Exam Manager', icon: FileCheck2 },
        ],
      },
      {
        heading: 'Space',
        items: [
          { to: '/app/space/question-bank', label: 'Question Bank', icon: Layers, aliases: ['/app/question-bank'] },
          { to: '/app/space/drive', label: 'Drive', icon: FolderOpen, aliases: ['/app/drive'] },
          { to: '/app/space/tutoring', label: 'Tutoring', icon: Users, aliases: ['/app/tutoring'] },
          { to: '/app/space/analytics', label: 'Analytics', icon: BarChart3, aliases: ['/app/analytics'] },
        ],
      },
      {
        heading: 'Workspace',
        items: [
          { to: '/app/timetable', label: 'Timetable', icon: CalendarDays },
          { to: '/app/courses', label: 'Courses', icon: Award },
          { to: '/app/skill-test', label: 'Skill Test', icon: ClipboardCheck },
          { to: '/app/codeloop', label: 'CodeLoop', icon: Code2, ...upgradeBadge },
          { to: '/app/learning-paths', label: 'Learning Path', icon: RouteIcon },
          { to: '/app/planners', label: 'Planners', icon: Calendar },
          { to: '/app/directory', label: 'Organization', icon: Network },
          ...(isAdmin ? [{ to: '/app/branding', label: 'Brand Studio', icon: Palette }] : []),
          { to: '#support', label: 'Support', icon: Headset },
        ],
      },
    ];
  }, [user?.role, isAdmin, isTeacher, isStudent]);

  const isItemActive = (item: NavItemConfig): boolean => {
    if (item.to === '#support') return false;
    if (item.end) {
      return location.pathname === item.to;
    }
    const candidates = [item.to, ...(item.aliases ?? [])];
    return candidates.some(
      (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
    );
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    setProfileOpen(false);
    setNotifOpen(false);
    setMobileDrawerOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!user?.id) return;
    apiFetch<{ notifications: AppNotificationItem[] }>('/api/notifications')
      .then((res) => setNotifications(res.notifications ?? []))
      .catch(() => {});
  }, [user?.id, location.pathname, apiFetch]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setNotifOpen(false);
        setMobileDrawerOpen(false);
        setSupportModalOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!user || !tenant) return null;

  const userInitials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'CL';

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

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
    <div className="min-h-screen bg-[#F8FAF9] dark:bg-[#0B1512] text-slate-800 dark:text-slate-100 flex flex-col md:flex-row font-sans">
      {/* Desktop Left Sidebar: 240px wide, clean white canvas, authentic Classory branding */}
      <aside className="no-print hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200/90 dark:border-emerald-950/60 bg-white dark:bg-[#0E1A16] z-30 select-none">
        {/* Brand header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-emerald-950/40">
          <Link to="/app" className="block transition-transform duration-150 hover:translate-x-0.5">
            <ClassoryLogo showTagline={true} />
          </Link>
        </div>

        {/* Role-Specific Navigation List with Space Group */}
        <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4" aria-label="Classory navigation">
          {navGroups.map((group, groupIdx) => (
            <div key={group.heading ?? `group-${groupIdx}`} className="space-y-1">
              {group.heading && (
                <div className="px-3.5 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.heading}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;

                if (item.to === '#support') {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setSupportModalOpen(true)}
                      className="w-full classory-btn group flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/30 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4.5 w-4.5 shrink-0 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors" />
                        <span className="truncate">{item.label}</span>
                      </div>
                    </button>
                  );
                }

                const currentActive = isItemActive(item);
                const isPrimaryTopNav = groupIdx === 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={`${isPrimaryTopNav ? 'classory-nav-rise' : 'classory-btn'} group flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                      currentActive
                        ? 'bg-[#E0F2EE] text-[#1B6D63] font-semibold dark:bg-[#15342F] dark:text-[#5EEAD4]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/30 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`h-4.5 w-4.5 shrink-0 transition-colors ${
                          currentActive
                            ? 'text-[#1B6D63] dark:text-[#5EEAD4]'
                            : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border shrink-0 ${
                          item.badgeStyle || 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: PWA + Profile link */}
        <div className="border-t border-slate-100 dark:border-emerald-950/40 p-4 space-y-2">
          {user.emailVerified === false && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-2.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1">
                  <MailCheck className="h-3.5 w-3.5" />
                  Email unverified
                </span>
                <button
                  type="button"
                  onClick={handleResendVerify}
                  className="underline text-[11px] cursor-pointer"
                >
                  Verify
                </button>
              </div>
              {verifyOpen && (
                <form onSubmit={handleVerifySubmit} className="flex gap-1 mt-1">
                  <input
                    type="text"
                    required
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    placeholder="Token"
                    className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-xs text-slate-800"
                  />
                  <button
                    type="submit"
                    className="rounded bg-amber-800 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              )}
              {verifyFeedback && <div className="text-[10px] break-all">{verifyFeedback}</div>}
            </div>
          )}

          <PWAInstallButton />
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 dark:border-emerald-950/60 bg-white/95 dark:bg-[#0E1A16]/95 px-4 backdrop-blur-md md:hidden">
        <Link to="/app" className="min-w-0">
          <ClassoryLogo compact showTagline={false} />
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-emerald-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen((v) => !v)}
            aria-label="Open workspace navigation"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {mobileDrawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.16 }}
            className="no-print fixed inset-x-0 top-14 bottom-0 z-40 overflow-y-auto bg-white dark:bg-[#0E1A16] px-4 py-4 md:hidden border-b border-slate-200 shadow-xl"
          >
            <div className="mb-4">
              <ManagingWorkspacePill tenant={tenant} />
            </div>
            <nav className="space-y-4">
              {navGroups.map((group, groupIdx) => (
                <div key={group.heading ?? `mob-group-${groupIdx}`} className="space-y-1">
                  {group.heading && (
                    <div className="px-3.5 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {group.heading}
                    </div>
                  )}
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isItemActive(item);
                    return (
                      <Link
                        key={item.label}
                        to={item.to === '#support' ? '#' : item.to}
                        onClick={() => {
                          setMobileDrawerOpen(false);
                          if (item.to === '#support') setSupportModalOpen(true);
                        }}
                        className={`classory-btn flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                          active
                            ? 'bg-[#E0F2EE] text-[#1B6D63] font-semibold dark:bg-[#15342F] dark:text-[#5EEAD4]'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="h-4.5 w-4.5" />
                          <span>{item.label}</span>
                        </div>
                        {item.badge && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-300">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-emerald-950/60 space-y-3">
              <Link
                to="/app/profile"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/30"
              >
                <UserIcon className="h-4 w-4 text-slate-400" />
                <span>Profile &amp; Security</span>
              </Link>
              <div className="flex items-center justify-between px-1">
                <div>
                  <div className="text-sm font-semibold">{user.name}</div>
                  <div className="text-xs text-slate-500 capitalize">
                    {user.role} · {tenant.shortName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="classory-btn text-xs font-semibold text-rose-600 px-3 py-2 rounded-lg border border-rose-200 hover:bg-rose-50 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace Column */}
      <div className="flex-1 md:pl-60 flex flex-col min-w-0">
        {/* Workspace Top Header Bar: matches step_781_media_0.jpg
            Left: Hamburger button + Managing workspace pill
            Right: Theme toggle + Package/Resources icon + Bell notification + Circular Avatar (OB/RS) */}
        <header className="no-print hidden md:flex sticky top-0 z-20 h-16 items-center justify-between gap-4 border-b border-slate-200/80 dark:border-emerald-950/50 bg-[#F8FAF9]/95 dark:bg-[#0B1512]/95 px-8 backdrop-blur-md">
          {/* Left: Menu Hamburger + Managing workspace pill */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Toggle sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-white dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <ManagingWorkspacePill tenant={tenant} />
          </div>

          {/* Right Action Icons: Theme toggle, Resource package, Bell, User Initials Avatar */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="theme-toggle"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-white dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="h-4.5 w-4.5 text-amber-400" /> : <Moon className="h-4.5 w-4.5" />}
            </button>

            {/* Resources / Package Icon */}
            <Link
              to="/app/courses"
              title="Course library & resources"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-white dark:hover:bg-emerald-950/40 transition-colors"
            >
              <Package className="h-4.5 w-4.5" />
            </Link>

            {/* Notification Bell */}
            <div className="relative" ref={notifMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setNotifOpen((v) => !v);
                }}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-white dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadNotifCount > 0 && (
                  <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-rose-500" />
                )}
              </button>

              {/* Notification Popover */}
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-emerald-950 dark:bg-[#12211C] z-50 text-xs"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-emerald-950/60 font-semibold">
                      <span>Notifications ({notifications.length})</span>
                      <button
                        type="button"
                        onClick={() => setNotifTab(notifTab === 'all' ? 'unread' : 'all')}
                        className="text-[11px] text-[#1A6560] dark:text-emerald-400 cursor-pointer"
                      >
                        {notifTab === 'all' ? 'Show unread' : 'Show all'}
                      </button>
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-950/40 py-1">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-slate-400">No new notifications</div>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className="py-2 px-1">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">{n.title}</div>
                            <div className="text-slate-500 mt-0.5">{n.body}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Circular User Initials Avatar (matching OB / RS teal round badge) */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setProfileOpen((v) => !v);
                }}
                aria-label="User account menu"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1B6D63] text-white font-bold text-xs shadow-xs hover:opacity-90 transition-opacity cursor-pointer border-2 border-white dark:border-emerald-900"
              >
                {userInitials}
              </button>

              {/* Profile Dropdown */}
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-emerald-950 dark:bg-[#12211C] z-50 text-xs"
                  >
                    <div className="pb-2.5 border-b border-slate-100 dark:border-emerald-950/60">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{user.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                      <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 capitalize">
                        {user.role} · {tenant.shortName}
                      </div>
                    </div>

                    <div className="py-2 space-y-1">
                      <Link
                        to="/app/profile"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/30"
                      >
                        <UserIcon className="h-4 w-4 text-slate-400" />
                        <span>Profile &amp; Security</span>
                      </Link>
                      {isAdmin && (
                        <Link
                          to="/app/branding"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/30"
                        >
                          <Shield className="h-4 w-4 text-slate-400" />
                          <span>Brand Studio &amp; Domain</span>
                        </Link>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-emerald-950/60 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={handleLogoutAll}
                        className="text-[11px] text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Sign out all
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex items-center gap-1 font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Content Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Top Workspace Trial / Subscription Banner */}
          <WorkspaceTrialBanner tenant={tenant} />

          {/* Child Page Route Content */}
          <Outlet />
        </main>
      </div>

      {/* Support Modal */}
      <AnimatePresence>
        {supportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-[#12211C] p-6 shadow-2xl border border-slate-200 dark:border-emerald-950"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-emerald-950/60">
                <div className="flex items-center gap-2 font-bold text-base text-slate-900 dark:text-white">
                  <Headset className="h-5 w-5 text-[#1A6560]" />
                  <span>Classory School Support</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="py-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <p>
                  Need assistance with curriculum configuration, teacher onboarding, online tests, or white-label custom domain setup?
                </p>
                <div className="rounded-2xl bg-slate-50 dark:bg-emerald-950/30 p-3 space-y-1.5 border border-slate-200/60 dark:border-emerald-900/40">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">Direct Campus Helpdesk</div>
                  <div>Email: support@classory.app</div>
                  <div>School: {tenant.name} ({tenant.subdomain})</div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(false)}
                  className="classory-btn rounded-xl bg-[#1A6560] px-5 py-2 text-xs font-semibold text-white"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
