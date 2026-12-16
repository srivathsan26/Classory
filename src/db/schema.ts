import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from 'drizzle-orm/pg-core';

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  subdomain: text('subdomain').notNull().unique(),
  logoUrl: text('logo_url').notNull().default(''),
  primaryColor: text('primary_color').notNull().default('#1A6560'),
  accentColor: text('accent_color').notNull().default('#2BA89A'),
  coralColor: text('coral_color').notNull().default('#F4A582'),
  hideClassoryBranding: boolean('hide_classory_branding').notNull().default(false),
  aiEnabled: boolean('ai_enabled').notNull().default(true),
  plan: text('plan').notNull().default('enterprise_premium'),
  allowSelfSignup: boolean('allow_self_signup').notNull().default(true),
  proctoringEnabled: boolean('proctoring_enabled').notNull().default(false),
  proctoringRetentionDays: integer('proctoring_retention_days').notNull().default(30),
  codeLoopEnabled: boolean('code_loop_enabled').notNull().default(true),
  groupId: text('group_id').notNull().default(''),
  branchName: text('branch_name').notNull().default('Main campus'),
  isDemo: boolean('is_demo').notNull().default(false),
  privacyPolicyText: text('privacy_policy_text').notNull().default(''),
  termsOfServiceText: text('terms_of_service_text').notNull().default(''),
  policyVersion: text('policy_version').notNull().default('2026.1'),
  createdAt: text('created_at').notNull(),
});

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    uid: text('uid').unique(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull().default(''),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull(),
    classLabel: text('class_label').notNull().default(''),
    streakDays: integer('streak_days').notNull().default(0),
    linkedStudentId: text('linked_student_id'),
    emailVerified: boolean('email_verified').notNull().default(false),
    sessionVersion: integer('session_version').notNull().default(1),
    bio: text('bio').notNull().default(''),
    location: text('location').notNull().default(''),
    designation: text('designation').notNull().default(''),
    department: text('department').notNull().default(''),
    subjectsTaughtJson: text('subjects_taught_json').notNull().default('[]'),
    assignedClassesJson: text('assigned_classes_json').notNull().default('[]'),
    preferencesJson: text('preferences_json').notNull().default('{}'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_users_tenant_email').on(table.tenantId, table.email),
    index('idx_users_tenant_role').on(table.tenantId, table.role),
  ]
);

export const lessons = pgTable('lessons', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id),
  subject: text('subject').notNull(),
  chapter: text('chapter').notNull(),
  classLabel: text('class_label').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  teacherName: text('teacher_name').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const questions = pgTable(
  'questions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    subject: text('subject').notNull(),
    chapter: text('chapter').notNull(),
    difficulty: text('difficulty').notNull(),
    yearTag: text('year_tag').notNull(),
    type: text('type').notNull(),
    prompt: text('prompt').notNull(),
    optionsJson: text('options_json').notNull(),
    correctAnswer: text('correct_answer').notNull(),
    explanation: text('explanation').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_questions_tenant').on(table.tenantId)]
);

export const tests = pgTable(
  'tests',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    title: text('title').notNull(),
    classLabel: text('class_label').notNull(),
    subject: text('subject').notNull(),
    chapter: text('chapter').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    questionIdsJson: text('question_ids_json').notNull(),
    published: boolean('published').notNull().default(true),
    settingsJson: text('settings_json'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_tests_tenant').on(table.tenantId)]
);

export const practiceCompletions = pgTable('practice_completions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  practiceDate: text('practice_date').notNull(),
  chapter: text('chapter').notNull(),
  score: integer('score').notNull(),
  total: integer('total').notNull(),
  createdAt: text('created_at').notNull(),
});

export const clayMessages = pgTable('clay_messages', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  role: text('role').notNull(),
  text: text('text').notNull(),
  sourceLesson: text('source_lesson'),
  createdAt: text('created_at').notNull(),
});

export const classroomPosts = pgTable('classroom_posts', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  classLabel: text('class_label').notNull(),
  subject: text('subject').notNull(),
  kind: text('kind').notNull(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull(),
});

export const gradingSubmissions = pgTable('grading_submissions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  testTitle: text('test_title').notNull(),
  classLabel: text('class_label').notNull(),
  subject: text('subject').notNull(),
  studentName: text('student_name').notNull(),
  questionPrompt: text('question_prompt').notNull(),
  studentAnswer: text('student_answer').notNull(),
  referenceAnswer: text('reference_answer').notNull(),
  maxMarks: integer('max_marks').notNull(),
  awardedMarks: integer('awarded_marks').notNull(),
  feedback: text('feedback').notNull(),
  conceptGap: text('concept_gap').notNull(),
  gradedBy: text('graded_by').notNull(),
});

export const demoLeads = pgTable('demo_leads', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().default(''),
  schoolName: text('school_name').notNull(),
  contactName: text('contact_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  planInterest: text('plan_interest').notNull(),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('new'),
  notificationTarget: text('notification_target').notNull(),
  notificationStatus: text('notification_status').notNull(),
  createdAt: text('created_at').notNull(),
});

export const examAttempts = pgTable(
  'exam_attempts',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    testId: text('test_id').notNull(),
    testTitle: text('test_title').notNull(),
    userId: text('user_id').notNull(),
    studentName: text('student_name').notNull(),
    score: doublePrecision('score').notNull(),
    maxScore: doublePrecision('max_score').notNull(),
    percentage: integer('percentage').notNull(),
    correctCount: integer('correct_count').notNull(),
    wrongCount: integer('wrong_count').notNull(),
    tabSwitches: integer('tab_switches').notNull().default(0),
    sectionScoresJson: text('section_scores_json').notNull(),
    answersJson: text('answers_json').notNull(),
    idempotencyKey: text('idempotency_key'),
    submittedAt: text('submitted_at').notNull(),
  },
  (table) => [
    index('idx_exam_attempts_tenant_user').on(table.tenantId, table.userId),
    index('idx_exam_attempts_idempotency').on(table.tenantId, table.userId, table.testId, table.idempotencyKey),
  ]
);

export const courses = pgTable('courses', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  classLabel: text('class_label').notNull(),
  category: text('category').notNull().default('curriculum'),
  description: text('description').notNull(),
  chaptersJson: text('chapters_json').notNull(),
  visibility: text('visibility').notNull().default('school'),
  language: text('language').notNull().default('English'),
  instructorName: text('instructor_name').notNull().default(''),
  published: boolean('published').notNull().default(true),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

export const courseProgress = pgTable('course_progress', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  courseId: text('course_id').notNull(),
  userId: text('user_id').notNull(),
  completedChaptersJson: text('completed_chapters_json').notNull(),
  certificateIssuedAt: text('certificate_issued_at'),
  updatedAt: text('updated_at').notNull(),
});

export const learningPaths = pgTable('learning_paths', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  credentialTitle: text('credential_title').notNull(),
  courseIdsJson: text('course_ids_json').notNull(),
  skillsJson: text('skills_json').notNull().default('[]'),
  studyDurationDays: integer('study_duration_days').notNull().default(30),
  pageDesign: text('page_design').notNull().default('soft'),
  colorPreset: text('color_preset').notNull().default('teal'),
  published: boolean('published').notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const plannerItems = pgTable(
  'planner_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    kind: text('kind').notNull().default('event'), // 'event' | 'task'
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    scheduledDate: text('scheduled_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull().default('09:00'),
    endTime: text('end_time').notNull().default('10:00'),
    sharedWithSchool: boolean('shared_with_school').notNull().default(false),
    completed: boolean('completed').notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_planner_tenant_date').on(table.tenantId, table.scheduledDate)]
);

export const skillTopics = pgTable(
  'skill_topics',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    title: text('title').notNull(),
    subject: text('subject').notNull(),
    classLabel: text('class_label').notNull(),
    lessonsCount: integer('lessons_count').notNull().default(4),
    active: boolean('active').notNull().default(true),
    dailyChallengeDate: text('daily_challenge_date').notNull().default(''),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_skill_topics_tenant').on(table.tenantId)]
);

export const gamificationStats = pgTable('gamification_stats', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  userId: text('user_id').notNull(),
  xp: integer('xp').notNull().default(0),
  gamesWon: integer('games_won').notNull().default(0),
  trophiesJson: text('trophies_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const studentAlerts = pgTable('student_alerts', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  studentId: text('student_id').notNull(),
  studentName: text('student_name').notNull(),
  teacherName: text('teacher_name').notNull(),
  chapter: text('chapter').notNull(),
  message: text('message').notNull(),
  createdAt: text('created_at').notNull(),
});

export const competitiveNotes = pgTable('competitive_notes', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  track: text('track').notNull(),
  subject: text('subject').notNull(),
  chapter: text('chapter').notNull(),
  classLabel: text('class_label').notNull(),
  title: text('title').notNull(),
  ncertMapping: text('ncert_mapping').notNull(),
  summary: text('summary').notNull(),
  content: text('content').notNull(),
  isSample: boolean('is_sample').notNull().default(true),
  updatedBy: text('updated_by').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const competitiveQuestions = pgTable('competitive_questions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  track: text('track').notNull(),
  subject: text('subject').notNull(),
  chapter: text('chapter').notNull(),
  classLabel: text('class_label').notNull(),
  difficulty: text('difficulty').notNull(),
  yearTag: text('year_tag').notNull(),
  prompt: text('prompt').notNull(),
  optionsJson: text('options_json').notNull(),
  correctAnswer: text('correct_answer').notNull(),
  solution: text('solution').notNull(),
  isSample: boolean('is_sample').notNull().default(true),
});

export const competitiveAssessments = pgTable('competitive_assessments', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  track: text('track').notNull(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  patternLabel: text('pattern_label').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  maxMarks: integer('max_marks').notNull(),
  scheduleTag: text('schedule_tag').notNull(),
  questionIdsJson: text('question_ids_json').notNull(),
  isSample: boolean('is_sample').notNull().default(true),
});

export const competitiveAdoptedTracks = pgTable(
  'competitive_adopted_tracks',
  {
    tenantId: text('tenant_id').notNull(),
    track: text('track').notNull(),
    adoptedAt: text('adopted_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.track] })]
);

export const schoolGroups = pgTable('school_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull(),
});

export const groupLibraryAssets = pgTable('group_library_assets', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  classLabel: text('class_label').notNull(),
  summary: text('summary').notNull(),
  sharedToBranchesJson: text('shared_to_branches_json').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

export const studentTransfers = pgTable('student_transfers', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull(),
  studentId: text('student_id').notNull(),
  studentName: text('student_name').notNull(),
  fromTenantId: text('from_tenant_id').notNull(),
  fromBranchName: text('from_branch_name').notNull(),
  toTenantId: text('to_tenant_id').notNull(),
  toBranchName: text('to_branch_name').notNull(),
  preservedRecordsCount: integer('preserved_records_count').notNull(),
  transferredBy: text('transferred_by').notNull(),
  transferredAt: text('transferred_at').notNull(),
});

export const driveFolders = pgTable('drive_folders', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  ownerUserId: text('owner_user_id').notNull(),
  scope: text('scope').notNull(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull(),
});

export const driveFiles = pgTable('drive_files', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  ownerUserId: text('owner_user_id').notNull(),
  ownerName: text('owner_name').notNull(),
  scope: text('scope').notNull(),
  folderId: text('folder_id'),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sharedToClass: text('shared_to_class').notNull().default(''),
  storagePath: text('storage_path').notNull(),
  storageBackend: text('storage_backend').notNull().default('postgres_blob_store'),
  createdAt: text('created_at').notNull(),
});

export const codingProblems = pgTable('coding_problems', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  title: text('title').notNull(),
  language: text('language').notNull(),
  difficulty: text('difficulty').notNull(),
  classLabel: text('class_label').notNull(),
  prompt: text('prompt').notNull(),
  starterCode: text('starter_code').notNull(),
  testCasesJson: text('test_cases_json').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

export const codingSubmissions = pgTable('coding_submissions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  problemId: text('problem_id').notNull(),
  userId: text('user_id').notNull(),
  language: text('language').notNull(),
  code: text('code').notNull(),
  mode: text('mode').notNull(),
  passedCount: integer('passed_count').notNull(),
  totalCount: integer('total_count').notNull(),
  casesJson: text('cases_json').notNull(),
  submittedAt: text('submitted_at').notNull(),
});

export const proctoringAttempts = pgTable('proctoring_attempts', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  examId: text('exam_id').notNull(),
  examTitle: text('exam_title').notNull(),
  userId: text('user_id').notNull(),
  studentName: text('student_name').notNull(),
  consentGiven: boolean('consent_given').notNull().default(false),
  retentionDays: integer('retention_days').notNull().default(30),
  flaggedMomentsCount: integer('flagged_moments_count').notNull().default(0),
  eventsJson: text('events_json').notNull(),
  snapshotsJson: text('snapshots_json').notNull(),
  reviewedStatus: text('reviewed_status').notNull().default('pending'),
  submittedAt: text('submitted_at').notNull(),
});

export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  timestampsJson: text('timestamps_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const storageBlobs = pgTable('storage_blobs', {
  objectKey: text('object_key').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  retentionExpiresAt: text('retention_expires_at'),
  createdAt: text('created_at').notNull(),
});

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    tenantId: text('tenant_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    kind: text('kind').notNull(), // 'email_verify' | 'password_reset'
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_auth_tokens_hash_kind').on(table.tokenHash, table.kind)]
);

export const consentRecords = pgTable(
  'consent_records',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    studentId: text('student_id').notNull(),
    actorRole: text('actor_role').notNull(),
    scope: text('scope').notNull(), // 'school_proctoring' | 'parent_proctoring' | 'privacy_policy'
    policyVersion: text('policy_version').notNull(),
    consented: boolean('consented').notNull().default(true),
    detail: text('detail').notNull().default(''),
    consentedAt: text('consented_at').notNull(),
  },
  (table) => [index('idx_consent_tenant_student').on(table.tenantId, table.studentId, table.scope)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    detailsJson: text('details_json').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_audit_logs_tenant_created').on(table.tenantId, table.createdAt)]
);

export const examDrafts = pgTable(
  'exam_drafts',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    testId: text('test_id').notNull(),
    userId: text('user_id').notNull(),
    answersJson: text('answers_json').notNull(),
    tabSwitches: integer('tab_switches').notNull().default(0),
    startedAt: text('started_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    submittedAttemptId: text('submitted_attempt_id'),
  },
  (table) => [index('idx_exam_drafts_lookup').on(table.tenantId, table.testId, table.userId)]
);

export const timetableEntries = pgTable(
  'timetable_entries',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    classLabel: text('class_label').notNull().default(''),
    weekday: text('weekday').notNull(),
    periodNumber: integer('period_number').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    subject: text('subject').notNull(),
    teacherName: text('teacher_name').notNull().default(''),
    room: text('room').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_timetable_tenant_user').on(table.tenantId, table.userId)]
);

export const tutoringSessions = pgTable(
  'tutoring_sessions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    studentId: text('student_id').notNull(),
    studentName: text('student_name').notNull(),
    teacherId: text('teacher_id').notNull(),
    teacherName: text('teacher_name').notNull(),
    classLabel: text('class_label').notNull().default(''),
    subject: text('subject').notNull(),
    topic: text('topic').notNull(),
    scheduledFor: text('scheduled_for').notNull(),
    status: text('status').notNull().default('scheduled'),
    notes: text('notes').notNull().default(''),
    aiStudyPlan: text('ai_study_plan').notNull().default(''),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_tutoring_tenant_status').on(table.tenantId, table.status)]
);

export const classroomSections = pgTable(
  'classroom_sections',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    gradeLabel: text('grade_label').notNull(),
    sectionLabel: text('section_label').notNull(),
    classLabel: text('class_label').notNull(),
    subjectFocus: text('subject_focus').notNull().default('All Subjects'),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_classroom_sections_tenant').on(table.tenantId)]
);

