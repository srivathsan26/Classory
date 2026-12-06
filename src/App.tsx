import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BrandingAdminPage } from './pages/BrandingAdminPage';
import { ClassroomsPage } from './pages/ClassroomsPage';
import { ClayAiPage } from './pages/ClayAiPage';
import { CodeLoopPage } from './pages/CodeLoopPage';
import { ComingNextPage } from './pages/ComingNextPage';
import { CoursesPage } from './pages/CoursesPage';
import { DirectoryPage } from './pages/DirectoryPage';
import { DrivePage } from './pages/DrivePage';
import { ExamRunnerPage } from './pages/ExamRunnerPage';
import { GamificationPage } from './pages/GamificationPage';
import { GroupLibraryPage } from './pages/GroupLibraryPage';
import { LoginPage } from './pages/LoginPage';
import { NeetJeePage } from './pages/NeetJeePage';
import { ParentViewPage } from './pages/ParentViewPage';
import { PrincipalDashboard } from './pages/PrincipalDashboard';
import { ProctoringPage } from './pages/ProctoringPage';
import { QuestionBankPage } from './pages/QuestionBankPage';
import { StudentHomePage } from './pages/StudentHomePage';
import { TeacherExamsPage } from './pages/TeacherExamsPage';
import type { UserRole } from './shared/types';

const RoleHome: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'student') return <StudentHomePage />;
  if (user.role === 'parent') return <ParentViewPage />;
  if (user.role === 'teacher') return <TeacherExamsPage />;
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
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--grey-50)] text-sm text-[var(--grey-text)]">
        Loading school campus…
      </div>
    );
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
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--grey-50)] text-sm text-[var(--grey-text)]">
        Loading school campus…
      </div>
    );
  }
  return <Navigate to={user ? '/app' : '/login'} replace />;
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<LoginPage />} />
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
            <Route path="neet-jee" element={<NeetJeePage />} />
            <Route path="drive" element={<DrivePage />} />
            <Route path="codeloop" element={<CodeLoopPage />} />
            <Route path="coming-next" element={<ComingNextPage />} />
            <Route path="games" element={<GamificationPage />} />
            <Route path="clay" element={<ClayAiPage />} />
            <Route path="exams" element={<RoleExamsRoute />} />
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
            <Route
              path="question-bank"
              element={
                <RequireRole roles={['teacher', 'principal', 'correspondent']}>
                  <QuestionBankPage />
                </RequireRole>
              }
            />
            <Route
              path="analytics"
              element={
                <RequireRole roles={['teacher', 'principal', 'correspondent']}>
                  <AnalyticsPage />
                </RequireRole>
              }
            />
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
  );
}
