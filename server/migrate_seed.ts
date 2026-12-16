import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { count } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  classroomPosts,
  classroomSections,
  codingProblems,
  courses,
  driveFiles,
  driveFolders,
  learningPaths,
  lessons,
  questions,
  skillTopics,
  tenants,
  tests,
  timetableEntries,
  users,
} from '../src/db/schema.ts';
import { putTenantObject } from './storage.ts';

let seedPromise: Promise<void> | null = null;

export const DEFAULT_PRIVACY_POLICY =
  'This school workspace processes student academic records, practice completions, exam responses, and optional proctoring focus metadata solely for educational instruction under school administration control. Student data is isolated per school tenant, never sold or shared with third-party advertisers, and parents/administrators may export or erase student records upon request.';

export const DEFAULT_TERMS_TEXT =
  'Access is limited to authorised students, parents, teachers, and school administrators of this institution. Uploaded materials must respect copyright, academic integrity rules apply during scheduled exams, and optional webcam proctoring runs only with explicit consent and without biometric face recognition.';

export async function seedStarterWorkspaceForSchool(params: {
  tenantId: string;
  schoolName: string;
  adminName: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const suffix = params.tenantId.replace(/[^a-z0-9]/gi, '').slice(-8);

  await db
    .insert(classroomPosts)
    .values({
      id: `post_welcome_${suffix}`,
      tenantId: params.tenantId,
      classLabel: 'All Classes',
      subject: 'General',
      authorName: params.adminName,
      authorRole: 'principal',
      kind: 'announcement',
      title: `Welcome to ${params.schoolName}`,
      body: 'Your school workspace is live. Administrators can add teachers, students, and parents from Directory, publish subject notes under Classrooms, and schedule online exams.',
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(lessons)
    .values([
      {
        id: `les_phy_${suffix}`,
        tenantId: params.tenantId,
        subject: 'Physics',
        chapter: 'Motion & Forces',
        classLabel: 'Class 11',
        title: 'NCERT Kinematics & Laws of Motion Foundation',
        content:
          'Newton’s laws describe how net external force equals rate of change of linear momentum (F = ma for constant mass). For vertical motion under uniform gravity g = 9.8 m/s², upward velocity decreases linearly until peak height H = u² / (2g).',
        teacherName: params.adminName,
        updatedAt: now,
      },
      {
        id: `les_che_${suffix}`,
        tenantId: params.tenantId,
        subject: 'Chemistry',
        chapter: 'Chemical reactions',
        classLabel: 'Class 10',
        title: 'NCERT Types of Chemical Reactions',
        content:
          'A decomposition reaction occurs when a single compound splits into simpler substances upon supplying thermal, electrolytic, or photolytic energy (e.g., CaCO₃ → CaO + CO₂). Balancing equations conserves mass.',
        teacherName: params.adminName,
        updatedAt: now,
      },
      {
        id: `les_math_${suffix}`,
        tenantId: params.tenantId,
        subject: 'Maths',
        chapter: 'Quadratic Equations',
        classLabel: 'Class 11',
        title: 'NCERT Discriminant & Nature of Roots',
        content:
          'For ax² + bx + c = 0 (a ≠ 0), the discriminant Δ = b² - 4ac determines root nature: Δ > 0 yields two distinct real roots, Δ = 0 gives equal real roots, and Δ < 0 gives complex conjugate roots.',
        teacherName: params.adminName,
        updatedAt: now,
      },
      {
        id: `les_bio_${suffix}`,
        tenantId: params.tenantId,
        subject: 'Biology',
        chapter: 'Cell Cycle & Division',
        classLabel: 'Class 11',
        title: 'NCERT Mitosis vs Meiosis Study Guide',
        content:
          'Mitosis produces two genetically identical diploid daughter cells for growth and repair. Meiosis occurs in two sequential divisions to form four haploid gametes with genetic recombination during Pachytene.',
        teacherName: params.adminName,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

  const starterQIds = [
    `q_phy_${suffix}`,
    `q_che_${suffix}`,
    `q_math_${suffix}`,
    `q_bio_${suffix}`,
  ];

  await db
    .insert(questions)
    .values([
      {
        id: starterQIds[0],
        tenantId: params.tenantId,
        subject: 'Physics',
        chapter: 'Motion & Forces',
        difficulty: 'easy',
        yearTag: '2024 Board PYQ',
        type: 'mcq',
        prompt: 'At the highest point of a ball thrown vertically upward, its velocity and acceleration are:',
        optionsJson: JSON.stringify([
          'Velocity = 0, Acceleration = g downward',
          'Velocity = 0, Acceleration = 0',
          'Velocity = u, Acceleration = g upward',
          'Velocity = g, Acceleration = 0',
        ]),
        correctAnswer: 'Velocity = 0, Acceleration = g downward',
        explanation: 'At maximum height, instantaneous velocity is zero while gravity continues acting downward at g.',
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: starterQIds[1],
        tenantId: params.tenantId,
        subject: 'Chemistry',
        chapter: 'Chemical reactions',
        difficulty: 'easy',
        yearTag: '2024 Board PYQ',
        type: 'mcq',
        prompt: 'Heating CaCO₃(s) to form CaO(s) and CO₂(g) is an example of:',
        optionsJson: JSON.stringify([
          'Thermal decomposition reaction',
          'Combination reaction',
          'Displacement reaction',
          'Neutralisation reaction',
        ]),
        correctAnswer: 'Thermal decomposition reaction',
        explanation: 'A single reactant breaks down into two products when heat is supplied.',
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: starterQIds[2],
        tenantId: params.tenantId,
        subject: 'Maths',
        chapter: 'Quadratic Equations',
        difficulty: 'medium',
        yearTag: '2024 Board PYQ',
        type: 'mcq',
        prompt: 'If a quadratic equation ax² + bx + c = 0 has equal real roots, then:',
        optionsJson: JSON.stringify(['b² - 4ac = 0', 'b² - 4ac > 0', 'b² - 4ac < 0', 'a + b + c = 0']),
        correctAnswer: 'b² - 4ac = 0',
        explanation: 'Zero discriminant makes (-b ± √Δ)/(2a) collapse into a single repeated root -b/(2a).',
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: starterQIds[3],
        tenantId: params.tenantId,
        subject: 'Biology',
        chapter: 'Cell Cycle & Division',
        difficulty: 'easy',
        yearTag: '2024 Board PYQ',
        type: 'mcq',
        prompt: 'Crossing over between homologous chromosomes takes place during which stage?',
        optionsJson: JSON.stringify(['Pachytene', 'Zygotene', 'Metaphase II', 'Telophase I']),
        correctAnswer: 'Pachytene',
        explanation: 'Recombinase-mediated crossing over happens during the Pachytene stage of Prophase I.',
        createdBy: params.adminName,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(tests)
    .values({
      id: `test_diag_${suffix}`,
      tenantId: params.tenantId,
      title: 'Baseline STEM Diagnostic Quiz',
      classLabel: 'Class 10–11',
      subject: 'Science & Maths',
      chapter: 'Foundations',
      durationMinutes: 20,
      questionIdsJson: JSON.stringify(starterQIds),
      published: true,
      settingsJson: JSON.stringify({
        durationMinutes: 20,
        startAt: '',
        endAt: '',
        shuffleQuestions: false,
        negativeMarkFraction: 0,
        antiCheatEnabled: true,
        tabSwitchLimit: 3,
        sections: [
          {
            id: 'sec_stem',
            title: 'Section A · Core Concepts',
            subject: 'Science & Maths',
            marksPerQuestion: 4,
            questionIds: starterQIds,
          },
        ],
      }),
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(courses)
    .values([
      {
        id: `crs_rob_${suffix}`,
        tenantId: params.tenantId,
        title: 'Robotics & Embedded Systems',
        subject: 'Skill Programme',
        classLabel: 'Classes 8–12',
        category: 'skill_programme',
        description: 'Sensors, microcontrollers, PWM motor control, and closed-loop line following.',
        chaptersJson: JSON.stringify([
          {
            id: `ch_rob_1_${suffix}`,
            title: '1. Sensors, Actuators & Control Loops',
            kind: 'notes',
            durationLabel: '10 min studio guide',
            summary: 'How ultrasonic and infrared sensors feed microcontroller control loops.',
            content: 'Explore how ultrasonic and IR sensors feed digital and analog readings into microcontroller loops.',
            quizQuestion: {
              prompt: 'Which signal technique modulates average power delivered to a DC motor?',
              options: ['PWM (Pulse Width Modulation)', 'Static Biasing', 'Linear Attenuation', 'Half-wave Parity'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: `crs_ai_${suffix}`,
        tenantId: params.tenantId,
        title: 'AI & Coding Foundations',
        subject: 'Skill Programme',
        classLabel: 'Classes 8–12',
        category: 'skill_programme',
        description: 'Python problem-solving, algorithmic thinking, and responsible machine learning basics.',
        chaptersJson: JSON.stringify([
          {
            id: `ch_ai_1_${suffix}`,
            title: '1. Algorithms, Features & Model Evaluation',
            kind: 'notes',
            durationLabel: '10 min concept guide',
            summary: 'Supervised training splits, generalization, and validation accuracy.',
            content: 'Understand supervised training splits, generalization, and why validation accuracy matters.',
            quizQuestion: {
              prompt: 'Why do we separate validation data from training data?',
              options: [
                'To measure how well the model generalizes to unseen inputs',
                'To inflate training accuracy scores',
                'To eliminate all input features',
                'To skip loss calculation',
              ],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: `crs_web_${suffix}`,
        tenantId: params.tenantId,
        title: 'Web Design & Accessibility',
        subject: 'Skill Programme',
        classLabel: 'Classes 8–12',
        category: 'skill_programme',
        description: 'Semantic HTML, responsive CSS grid/flex architecture, and WCAG accessibility.',
        chaptersJson: JSON.stringify([
          {
            id: `ch_web_1_${suffix}`,
            title: '1. Semantic Layout & Contrast Ratios',
            kind: 'notes',
            durationLabel: '10 min design guide',
            summary: 'Accessible landmark HTML structure and clean color contrast.',
            content: 'Structure pages with landmark elements (<main>, <nav>, <header>) and readable contrast.',
            quizQuestion: {
              prompt: 'Which landmark wraps the primary unique content of a web page?',
              options: ['<main>', '<div>', '<span>', '<b>'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: params.adminName,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(driveFolders)
    .values({
      id: `fld_school_${suffix}`,
      tenantId: params.tenantId,
      ownerUserId: params.tenantId,
      scope: 'school',
      name: 'School Academic Handouts',
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(codingProblems)
    .values({
      id: `code_py_sum_${suffix}`,
      tenantId: params.tenantId,
      title: 'Sum of Even Numbers in a List',
      language: 'python',
      difficulty: 'easy',
      classLabel: 'Class 11 · CS',
      prompt: 'Given space-separated integers on a single line, print the sum of all even integers.',
      starterCode: 'nums = list(map(int, input().split()))\nprint(sum(x for x in nums if x % 2 == 0))\n',
      testCasesJson: JSON.stringify([
        { id: 'tc1', input: '1 2 3 4 6', expectedOutput: '12', isHidden: false },
        { id: 'tc2', input: '5 7 9', expectedOutput: '0', isHidden: true },
      ]),
      createdBy: params.adminName,
      createdAt: now,
    })
    .onConflictDoNothing();
  await db
    .insert(skillTopics)
    .values([
      {
        id: `sk_phy_${suffix}`,
        tenantId: params.tenantId,
        title: 'Motion & Forces Drill',
        subject: 'Physics',
        classLabel: 'Class 11',
        lessonsCount: 6,
        active: true,
        dailyChallengeDate: now.slice(0, 10),
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: `sk_che_${suffix}`,
        tenantId: params.tenantId,
        title: 'Chemical Equations Mastery',
        subject: 'Chemistry',
        classLabel: 'Class 10',
        lessonsCount: 5,
        active: true,
        dailyChallengeDate: '',
        createdBy: params.adminName,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(learningPaths)
    .values({
      id: `lp_stem_${suffix}`,
      tenantId: params.tenantId,
      title: 'Applied STEM & Coding Readiness',
      description: 'Combine core school coding, robotics, and web accessibility workshops into a unified term credential.',
      credentialTitle: 'STEM Foundation Track',
      courseIdsJson: JSON.stringify([`crs_rob_${suffix}`, `crs_ai_${suffix}`, `crs_web_${suffix}`]),
      skillsJson: JSON.stringify(['Python', 'Embedded Sensors', 'Semantic HTML']),
      studyDurationDays: 30,
      pageDesign: 'soft',
      colorPreset: 'teal',
      published: true,
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(classroomSections)
    .values([
      {
        id: `csec_10a_${suffix}`,
        tenantId: params.tenantId,
        gradeLabel: 'Grade 10',
        sectionLabel: 'Section A',
        classLabel: 'Class 10A',
        subjectFocus: 'Science & Maths',
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: `csec_11a_${suffix}`,
        tenantId: params.tenantId,
        gradeLabel: 'Grade 11',
        sectionLabel: 'Section A',
        classLabel: 'Class 11A',
        subjectFocus: 'Physics, Chemistry & CS',
        createdBy: params.adminName,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(timetableEntries)
    .values([
      {
        id: `tt_mon_1_${suffix}`,
        tenantId: params.tenantId,
        userId: 'school',
        classLabel: 'Class 10A',
        weekday: 'Monday',
        periodNumber: 1,
        startTime: '08:30',
        endTime: '09:15',
        subject: 'Physics',
        teacherName: params.adminName,
        room: 'Lab 2',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `tt_tue_1_${suffix}`,
        tenantId: params.tenantId,
        userId: 'school',
        classLabel: 'Class 10A',
        weekday: 'Tuesday',
        periodNumber: 1,
        startTime: '08:30',
        endTime: '09:15',
        subject: 'Chemistry',
        teacherName: params.adminName,
        room: 'Room 104',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `tt_wed_2_${suffix}`,
        tenantId: params.tenantId,
        userId: 'school',
        classLabel: 'Class 10A',
        weekday: 'Wednesday',
        periodNumber: 2,
        startTime: '09:20',
        endTime: '10:05',
        subject: 'Maths',
        teacherName: params.adminName,
        room: 'Room 102',
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();
}

const PHASE2_DDL_STATEMENTS = [
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS location text NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS designation text NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS department text NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS subjects_taught_json text NOT NULL DEFAULT '[]'`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences_json text NOT NULL DEFAULT '{}'`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'school'`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'English'`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS instructor_name text NOT NULL DEFAULT ''`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT true`,
  `ALTER TABLE learning_paths ADD COLUMN IF NOT EXISTS skills_json text NOT NULL DEFAULT '[]'`,
  `ALTER TABLE learning_paths ADD COLUMN IF NOT EXISTS study_duration_days integer NOT NULL DEFAULT 30`,
  `ALTER TABLE learning_paths ADD COLUMN IF NOT EXISTS page_design text NOT NULL DEFAULT 'soft'`,
  `ALTER TABLE learning_paths ADD COLUMN IF NOT EXISTS color_preset text NOT NULL DEFAULT 'teal'`,
  `ALTER TABLE learning_paths ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT true`,
  `ALTER TABLE demo_leads ADD COLUMN IF NOT EXISTS tenant_id text NOT NULL DEFAULT ''`,
  `ALTER TABLE demo_leads ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new'`,
  `CREATE TABLE IF NOT EXISTS planner_items (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    user_id text NOT NULL,
    kind text NOT NULL DEFAULT 'event',
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    scheduled_date text NOT NULL,
    start_time text NOT NULL DEFAULT '09:00',
    end_time text NOT NULL DEFAULT '10:00',
    shared_with_school boolean NOT NULL DEFAULT false,
    completed boolean NOT NULL DEFAULT false,
    created_at text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_planner_tenant_date ON planner_items (tenant_id, scheduled_date)`,
  `CREATE TABLE IF NOT EXISTS skill_topics (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    title text NOT NULL,
    subject text NOT NULL,
    class_label text NOT NULL,
    lessons_count integer NOT NULL DEFAULT 4,
    active boolean NOT NULL DEFAULT true,
    daily_challenge_date text NOT NULL DEFAULT '',
    created_by text NOT NULL,
    created_at text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_skill_topics_tenant ON skill_topics (tenant_id)`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_classes_json text NOT NULL DEFAULT '[]'`,
  `CREATE TABLE IF NOT EXISTS timetable_entries (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    user_id text NOT NULL,
    class_label text NOT NULL DEFAULT '',
    weekday text NOT NULL,
    period_number integer NOT NULL,
    start_time text NOT NULL,
    end_time text NOT NULL,
    subject text NOT NULL,
    teacher_name text NOT NULL DEFAULT '',
    room text NOT NULL DEFAULT '',
    created_at text NOT NULL,
    updated_at text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_timetable_tenant_user ON timetable_entries (tenant_id, user_id)`,
  `CREATE TABLE IF NOT EXISTS tutoring_sessions (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    teacher_id text NOT NULL,
    teacher_name text NOT NULL,
    class_label text NOT NULL DEFAULT '',
    subject text NOT NULL,
    topic text NOT NULL,
    scheduled_for text NOT NULL,
    status text NOT NULL DEFAULT 'scheduled',
    notes text NOT NULL DEFAULT '',
    ai_study_plan text NOT NULL DEFAULT '',
    created_at text NOT NULL,
    updated_at text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tutoring_tenant_status ON tutoring_sessions (tenant_id, status)`,
  `CREATE TABLE IF NOT EXISTS classroom_sections (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    grade_label text NOT NULL,
    section_label text NOT NULL,
    class_label text NOT NULL,
    subject_focus text NOT NULL DEFAULT 'All Subjects',
    created_by text NOT NULL,
    created_at text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_classroom_sections_tenant ON classroom_sections (tenant_id)`,
];

export async function ensurePhase2Schema(): Promise<void> {
  const existingCols = await pool.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name IN ('users', 'courses', 'learning_paths', 'demo_leads', 'planner_items', 'skill_topics', 'timetable_entries', 'tutoring_sessions', 'classroom_sections')`
  );
  const colSet = new Set(existingCols.rows.map((r) => `${r.table_name}.${r.column_name}`));
  const required = [
    'users.bio',
    'users.preferences_json',
    'users.assigned_classes_json',
    'courses.visibility',
    'learning_paths.page_design',
    'demo_leads.tenant_id',
    'planner_items.id',
    'skill_topics.id',
    'timetable_entries.id',
    'tutoring_sessions.id',
    'classroom_sections.id',
  ];
  if (required.every((key) => colSet.has(key))) {
    return;
  }

  for (const ddl of PHASE2_DDL_STATEMENTS) {
    await pool.query(ddl);
  }
}

/**
 * Production startup check: applies safe idempotent schema extensions without seeding demo schools.
 * Schools register cleanly on demand via POST /api/schools/register.
 */
export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = ensurePhase2Schema().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export function resetSeedCheckForTest(): void {
  seedPromise = null;
}

/**
 * Optional one-time migration helper: copies any extra rows from an existing legacy SQLite database
 * (passed via --from-sqlite=/path/to/classory.sqlite or LEGACY_SQLITE_PATH) into PostgreSQL.
 */
async function migrateFromLegacySqliteIfRequested(): Promise<number> {
  const arg = process.argv.find((a) => a.startsWith('--from-sqlite='));
  const sqlitePath = arg ? arg.split('=')[1] : process.env.LEGACY_SQLITE_PATH;
  if (!sqlitePath || !fs.existsSync(sqlitePath)) {
    return 0;
  }

  const { DatabaseSync } = await import('node:sqlite');
  const legacy = new DatabaseSync(sqlitePath, { readOnly: true });
  let migrated = 0;

  try {
    const legacyLessons = legacy.prepare('SELECT * FROM lessons').all() as Array<Record<string, unknown>>;
    for (const r of legacyLessons) {
      const inserted = await db
        .insert(lessons)
        .values({
          id: String(r.id),
          tenantId: String(r.tenant_id),
          subject: String(r.subject),
          chapter: String(r.chapter),
          classLabel: String(r.class_label),
          title: String(r.title),
          content: String(r.content),
          teacherName: String(r.teacher_name),
          updatedAt: String(r.updated_at),
        })
        .onConflictDoNothing()
        .returning({ id: lessons.id });
      migrated += inserted.length;
    }

    const legacyQuestions = legacy.prepare('SELECT * FROM questions').all() as Array<Record<string, unknown>>;
    for (const r of legacyQuestions) {
      const inserted = await db
        .insert(questions)
        .values({
          id: String(r.id),
          tenantId: String(r.tenant_id),
          subject: String(r.subject),
          chapter: String(r.chapter),
          difficulty: String(r.difficulty),
          yearTag: String(r.year_tag),
          type: String(r.type),
          prompt: String(r.prompt),
          optionsJson: String(r.options_json),
          correctAnswer: String(r.correct_answer),
          explanation: String(r.explanation),
          createdBy: String(r.created_by),
          createdAt: String(r.created_at),
        })
        .onConflictDoNothing()
        .returning({ id: questions.id });
      migrated += inserted.length;
    }

    const legacyDrive = legacy.prepare('SELECT * FROM drive_files').all() as Array<Record<string, unknown>>;
    for (const r of legacyDrive) {
      const diskPath = String(r.storage_path || '');
      if (diskPath && fs.existsSync(diskPath)) {
        const buf = fs.readFileSync(diskPath);
        const objectKey = `tenants/${String(r.tenant_id)}/drive/${String(r.id)}_${String(r.file_name)}`;
        const backend = await putTenantObject({
          objectKey,
          tenantId: String(r.tenant_id),
          mimeType: String(r.mime_type),
          buffer: buf,
        });
        const inserted = await db
          .insert(driveFiles)
          .values({
            id: String(r.id),
            tenantId: String(r.tenant_id),
            ownerUserId: String(r.owner_user_id),
            ownerName: String(r.owner_name),
            scope: String(r.scope),
            folderId: r.folder_id ? String(r.folder_id) : null,
            fileName: String(r.file_name),
            mimeType: String(r.mime_type),
            sizeBytes: Number(r.size_bytes),
            sharedToClass: String(r.shared_to_class ?? ''),
            storagePath: objectKey,
            storageBackend: backend,
            createdAt: String(r.created_at),
          })
          .onConflictDoNothing()
          .returning({ id: driveFiles.id });
        migrated += inserted.length;
      }
    }
  } finally {
    legacy.close();
  }

  return migrated;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]?.endsWith('migrate_seed.ts'));

if (isDirectRun) {
  (async () => {
    try {
      const extraMigrated = await migrateFromLegacySqliteIfRequested();
      const tenantCountRes = await db.select({ total: count() }).from(tenants);
      const userCountRes = await db.select({ total: count() }).from(users);
      const courseCountRes = await db.select({ total: count() }).from(courses);
      console.log(
        `Classory PostgreSQL check complete: ${tenantCountRes[0]?.total ?? 0} tenants, ${userCountRes[0]?.total ?? 0} users, ${courseCountRes[0]?.total ?? 0} courses.` +
          (extraMigrated > 0 ? ` Migrated ${extraMigrated} extra legacy SQLite records.` : '')
      );
      await pool.end();
      process.exit(0);
    } catch (error) {
      console.error('Migration check failed:', error);
      await pool.end().catch(() => {});
      process.exit(1);
    }
  })();
}
