export type UserRole = 'principal' | 'teacher' | 'student' | 'parent' | 'correspondent';

export type PlanTier = 'enterprise_basic' | 'enterprise_premium';

export type QuestionType = 'mcq' | 'multi_select' | 'fill_blank' | 'descriptive';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface TenantBranding {
  id: string;
  name: string;
  shortName: string;
  subdomain: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  coralColor: string;
  hideClassoryBranding: boolean;
  aiEnabled: boolean;
  plan: PlanTier;
  allowSelfSignup: boolean;
  proctoringEnabled?: boolean;
  proctoringRetentionDays?: number;
  codeLoopEnabled?: boolean;
  groupId?: string;
  branchName?: string;
  isDemo?: boolean;
  privacyPolicyText?: string;
  termsOfServiceText?: string;
  policyVersion?: string;
}

export interface UserProfile {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  classLabel: string;
  streakDays: number;
  linkedStudentId?: string;
  emailVerified?: boolean;
}

export interface PracticeQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  chapter: string;
}

export interface PracticeSubmissionResult {
  score: number;
  total: number;
  percentage: number;
  newStreakDays: number;
  feedback: Array<{
    questionId: string;
    prompt: string;
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
}

export interface QuestionBankItem {
  id: string;
  tenantId: string;
  subject: string;
  chapter: string;
  difficulty: DifficultyLevel;
  yearTag: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  createdBy: string;
  createdAt: string;
}

export interface ExamSectionConfig {
  id: string;
  title: string;
  subject: string;
  marksPerQuestion: number;
  questionIds: string[];
}

export interface ExamSettings {
  durationMinutes: number;
  startAt: string;
  endAt: string;
  shuffleQuestions: boolean;
  negativeMarkFraction: number;
  antiCheatEnabled: boolean;
  tabSwitchLimit: number;
  sections: ExamSectionConfig[];
}

export interface GeneratedTest {
  id: string;
  tenantId: string;
  title: string;
  classLabel: string;
  subject: string;
  chapter: string;
  durationMinutes: number;
  questionIds: string[];
  questions: QuestionBankItem[];
  published: boolean;
  createdAt: string;
  settings?: ExamSettings;
}

export interface ExamAttemptSummary {
  id: string;
  testId: string;
  testTitle: string;
  userId: string;
  studentName: string;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  tabSwitches: number;
  sectionScores: Array<{ sectionTitle: string; earned: number; total: number }>;
  submittedAt: string;
}

export interface CourseChapter {
  id: string;
  title: string;
  kind: 'video' | 'pdf' | 'notes';
  durationLabel: string;
  summary: string;
  content: string;
  quizQuestion: {
    prompt: string;
    options: string[];
    correctIndex: number;
  };
}

export interface CourseItem {
  id: string;
  tenantId: string;
  title: string;
  subject: string;
  classLabel: string;
  category?: 'curriculum' | 'skill_programme';
  description: string;
  chapters: CourseChapter[];
  completedChapterIds: string[];
  progressPercent: number;
  certificateIssuedAt: string | null;
  createdBy: string;
}

export interface LearningPathItem {
  id: string;
  tenantId: string;
  title: string;
  description: string;
  credentialTitle: string;
  courseIds: string[];
  courses: Array<{ id: string; title: string; completed: boolean }>;
  progressPercent: number;
  earned: boolean;
}

export interface GamificationOverview {
  xp: number;
  streakDays: number;
  gamesWon: number;
  rank: number;
  trophies: Array<{ id: string; title: string; description: string; earned: boolean }>;
  leaderboard: Array<{ userId: string; name: string; classLabel: string; xp: number; streakDays: number }>;
}

export interface DeepAnalyticsData {
  summary: {
    overallMasteryPercent: number;
    earlyWarningStudents: number;
    examsCompleted: number;
    avgIntegrityScore: number;
  };
  chapterHeatmap: Array<{
    subject: string;
    chapter: string;
    classLabel: string;
    masteryPercent: number;
    attempts: number;
    flagged: boolean;
  }>;
  earlyWarningList: Array<{
    studentId: string;
    studentName: string;
    classLabel: string;
    avgPercent: number;
    weakestChapter: string;
    missedPracticeDays: number;
    alertSent: boolean;
  }>;
  recentExamAttempts: ExamAttemptSummary[];
}

export interface LessonNote {
  id: string;
  tenantId: string;
  subject: string;
  chapter: string;
  classLabel: string;
  title: string;
  content: string;
  teacherName: string;
  updatedAt: string;
}

export interface ClayMessage {
  id: string;
  role: 'student' | 'clay';
  text: string;
  sourceLesson?: string;
  createdAt: string;
}

export interface ClassroomPost {
  id: string;
  tenantId: string;
  classLabel: string;
  subject: string;
  kind: 'announcement' | 'assignment' | 'doubt';
  authorName: string;
  authorRole: UserRole;
  title: string;
  body: string;
  createdAt: string;
}

export interface PrincipalOverviewData {
  range: 'week' | 'month';
  kpis: {
    practisingPercent: number;
    testsTaken: number;
    needAttention: number;
  };
  practiceByClass: Array<{
    classLabel: string;
    percent: number;
    isWeakest: boolean;
  }>;
  flaggedToday: Array<{
    classSubject: string;
    flaggedCount: number;
  }>;
  classRows: Array<{
    classSubject: string;
    avgPercent: number;
    statusLabel: string;
    flaggedCount: number;
  }>;
  branches: Array<{
    name: string;
    practisingPercent: number;
    avgPercent: number;
    activeStudents: number;
  }>;
}

export interface ParentOverviewData {
  studentName: string;
  classLabel: string;
  monthlyDeltaPercent: number;
  testsCompleted: number;
  testsTotal: number;
  practisedDays: number;
  subjects: Array<{
    subject: string;
    percent: number;
  }>;
  weeklyEffortMinutes: Array<{
    day: string;
    minutes: number;
  }>;
  recentNote: string;
}

export interface GradingReportData {
  testTitle: string;
  classLabel: string;
  subject: string;
  avgPercent: number;
  chapters: Array<{
    chapter: string;
    percent: number;
    reteach: boolean;
  }>;
  submissions: Array<{
    id: string;
    studentName: string;
    questionPrompt: string;
    studentAnswer: string;
    referenceAnswer: string;
    maxMarks: number;
    awardedMarks: number;
    feedback: string;
    conceptGap: string;
    gradedBy: 'ai' | 'pending';
  }>;
}

export interface DemoLeadInput {
  schoolName: string;
  contactName: string;
  phone: string;
  email: string;
  planInterest: PlanTier;
  notes?: string;
}

// Phase 3A: NEET & JEE Content Library
export type CompetitiveTrackId = 'NEET' | 'JEE';

export interface CompetitiveNote {
  id: string;
  track: CompetitiveTrackId;
  subject: string;
  chapter: string;
  classLabel: string;
  title: string;
  ncertMapping: string;
  summary: string;
  content: string;
  isSample: boolean;
  updatedBy: string;
}

export interface CompetitiveQuestion {
  id: string;
  track: CompetitiveTrackId;
  subject: string;
  chapter: string;
  classLabel: string;
  difficulty: DifficultyLevel;
  yearTag: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  solution: string;
  isSample: boolean;
}

export interface CompetitiveAssessment {
  id: string;
  track: CompetitiveTrackId;
  kind: 'chapter_test' | 'unit_test' | 'full_mock';
  title: string;
  patternLabel: string;
  durationMinutes: number;
  maxMarks: number;
  scheduleTag: string;
  questionCount: number;
  isSample: boolean;
  questions: CompetitiveQuestion[];
}

export interface CompetitiveBatchReport {
  track: CompetitiveTrackId;
  batchTitle: string;
  studentCount: number;
  avgScorePercent: number;
  weakestChapters: Array<{ chapter: string; subject: string; avgPercent: number; studentsBelow: number }>;
  studentWeaknesses: Array<{ studentName: string; avgPercent: number; weakChapters: string[] }>;
}

export interface CompetitiveOverviewData {
  premiumActive: boolean;
  adoptedTracks: CompetitiveTrackId[];
  notes: CompetitiveNote[];
  questions: CompetitiveQuestion[];
  assessments: CompetitiveAssessment[];
  batchReports: CompetitiveBatchReport[];
}

// Phase 3B: Multi-Campus Group Library & Student Transfer
export interface GroupBranchMetrics {
  tenantId: string;
  branchName: string;
  schoolName: string;
  subdomain: string;
  practisingPercent: number;
  avgScorePercent: number;
  flaggedStudents: number;
  testsTaken: number;
  activeStudents: number;
}

export interface GroupLibraryAsset {
  id: string;
  groupId: string;
  kind: 'course' | 'test' | 'question';
  title: string;
  subject: string;
  classLabel: string;
  summary: string;
  sharedToBranches: string[];
  createdBy: string;
  createdAt: string;
}

export interface StudentTransferRecord {
  id: string;
  groupId: string;
  studentId: string;
  studentName: string;
  fromTenantId: string;
  fromBranchName: string;
  toTenantId: string;
  toBranchName: string;
  preservedRecordsCount: number;
  transferredBy: string;
  transferredAt: string;
}

export interface GroupOverviewData {
  groupId: string;
  groupName: string;
  branches: GroupBranchMetrics[];
  libraryAssets: GroupLibraryAsset[];
  students: Array<{ id: string; name: string; tenantId: string; branchName: string; classLabel: string; streakDays: number }>;
  transfers: StudentTransferRecord[];
}

// Phase 3C: Drive (School + Teacher Personal Storage)
export type DriveScope = 'school' | 'personal';

export interface DriveFolder {
  id: string;
  tenantId: string;
  ownerUserId: string;
  scope: DriveScope;
  name: string;
  createdAt: string;
}

export interface DriveFileItem {
  id: string;
  tenantId: string;
  ownerUserId: string;
  ownerName: string;
  scope: DriveScope;
  folderId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sharedToClass: string;
  storageBackend: 'local_tenant_store' | 'gcs_bucket';
  signedUrl: string;
  createdAt: string;
}

// Phase 3D: CodeLoop Coding Lab
export type CodeLanguage = 'python' | 'java' | 'cpp' | 'javascript';

export interface CodingTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface CodingProblem {
  id: string;
  tenantId: string;
  title: string;
  language: CodeLanguage;
  difficulty: DifficultyLevel;
  classLabel: string;
  prompt: string;
  starterCode: string;
  testCases: CodingTestCase[];
  createdBy: string;
  createdAt: string;
}

export interface CodingSubmissionResult {
  id: string;
  problemId: string;
  language: CodeLanguage;
  mode: 'external_runner' | 'judge0' | 'mock_runner' | 'unconfigured';
  runnerConfigured: boolean;
  message: string;
  passedCount: number;
  totalCount: number;
  cases: Array<{
    id: string;
    index: number;
    isHidden: boolean;
    input: string;
    expectedOutput: string;
    actualOutput: string;
    passed: boolean;
  }>;
  submittedAt: string;
}

// Phase 3E: Proctored Exams Add-on
export interface ProctorEvent {
  timestamp: string;
  type: 'consent_granted' | 'webcam_snapshot' | 'tab_switch' | 'window_blur' | 'fullscreen_exit';
  detail: string;
  flagged: boolean;
}

export interface ProctoringSnapshot {
  id: string;
  capturedAt: string;
  signedUrl: string;
  flagged: boolean;
  note: string;
}

export interface ProctoringAttemptRecord {
  id: string;
  tenantId: string;
  examId: string;
  examTitle: string;
  userId: string;
  studentName: string;
  consentGiven: boolean;
  retentionDays: number;
  flaggedMomentsCount: number;
  events: ProctorEvent[];
  snapshots: ProctoringSnapshot[];
  reviewedStatus: 'pending' | 'cleared' | 'flagged';
  submittedAt: string;
}

// Hardening: Consent, Audit Logs, Exam Drafts, CSV Import
export type ConsentScope = 'school_proctoring' | 'parent_proctoring' | 'privacy_policy';

export interface ConsentRecord {
  id: string;
  tenantId: string;
  userId: string;
  studentId: string;
  actorRole: UserRole;
  scope: ConsentScope;
  policyVersion: string;
  consented: boolean;
  detail: string;
  consentedAt: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ExamDraftState {
  testId: string;
  answers: Record<string, string>;
  tabSwitches: number;
  startedAt: string;
  updatedAt: string;
  submittedAttemptId: string | null;
}

export interface CsvImportSummary {
  importedCount: number;
  skippedCount: number;
  parentsLinkedCount: number;
  errors: Array<{ row: number; message: string }>;
  createdStudents: Array<{ id: string; name: string; email: string; classLabel: string; verifyToken?: string }>;
}

