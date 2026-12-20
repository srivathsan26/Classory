import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppShell } from './components/AppShell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BrandingAdminPage } from './pages/BrandingAdminPage';
import { ClassroomsPage } from './pages/ClassroomsPage';
import { CodeLoopPage } from './pages/CodeLoopPage';
import { ComingNextPage } from './pages/ComingNextPage';
import { CoursesPage } from './pages/CoursesPage';
import { DirectoryPage } from './pages/DirectoryPage';
import { DrivePage } from './pages/DrivePage';
import { ExamRunnerPage } from './pages/ExamRunnerPage';
import { GroupLibraryPage } from './pages/GroupLibraryPage';
import { LearningPathsPage } from './pages/LearningPathsPage';
import { LoginPage } from './pages/LoginPage';
import { MonkAiPage } from './pages/MonkAiPage';
import { ParentViewPage } from './pages/ParentViewPage';
import { PlannersPage } from './pages/PlannersPage';
import { PrincipalDashboard } from './pages/PrincipalDashboard';
import { ProctoringPage } from './pages/ProctoringPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { QuestionBankPage } from './pages/QuestionBankPage';
import { SkillTestPage } from './pages/SkillTestPage';
import { StudentHomePage } from './pages/StudentHomePage';
import { TeacherDashboardPage } from './pages/TeacherDashboardPage';
import { TeacherExamsPage } from './pages/TeacherExamsPage';
import { TimetablePage } from './pages/TimetablePage';
import { TutoringPage } from './pages/TutoringPage';
import type { UserRole } from './shared/types';

const CampusLoadingScreen: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[var(--surface-canvas)] px-4">
    <div className="classory-card px-6 py-5 flex items-center gap-3.5 animate-classory-enter">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
        <BookOpen className="h-5 w-5" />
      </div>
      <div>
        <div className="text-sm font-bold text-[var(--ink)]">Opening school workspace</div>
        <div className="text-xs text-[var(--grey-text)]">Loading campus records…</div>
      </div>
    </div>
  </div>
);

const RoleHome: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student') return <StudentHomePage />;
  if (user.role === 'parent') return <ParentViewPage />;
  if (user.role === 'teacher') return <TeacherDashboardPage />;
  return <PrincipalDashboard />;
};

const RoleExamsRoute: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student') return <ExamRunnerPage />;
  if (user.role === 'teacher' || user.role === 'principal' || user.role === 'correspondent') {
    return <TeacherExamsPage />;
  }
  return <Navigate to="/app" replace />;
};

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return <CampusLoadingScreen />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const RequireRole: React.FC<{ roles: UserRole[]; children: React.ReactNode }> = ({ roles, children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return <CampusLoadingScreen />;
  }
  return <Navigate to={user ? '/app' : '/login'} replace />;
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<LoginPage />} />
            <Route path="/register-school" element={<LoginPage />} />
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<RoleHome />} />
              <Route path="classrooms" element={<ClassroomsPage />} />
              <Route path="classrooms/:subjectKey" element={<ClassroomsPage />} />
              <Route path="practice" element={<StudentHomePage startPracticeOpen />} />
              <Route path="courses" element={<CoursesPage />} />
              <Route path="learning-paths" element={<LearningPathsPage />} />
              <Route path="skill-test" element={<SkillTestPage />} />
              <Route path="planners" element={<PlannersPage />} />
              <Route path="profile" element={<ProfileSettingsPage />} />
              <Route path="drive" element={<DrivePage />} />
              <Route path="codeloop" element={<CodeLoopPage />} />
              <Route path="coming-next" element={<ComingNextPage />} />
              <Route path="monk-ai" element={<MonkAiPage />} />
              <Route path="clay" element={<Navigate to="/app/monk-ai" replace />} />
              <Route path="timetable" element={<TimetablePage />} />
              <Route path="exams" element={<RoleExamsRoute />} />
              <Route path="space/question-bank" element={<QuestionBankPage />} />
              <Route path="space/drive" element={<DrivePage />} />
              <Route
                path="space/tutoring"
                element={
                  <RequireRole roles={['teacher', 'principal', 'correspondent']}>
                    <TutoringPage />
                  </RequireRole>
                }
              />
              <Route path="space/analytics" element={<AnalyticsPage />} />
              <Route
                path="proctoring"
                element={
                  <RequireRole roles={['teacher', 'principal', 'correspondent']}>
                    <ProctoringPage />
                  </RequireRole>
                }
              />
              <Route
                path="group"
                element={
                  <RequireRole roles={['principal', 'correspondent']}>
                    <GroupLibraryPage />
                  </RequireRole>
                }
              />
              <Route path="question-bank" element={<QuestionBankPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route
                path="directory"
                element={
                  <RequireRole roles={['teacher', 'principal', 'correspondent']}>
                    <DirectoryPage />
                  </RequireRole>
                }
              />
              <Route
                path="branding"
                element={
                  <RequireRole roles={['principal', 'correspondent']}>
                    <BrandingAdminPage />
                  </RequireRole>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
          <OfflineIndicator />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
