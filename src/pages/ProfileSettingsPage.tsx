import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Bell,
  CheckCircle2,
  KeyRound,
  Printer,
  Shield,
  ShieldCheck,
  ShieldOff,
  Sliders,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ContextualSubNav } from '../components/ContextualSubNav';
import type { AppNotificationItem, ExtendedProfileSettings, UserProfile } from '../shared/types';

type ProfileSection = 'profile' | 'account' | 'sentinel' | 'certificates' | 'notifications';

export const ProfileSettingsPage: React.FC = () => {
  const { user, tenant, apiFetch, logoutAll, refreshUser, syncSession } = useAuth();
  const [section, setSection] = useState<ProfileSection>('profile');
  const [settings, setSettings] = useState<ExtendedProfileSettings | null>(null);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Editable Profile fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Account Preferences
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [pushNotifications, setPushNotifications] = useState(false);
  const [language, setLanguage] = useState('English');
  const [showInDirectory, setShowInDirectory] = useState(true);
  const [shareProgressWithTeachers, setShareProgressWithTeachers] = useState(true);
  const [allowParentDigest, setAllowParentDigest] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Sentinel Password Change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profRes, notifRes] = await Promise.all([
        apiFetch<ExtendedProfileSettings>('/api/profile/settings'),
        apiFetch<{ notifications: AppNotificationItem[] }>('/api/notifications'),
      ]);
      setSettings(profRes);
      setNotifications(notifRes.notifications);
      setName(user?.name ?? '');
      setPhone(user?.phone ?? '');
      setBio(profRes.bio);
      setLocation(profRes.location);
      setDesignation(profRes.designation);
      setDepartment(profRes.department);
      setSubjectsText(profRes.subjectsTaught.join(', '));
      setEmailNotifications(profRes.preferences.emailNotifications);
      setPushNotifications(profRes.preferences.pushNotifications);
      setLanguage(profRes.preferences.language);
      setShowInDirectory(profRes.preferences.showInDirectory);
      setShareProgressWithTeachers(profRes.preferences.shareProgressWithTeachers);
      setAllowParentDigest(profRes.preferences.allowParentDigest);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile settings.');
    } finally {
      setLoading(false);
    }
  }, [user?.name, user?.phone, apiFetch]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback('');
    setError('');
    try {
      const subjectsTaught = subjectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch<{ user: UserProfile }>('/api/profile/settings', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          bio: bio.trim(),
          location: location.trim(),
          designation: designation.trim(),
          department: department.trim(),
          subjectsTaught,
        }),
      });
      await refreshUser();
      await loadSettings();
      setFeedback('Profile details saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setFeedback('');
    setError('');
    try {
      await apiFetch('/api/profile/settings', {
        method: 'PUT',
        body: JSON.stringify({
          preferences: {
            emailNotifications,
            pushNotifications,
            language,
            showInDirectory,
            shareProgressWithTeachers,
            allowParentDigest,
          },
        }),
      });
      setFeedback('Account preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await apiFetch<{ user: UserProfile; token: string; message: string }>('/api/profile/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      syncSession(res.user, res.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleMarkAllRead = async () => {
    const ids = notifications.filter((n) => !n.read).map((n) => n.id);
    if (ids.length === 0) return;
    try {
      await apiFetch('/api/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ notificationIds: ids }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  };

  if (!user || !tenant) return null;

  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'CL';

  const scorePct = settings ? Math.round((settings.securityScore / 3) * 100) : 33;
  const ringCircumference = 2 * Math.PI * 36;
  const ringOffset = ringCircumference * (1 - scorePct / 100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile &amp; Settings</h1>
        <p className="text-sm text-[var(--grey-text)]">
          Manage your personal school bio, privacy preferences, password security, certificates, and alerts.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[var(--red)]/30 bg-[var(--red-50)] px-4 py-3 text-xs font-medium text-[var(--red)]">
          {error}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <ContextualSubNav
          activeId={section}
          onSelect={(id) => {
            setFeedback('');
            setError('');
            setSection(id as ProfileSection);
          }}
          ariaLabel="Profile settings sections"
          items={[
            { id: 'profile', label: 'Profile', group: 'Personal', icon: UserIcon },
            { id: 'account', label: 'Account', group: 'Personal', icon: Sliders },
            { id: 'sentinel', label: 'Sentinel Security', group: 'Security', icon: Shield },
            {
              id: 'certificates',
              label: 'Certificates',
              group: 'Records',
              icon: Award,
              badge: settings?.certificates.length ?? 0,
            },
            {
              id: 'notifications',
              label: 'Notifications',
              group: 'Records',
              icon: Bell,
              badge: notifications.filter((n) => !n.read).length,
            },
          ]}
        />

        <div className="flex-1 w-full space-y-5">
          {loading ? (
            <div className="classory-card p-10 text-center text-xs text-[var(--grey-text)]">
              Loading profile settings…
            </div>
          ) : section === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="classory-card overflow-hidden">
              {/* Cover Header */}
              <div className="h-24 bg-gradient-to-r from-[var(--teal-900)] to-[var(--teal-500)] px-6 flex items-end pb-3">
                <div className="flex items-center gap-4 translate-y-6">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[var(--surface-card)] bg-[var(--surface-elevated)] text-lg font-bold text-[var(--teal-ink)] shadow-sm">
                    {initials}
                  </div>
                </div>
              </div>

              <div className="p-6 pt-10 space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--grey-border)] pb-4">
                  <div>
                    <h2 className="text-lg font-bold">{user.name}</h2>
                    <div className="text-xs text-[var(--grey-text)] capitalize">
                      {user.role} · {tenant.name} ({user.classLabel || 'All Classes'})
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-center">
                    <div>
                      <div className="text-base font-bold font-mono-tabular">{settings?.stats.coursesCompleted ?? 0}</div>
                      <div className="text-[10px] text-[var(--grey-text)]">Courses</div>
                    </div>
                    <div>
                      <div className="text-base font-bold font-mono-tabular">{settings?.stats.examsTaken ?? 0}</div>
                      <div className="text-[10px] text-[var(--grey-text)]">Exams</div>
                    </div>
                    <div>
                      <div className="text-base font-bold font-mono-tabular">{settings?.stats.streakDays ?? 0}d</div>
                      <div className="text-[10px] text-[var(--grey-text)]">Streak</div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Phone</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Designation</label>
                    <input
                      type="text"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Senior Physics Faculty or Student"
                      data-testid="profile-designation-input"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Department</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. Science & Robotics"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Location / Campus</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Bengaluru Campus"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Subjects Taught / Focus (comma separated)</label>
                    <input
                      type="text"
                      value={subjectsText}
                      onChange={(e) => setSubjectsText(e.target.value)}
                      placeholder="Physics, Maths"
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">About Me</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Share your academic focus or teaching philosophy"
                    data-testid="profile-bio-input"
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    data-testid="profile-save-btn"
                    className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--teal-500)] disabled:opacity-60 cursor-pointer"
                  >
                    {savingProfile ? 'Saving…' : 'Save Profile'}
                  </button>
                </div>
              </div>
            </form>
          ) : section === 'account' ? (
            <form onSubmit={handleSavePreferences} className="classory-card p-6 space-y-6">
              <div>
                <h2 className="text-base font-bold">Preferences &amp; Privacy</h2>
                <p className="text-xs text-[var(--grey-text)]">
                  Control how you receive notifications and how your academic activity appears inside {tenant.shortName}.
                </p>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">
                  Communication &amp; Locale
                </div>
                <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--grey-border)] p-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold">Email notifications</div>
                    <div className="text-[11px] text-[var(--grey-text)]">Receive exam windows and announcement updates</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={emailNotifications}
                    onChange={(e) => setEmailNotifications(e.target.checked)}
                    className="h-4 w-4 accent-[var(--teal-900)]"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--grey-border)] p-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold">Browser alerts</div>
                    <div className="text-[11px] text-[var(--grey-text)]">Highlight planner deadlines inside your header bell</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={pushNotifications}
                    onChange={(e) => setPushNotifications(e.target.checked)}
                    className="h-4 w-4 accent-[var(--teal-900)]"
                  />
                </label>

                <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--grey-border)] p-3.5">
                  <div>
                    <div className="text-xs font-semibold">Display Language</div>
                    <div className="text-[11px] text-[var(--grey-text)]">Preferred interface copy locale</div>
                  </div>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs"
                  >
                    <option value="English">English</option>
                    <option value="English (India)">English (India)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--grey-border)] pt-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">Privacy</div>
                {[
                  {
                    label: 'Show profile in school directory',
                    desc: 'Allow school staff and classmates in your tenant to locate your name',
                    checked: showInDirectory,
                    onChange: setShowInDirectory,
                  },
                  {
                    label: 'Share chapter progress with faculty',
                    desc: 'Let assigned teachers track course and practice completion',
                    checked: shareProgressWithTeachers,
                    onChange: setShareProgressWithTeachers,
                  },
                  {
                    label: 'Allow parent/guardian academic digest',
                    desc: 'Enable linked guardians to inspect your weekly effort summary',
                    checked: allowParentDigest,
                    onChange: setAllowParentDigest,
                  },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex items-center justify-between gap-4 rounded-xl border border-[var(--grey-border)] p-3.5 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[11px] text-[var(--grey-text)]">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="h-4 w-4 accent-[var(--teal-900)]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--teal-500)] disabled:opacity-60 cursor-pointer"
                >
                  {savingPrefs ? 'Saving…' : 'Save Preferences'}
                </button>
              </div>
            </form>
          ) : section === 'sentinel' ? (
            <div className="space-y-5">
              <div className="classory-card p-6 flex flex-col sm:flex-row items-center gap-6">
                <div className="relative flex h-24 w-24 items-center justify-center shrink-0">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
                    <circle
                      cx="44"
                      cy="44"
                      r="36"
                      fill="none"
                      stroke="var(--grey-border)"
                      strokeWidth="8"
                    />
                    <circle
                      cx="44"
                      cy="44"
                      r="36"
                      fill="none"
                      stroke="var(--teal-500)"
                      strokeWidth="8"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <div className="text-lg font-bold font-mono-tabular">{settings?.securityScore ?? 1}/3</div>
                    <div className="text-[10px] text-[var(--grey-text)]">Checks</div>
                  </div>
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2 text-base font-bold">
                    <ShieldCheck className="h-5 w-5 text-[var(--teal-ink)]" />
                    <span>Sentinel Account Security</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1">
                    {[
                      { label: 'Verified Email', ok: settings?.securityChecks.emailVerified },
                      { label: 'Recovery Phone', ok: settings?.securityChecks.phoneAdded },
                      { label: 'Password Protected', ok: settings?.securityChecks.strongPassword },
                    ].map((chk) => (
                      <div
                        key={chk.label}
                        className="flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] px-3 py-2"
                      >
                        <CheckCircle2 className={`h-3.5 w-3.5 ${chk.ok ? 'text-emerald-600' : 'text-[var(--grey-text)]/40'}`} />
                        <span>{chk.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="classory-card p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <KeyRound className="h-4 w-4 text-[var(--teal-ink)]" />
                  <span>Change Password &amp; Rotate Sessions</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Current Password</label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">New Password (min 8 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Confirm Password</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void logoutAll()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--red)]/30 px-3.5 py-2 text-xs font-semibold text-[var(--red)] hover:bg-[var(--red-50)] cursor-pointer"
                  >
                    <ShieldOff className="h-3.5 w-3.5" />
                    <span>Sign out all devices</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingPwd}
                    className="classory-btn rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-500)] disabled:opacity-60 cursor-pointer"
                  >
                    {savingPwd ? 'Updating…' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          ) : section === 'certificates' ? (
            <div className="classory-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Earned School Certificates</h2>
                  <p className="text-xs text-[var(--grey-text)]">
                    Verifiable completion credentials unlocked from 100% completed courses.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Sheet</span>
                </button>
              </div>

              {!settings || settings.certificates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--grey-border)] p-8 text-center space-y-2">
                  <div className="text-sm font-semibold">No certificates issued yet</div>
                  <p className="text-xs text-[var(--grey-text)]">
                    Complete all chapters inside a course to unlock your certificate here.
                  </p>
                  <Link
                    to="/app/courses"
                    className="inline-block text-xs font-semibold text-[var(--teal-ink)] hover:underline"
                  >
                    Browse Courses →
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {settings.certificates.map((cert) => (
                    <div
                      key={cert.courseId}
                      className="rounded-2xl border border-[var(--teal-500)]/30 bg-[var(--teal-surface)]/40 p-5 space-y-2"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--teal-ink)]">
                        <Award className="h-4 w-4" />
                        <span>{cert.subject}</span>
                      </div>
                      <div className="text-base font-bold">{cert.courseTitle}</div>
                      <div className="text-xs text-[var(--grey-text)]">
                        Awarded to {user.name} · {tenant.name}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--grey-text)]">
                        Issued {cert.issuedAt.slice(0, 10)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="classory-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">School Notifications</h2>
                  <p className="text-xs text-[var(--grey-text)]">
                    Recent announcements, assignments, exam notices, and planner reminders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="rounded-xl border border-[var(--grey-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--grey-50)] cursor-pointer"
                >
                  Mark all read
                </button>
              </div>

              {notifications.length === 0 ? (
                <div className="text-xs text-[var(--grey-text)] py-6 text-center">You have no notifications yet.</div>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <Link
                      key={n.id}
                      to={n.href}
                      className={`block rounded-xl border p-3.5 transition-colors hover:border-[var(--teal-500)] ${
                        n.read
                          ? 'border-[var(--grey-border)] bg-[var(--surface-elevated)] opacity-80'
                          : 'border-[var(--teal-500)]/40 bg-[var(--teal-surface)]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{n.title}</span>
                        <span className="text-[10px] font-mono-tabular text-[var(--grey-text)]">
                          {n.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--grey-text)]">{n.body}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
