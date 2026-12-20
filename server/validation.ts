import type { Request, Response } from 'express';
import { z } from 'zod';

export function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown,
  res: Response
): T | null {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || 'body';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    const firstMessage = result.error.issues[0]?.message || 'Validation failed.';
    res.status(400).json({ error: firstMessage, fieldErrors });
    return null;
  }
  return result.data;
}

export function validateBody<T>(schema: z.ZodType<T>, req: Request, res: Response): T | null {
  return parseWithSchema(schema, req.body ?? {}, res);
}

export const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Email or phone number is required.').max(160),
  password: z.string().min(1, 'Password is required.').max(200),
  tenantId: z.string().trim().max(80).optional(),
  schoolSubdomain: z.string().trim().max(120).optional(),
});

export const registerSchoolSchema = z.object({
  schoolName: z.string().trim().min(2, 'School full name is required (min 2 characters).').max(100),
  shortName: z.string().trim().max(24).optional().default(''),
  subdomain: z.string().trim().min(3, 'School web address / subdomain is required.').max(120),
  board: z.enum(['CBSE', 'ICSE', 'State Board', 'IB / Cambridge', 'Autonomous']).default('CBSE'),
  cityAddress: z.string().trim().min(2, 'Campus city or address is required.').max(200),
  officialEmail: z.string().trim().email('Provide a valid school email address.').max(160).optional().or(z.literal('')),
  officialPhone: z.string().trim().max(40).optional().default(''),
  plan: z.enum(['enterprise_basic', 'enterprise_premium']).default('enterprise_premium'),
  primaryColor: z.string().trim().max(20).optional().default('#1A6560'),
  logoUrl: z.string().trim().max(500_000).optional().default(''),
  aiEnabled: z.boolean().default(true),
  allowSelfSignup: z.boolean().default(true),
  codeLoopEnabled: z.boolean().default(true),
  adminName: z.string().trim().min(2, 'Administrator full name is required.').max(120),
  adminRole: z.enum(['principal', 'correspondent']).default('principal'),
  adminEmail: z.string().trim().email('Provide a valid administrator email address.').max(160),
  adminPhone: z.string().trim().max(40).optional().default(''),
  adminPassword: z.string().min(8, 'Administrator password must be at least 8 characters.').max(200),
});

export const createMemberSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required (at least 2 characters).').max(120),
  email: z.string().trim().email('Provide a valid email address.').max(160),
  phone: z.string().trim().max(40).optional().default(''),
  role: z.enum(['student', 'teacher', 'parent', 'principal', 'correspondent']).default('student'),
  classLabel: z.string().trim().max(60).optional().default(''),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(200)
    .optional()
    .or(z.literal('')),
  parentName: z.string().trim().max(120).optional().default(''),
  parentEmail: z.string().trim().email('Parent email must be valid.').optional().or(z.literal('')),
  studentEmail: z.string().trim().email('Student email must be valid.').optional().or(z.literal('')),
  assignedClasses: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

export const memberCsvImportSchema = z.object({
  csv: z.string().trim().min(5, 'Paste CSV rows to import.').max(500_000),
  defaultRole: z.enum(['student', 'teacher', 'parent']).default('student'),
});

export const googleAuthSchema = z.object({
  idToken: z.string().trim().min(10, 'Missing Google sign-in token.'),
  tenantId: z.string().trim().max(80).optional(),
  schoolSubdomain: z.string().trim().max(120).optional(),
});

export const signupSchema = z.object({
  tenantId: z.string().trim().max(80).optional(),
  schoolSubdomain: z.string().trim().max(120).optional(),
  name: z.string().trim().min(2, 'Provide your full name (at least 2 characters).').max(120),
  email: z.string().trim().email('Provide a valid email address.').max(160),
  phone: z.string().trim().max(40).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
  role: z.enum(['student', 'teacher', 'parent']).default('student'),
  classLabel: z.string().trim().max(60).optional().default(''),
  studentEmail: z.string().trim().email('Student email must be valid.').optional().or(z.literal('')),
});

export const bootstrapAdminSchema = z.object({
  tenantId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2, 'Administrator name is required.').max(120),
  email: z.string().trim().email('Provide a valid email address.').max(160),
  phone: z.string().trim().max(40).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
  role: z.enum(['principal', 'correspondent']).default('principal'),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(10, 'Verification token is required.').max(256),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Provide a valid email address.').max(160),
  tenantId: z.string().trim().max(80).optional(),
  schoolSubdomain: z.string().trim().max(120).optional(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Reset token is required.').max(256),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(200),
});

export const brandingUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  shortName: z.string().trim().min(1).max(24).optional(),
  subdomain: z.string().trim().min(3).max(120).optional(),
  logoUrl: z.string().trim().max(500_000).optional(),
  primaryColor: z.string().trim().max(20).optional(),
  accentColor: z.string().trim().max(20).optional(),
  coralColor: z.string().trim().max(20).optional(),
  hideClassoryBranding: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  plan: z.enum(['enterprise_basic', 'enterprise_premium']).optional(),
  allowSelfSignup: z.boolean().optional(),
  proctoringEnabled: z.boolean().optional(),
  proctoringRetentionDays: z.coerce.number().int().min(1).max(365).optional(),
  codeLoopEnabled: z.boolean().optional(),
  privacyPolicyText: z.string().max(20_000).optional(),
  termsOfServiceText: z.string().max(20_000).optional(),
  policyVersion: z.string().trim().min(1).max(40).optional(),
});

export const csvImportSchema = z.object({
  csv: z.string().trim().min(5, 'Paste CSV student rows to import.').max(500_000),
});

export const linkParentSchema = z.object({
  parentEmail: z.string().trim().email('Valid parent email is required.').max(160),
  parentName: z.string().trim().min(2).max(120).optional(),
  parentPhone: z.string().trim().max(40).optional().default(''),
  studentId: z.string().trim().min(1, 'Select a student to link.').max(80),
});

export const consentSchema = z.object({
  scope: z.enum(['school_proctoring', 'parent_proctoring', 'privacy_policy']),
  studentId: z.string().trim().max(80).optional().default('school'),
  consented: z.boolean().default(true),
  policyVersion: z.string().trim().max(40).optional(),
  detail: z.string().trim().max(400).optional().default(''),
});

export const practiceSubmitSchema = z.object({
  selectedIndices: z.array(z.number().int().min(-1).max(20)).max(50),
});

export const clayAskSchema = z.object({
  question: z.string().trim().min(1, 'Please enter a valid question.').max(800, 'Question exceeds 800 characters.'),
});

export const monkAskSchema = z.object({
  mode: z
    .enum(['assignment_work', 'daily_quiz', 'chat', 'question_paper', 'quiz', 'teaching_material'])
    .default('chat'),
  prompt: z.string().trim().min(1, 'Please enter a prompt or question.').max(2500, 'Prompt exceeds 2500 characters.'),
  subject: z.string().trim().max(80).optional().default(''),
  chapter: z.string().trim().max(120).optional().default(''),
  classLabel: z.string().trim().max(60).optional().default(''),
  questionCount: z.coerce.number().int().min(1).max(20).optional().default(5),
  durationMinutes: z.coerce.number().int().min(5).max(300).optional().default(45),
  driveFileIds: z.array(z.string().trim().max(80)).max(5).optional().default([]),
});

export const lessonCreateSchema = z.object({
  subject: z.string().trim().min(1).max(80).default('Science'),
  chapter: z.string().trim().min(1).max(120).default('General'),
  classLabel: z.string().trim().min(1).max(60).default('Class 10'),
  title: z.string().trim().min(2, 'Lesson title is required.').max(200),
  content: z.string().trim().min(20, 'Provide at least 20 characters of lesson content.').max(25_000),
});

export const questionCreateSchema = z.object({
  subject: z.string().trim().min(1).max(80).default('Science'),
  chapter: z.string().trim().min(1).max(120).default('General'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  yearTag: z.string().trim().max(60).default('2026 School Bank'),
  type: z.enum(['mcq', 'multi_select', 'fill_blank', 'descriptive']).default('mcq'),
  prompt: z.string().trim().min(3, 'Question prompt is required.').max(2000),
  options: z.array(z.string().max(500)).max(10).default([]),
  correctAnswer: z.string().trim().min(1, 'Correct answer is required.').max(1000),
  explanation: z.string().trim().max(2000).optional().default(''),
});

export const questionUpdateSchema = questionCreateSchema.partial();

export const testGenerateSchema = z.object({
  subject: z.string().trim().min(1, 'Subject is required.').max(80),
  chapter: z.string().trim().min(1, 'Chapter is required.').max(120),
  classLabel: z.string().trim().max(60).optional().default('Class 10'),
  sourceMaterial: z.string().max(8000).optional().default(''),
  questionTypes: z.array(z.enum(['mcq', 'multi_select', 'fill_blank', 'descriptive'])).min(1).max(4).optional(),
  count: z.coerce.number().int().min(2).max(10).default(4),
  driveFileIds: z.array(z.string().trim().max(80)).max(5).optional().default([]),
});

export const publishTestSchema = z.object({
  title: z.string().trim().min(2, 'Test title is required.').max(200),
  classLabel: z.string().trim().max(60).default('Class 10'),
  subject: z.string().trim().max(80).default('Science'),
  chapter: z.string().trim().max(120).default('General'),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(30),
  drafts: z
    .array(
      z.object({
        type: z.enum(['mcq', 'multi_select', 'fill_blank', 'descriptive']).default('mcq'),
        prompt: z.string().trim().min(2).max(2000),
        options: z.array(z.string().max(500)).max(10).default([]),
        correctAnswer: z.string().trim().min(1).max(1000),
        explanation: z.string().max(2000).optional().default(''),
        difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
      })
    )
    .min(1, 'Provide at least one question.'),
  settings: z.record(z.string(), z.unknown()).optional(),
});

export const gradingEvaluateSchema = z.object({
  submissionId: z.string().trim().max(80).optional(),
  questionPrompt: z.string().max(2000).optional(),
  referenceAnswer: z.string().max(4000).optional(),
  studentAnswer: z.string().max(4000).optional(),
  maxMarks: z.coerce.number().int().min(1).max(100).optional(),
});

export const classroomPostSchema = z.object({
  classLabel: z.string().trim().max(60).optional(),
  subject: z.string().trim().max(80).optional(),
  kind: z.enum(['announcement', 'assignment', 'doubt']).default('announcement'),
  title: z.string().trim().min(2, 'Title is required.').max(200),
  body: z.string().trim().min(2, 'Message body is required.').max(4000),
});

export const examCreateSchema = z.object({
  title: z.string().trim().min(3, 'Provide an exam title (at least 3 characters).').max(200),
  classLabel: z.string().trim().max(60).optional().default('Class 11'),
  subject: z.string().trim().max(80).optional().default('Science'),
  chapter: z.string().trim().max(120).optional().default('Mixed Chapters'),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(30),
  startAt: z.string().max(60).optional().default(''),
  endAt: z.string().max(60).optional().default(''),
  shuffleQuestions: z.boolean().optional().default(false),
  negativeMarkFraction: z.coerce.number().min(0).max(1).optional().default(0),
  antiCheatEnabled: z.boolean().optional().default(true),
  tabSwitchLimit: z.coerce.number().int().min(1).max(20).optional().default(3),
  instructions: z.string().max(5000).optional().default(''),
  sections: z
    .array(
      z.object({
        id: z.string().max(60).optional(),
        title: z.string().max(120).optional(),
        subject: z.string().max(80).optional(),
        marksPerQuestion: z.coerce.number().min(1).max(20).optional(),
        questionIds: z.array(z.string()).default([]),
      })
    )
    .optional(),
  questionIds: z.array(z.string()).optional(),
});

export const examDraftSchema = z.object({
  answers: z.record(z.string(), z.string().max(2000)).default({}),
  tabSwitches: z.coerce.number().int().min(0).max(100).default(0),
});

export const examSubmitSchema = z.object({
  answers: z.record(z.string(), z.string().max(2000)).default({}),
  tabSwitches: z.coerce.number().int().min(0).max(100).default(0),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const courseCreateSchema = z.object({
  title: z.string().trim().min(2, 'Course title is required.').max(200),
  subject: z.string().trim().max(80).default('Science'),
  classLabel: z.string().trim().max(60).default('Class 11'),
  category: z.enum(['curriculum', 'skill_programme']).default('curriculum'),
  description: z.string().trim().max(1000).optional(),
  chapterTitle: z.string().trim().min(2, 'First chapter title is required.').max(200),
  chapterKind: z.enum(['video', 'pdf', 'notes']).default('notes'),
  chapterContent: z.string().trim().min(5, 'Chapter content is required.').max(20_000),
  quizPrompt: z.string().trim().max(1000).optional(),
  quizOptions: z.array(z.string().max(400)).max(6).optional(),
  correctIndex: z.coerce.number().int().min(0).max(5).optional(),
  visibility: z.enum(['school', 'public', 'draft']).optional().default('school'),
  language: z.string().trim().max(40).optional().default('English'),
  instructorName: z.string().trim().max(120).optional().default(''),
  published: z.boolean().optional().default(true),
  extraChapters: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        kind: z.enum(['video', 'pdf', 'notes']).default('notes'),
        content: z.string().trim().min(5).max(20_000),
        quizPrompt: z.string().trim().max(1000).optional(),
        quizOptions: z.array(z.string().max(400)).max(6).optional(),
        correctIndex: z.coerce.number().int().min(0).max(5).optional(),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

export const courseCompleteChapterSchema = z.object({
  chapterId: z.string().trim().min(1, 'Chapter ID is required.').max(80),
  selectedIndex: z.number().int().min(0).max(10).optional(),
});

export const reteachAlertSchema = z.object({
  studentId: z.string().trim().min(1).max(80),
  studentName: z.string().trim().min(1).max(120),
  chapter: z.string().trim().max(120).optional().default('Revision'),
  message: z.string().trim().max(500).optional(),
});

export const groupLibraryCreateSchema = z.object({
  kind: z.enum(['course', 'test', 'question']).default('course'),
  title: z.string().trim().min(3, 'Provide an asset title.').max(200),
  subject: z.string().trim().max(80).default('Science'),
  classLabel: z.string().trim().max(60).default('Class 11'),
  summary: z.string().trim().min(3, 'Summary is required.').max(1000),
  sharedToBranches: z.array(z.string()).default([]),
});

export const groupLibraryShareSchema = z.object({
  sharedToBranches: z.array(z.string()).default([]),
});

export const groupTransferSchema = z.object({
  studentId: z.string().trim().min(1, 'Select a student.').max(80),
  toTenantId: z.string().trim().min(1, 'Select destination branch.').max(80),
});

export const driveFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required.').max(60),
  scope: z.enum(['school', 'personal']).default('school'),
});

export const driveUploadSchema = z.object({
  fileName: z.string().trim().min(1, 'File name is required.').max(140),
  mimeType: z.string().trim().max(120).default('text/plain'),
  contentBase64: z.string().max(8_000_000).optional(),
  textContent: z.string().max(4_000_000).optional(),
  scope: z.enum(['school', 'personal']).default('school'),
  folderId: z.string().trim().max(80).nullable().optional(),
  sharedToClass: z.string().trim().max(60).optional().default(''),
});

export const drivePatchSchema = z.object({
  fileName: z.string().trim().min(1).max(140).optional(),
  folderId: z.string().trim().max(80).nullable().optional(),
  sharedToClass: z.string().trim().max(60).optional(),
});

export const codeLoopProblemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  language: z.enum(['python', 'java', 'cpp', 'javascript']).default('python'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  classLabel: z.string().trim().max(60).default('Class 11'),
  prompt: z.string().trim().min(5).max(5000),
  starterCode: z.string().max(20_000).default(''),
  testCases: z
    .array(
      z.object({
        input: z.string().max(5000).default(''),
        expectedOutput: z.string().max(5000).default(''),
        isHidden: z.boolean().default(false),
      })
    )
    .min(1, 'Provide at least 1 test case.')
    .max(20),
});

export const codeLoopRunSchema = z.object({
  problemId: z.string().trim().min(1, 'Problem ID is required.').max(80),
  language: z.enum(['python', 'java', 'cpp', 'javascript']).default('python'),
  code: z.string().trim().min(1, 'Source code cannot be empty.').max(50_000),
  useMockRunner: z.boolean().optional().default(false),
});

export const proctoringAttemptSchema = z.object({
  examId: z.string().trim().min(1).max(80),
  examTitle: z.string().trim().min(1).max(200).default('Proctored Exam'),
  consentGiven: z.literal(true, {
    message: 'Explicit student consent is required before storing proctoring records.',
  }),
  events: z
    .array(
      z.object({
        timestamp: z.string().max(60).optional(),
        type: z
          .enum(['consent_granted', 'webcam_snapshot', 'tab_switch', 'window_blur', 'fullscreen_exit'])
          .default('webcam_snapshot'),
        detail: z.string().max(240).optional(),
        flagged: z.boolean().optional(),
      })
    )
    .max(80)
    .default([]),
  snapshots: z
    .array(
      z.object({
        capturedAt: z.string().max(60).optional(),
        dataUrl: z.string().max(900_000).optional(),
        flagged: z.boolean().optional(),
        note: z.string().max(160).optional(),
      })
    )
    .max(10)
    .default([]),
});

export const proctoringReviewSchema = z.object({
  status: z.enum(['pending', 'cleared', 'flagged']),
});

export const leadSchema = z.object({
  schoolName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(40),
  email: z.string().trim().email().max(160),
  planInterest: z.enum(['enterprise_basic', 'enterprise_premium']).default('enterprise_premium'),
  notes: z.string().max(500).optional().default(''),
  schoolSubdomain: z.string().trim().max(120).optional().default(''),
});

export const enquiryStatusSchema = z.object({
  status: z.enum(['new', 'contacted', 'resolved']),
});

export const plannerItemCreateSchema = z.object({
  kind: z.enum(['event', 'task']).default('event'),
  title: z.string().trim().min(2, 'Title is required.').max(160),
  description: z.string().trim().max(1000).optional().default(''),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  startTime: z.string().trim().max(16).optional().default('09:00'),
  endTime: z.string().trim().max(16).optional().default('10:00'),
  sharedWithSchool: z.boolean().optional().default(false),
});

export const plannerItemPatchSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().trim().max(16).optional(),
  endTime: z.string().trim().max(16).optional(),
  completed: z.boolean().optional(),
  sharedWithSchool: z.boolean().optional(),
});

export const learningPathCreateSchema = z.object({
  title: z.string().trim().min(2, 'Learning path title is required.').max(160),
  description: z.string().trim().min(4, 'Description is required.').max(1500),
  credentialTitle: z.string().trim().min(2, 'Credential title is required.').max(160),
  courseIds: z.array(z.string().trim().max(80)).max(30).default([]),
  skills: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
  studyDurationDays: z.coerce.number().int().min(1).max(365).default(30),
  pageDesign: z.enum(['soft', 'outlined', 'solid', 'minimal', 'elevated']).default('soft'),
  colorPreset: z.enum(['teal', 'emerald', 'blue', 'amber', 'rose', 'slate']).default('teal'),
  published: z.boolean().default(true),
});

export const learningPathUpdateSchema = learningPathCreateSchema.partial();

export const skillTopicCreateSchema = z.object({
  title: z.string().trim().min(2, 'Topic title is required.').max(160),
  subject: z.string().trim().min(1, 'Subject is required.').max(80),
  classLabel: z.string().trim().min(1, 'Class label is required.').max(60),
  lessonsCount: z.coerce.number().int().min(1).max(100).default(4),
  active: z.boolean().default(true),
  dailyChallengeDate: z.string().trim().max(20).optional().default(''),
});

export const skillTopicPatchSchema = skillTopicCreateSchema.partial();

export const profileSettingsUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  bio: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(120).optional(),
  designation: z.string().trim().max(120).optional(),
  department: z.string().trim().max(120).optional(),
  subjectsTaught: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  assignedClasses: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  preferences: z
    .object({
      emailNotifications: z.boolean().optional(),
      pushNotifications: z.boolean().optional(),
      language: z.string().trim().max(40).optional(),
      showInDirectory: z.boolean().optional(),
      shareProgressWithTeachers: z.boolean().optional(),
      allowParentDigest: z.boolean().optional(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(200),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(200),
});

export const notificationsReadSchema = z.object({
  notificationIds: z.array(z.string().trim().min(1).max(120)).max(200),
});

export const timetableEntrySchema = z.object({
  classLabel: z.string().trim().max(60).optional().default(''),
  weekday: z.string().trim().min(1, 'Weekday is required.').max(20),
  periodNumber: z.coerce.number().int().min(1).max(16),
  startTime: z.string().trim().min(3, 'Start time is required.').max(12),
  endTime: z.string().trim().min(3, 'End time is required.').max(12),
  subject: z.string().trim().min(1, 'Subject is required.').max(100),
  teacherName: z.string().trim().max(120).optional().default(''),
  room: z.string().trim().max(60).optional().default(''),
});

export const timetableImportSchema = z.object({
  csv: z.string().trim().min(5, 'Paste or upload a valid CSV file.').max(500_000),
  replaceExisting: z.boolean().optional().default(false),
});

export const tutoringCreateSchema = z.object({
  studentId: z.string().trim().min(1, 'Student is required.').max(80),
  subject: z.string().trim().min(1, 'Subject is required.').max(80),
  topic: z.string().trim().min(2, 'Topic is required.').max(200),
  scheduledFor: z.string().trim().min(4, 'Scheduled date/time is required.').max(60),
  notes: z.string().trim().max(2000).optional().default(''),
  generateAiStudyPlan: z.boolean().optional().default(false),
});

export const tutoringPatchSchema = z.object({
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  notes: z.string().trim().max(2000).optional(),
  aiStudyPlan: z.string().trim().max(4000).optional(),
  scheduledFor: z.string().trim().max(60).optional(),
  topic: z.string().trim().min(2).max(200).optional(),
});

export const classroomSectionCreateSchema = z.object({
  gradeLabel: z.string().trim().min(1, 'Grade is required.').max(40),
  sectionLabel: z.string().trim().min(1, 'Section is required.').max(40),
  subjectFocus: z.string().trim().max(100).optional().default('All Subjects'),
});
