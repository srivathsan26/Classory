import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { and, count, eq } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import {
  classroomPosts,
  clayMessages,
  codingProblems,
  competitiveAdoptedTracks,
  competitiveAssessments,
  competitiveNotes,
  competitiveQuestions,
  courseProgress,
  courses,
  driveFiles,
  driveFolders,
  examAttempts,
  gamificationStats,
  gradingSubmissions,
  groupLibraryAssets,
  learningPaths,
  lessons,
  practiceCompletions,
  proctoringAttempts,
  questions,
  schoolGroups,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import { hashPassword } from './db.ts';
import { buildSampleCompetitiveBank } from './db_phase3.ts';
import { putTenantObject } from './storage.ts';

let seedPromise: Promise<void> | null = null;

export function isDemoModeEnabled(): boolean {
  return process.env.DEMO_MODE === 'true';
}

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
      body: 'Your school workspace is live. Administrators can add teachers, students, and parents from Directory, upload lesson notes under Classrooms, and publish exams.',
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

  await db
    .insert(questions)
    .values([
      {
        id: `q_phy_${suffix}`,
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
        id: `q_che_${suffix}`,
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
        id: `q_math_${suffix}`,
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
        id: `q_bio_${suffix}`,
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
    .insert(courses)
    .values([
      {
        id: `crs_rob_${suffix}`,
        tenantId: params.tenantId,
        title: 'Robotics & Embedded Systems',
        subject: 'Robotics',
        classLabel: 'Class 8–12',
        category: 'skill_programme',
        description: 'Sensors, microcontrollers, PWM motor control, and closed-loop line following.',
        chaptersJson: JSON.stringify([
          {
            id: `ch_rob_1_${suffix}`,
            title: 'Sensors, Actuators & Control Loops',
            kind: 'notes',
            content: 'Explore how ultrasonic and IR sensors feed digital and analog readings into microcontroller loops.',
            quizPrompt: 'Which signal technique modulates average power delivered to a DC motor?',
            quizOptions: ['PWM (Pulse Width Modulation)', 'Static Biasing', 'Linear Attenuation', 'Half-wave Parity'],
            correctIndex: 0,
          },
        ]),
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: `crs_ai_${suffix}`,
        tenantId: params.tenantId,
        title: 'AI & Coding Foundations',
        subject: 'AI & Coding',
        classLabel: 'Class 8–12',
        category: 'skill_programme',
        description: 'Python problem-solving, algorithmic thinking, and responsible machine learning basics.',
        chaptersJson: JSON.stringify([
          {
            id: `ch_ai_1_${suffix}`,
            title: 'Algorithms, Features & Model Evaluation',
            kind: 'notes',
            content: 'Understand supervised training splits, generalization, and why validation accuracy matters.',
            quizPrompt: 'Why do we separate validation data from training data?',
            quizOptions: [
              'To measure how well the model generalizes to unseen inputs',
              'To inflate training accuracy scores',
              'To eliminate all input features',
              'To skip loss calculation',
            ],
            correctIndex: 0,
          },
        ]),
        createdBy: params.adminName,
        createdAt: now,
      },
      {
        id: `crs_web_${suffix}`,
        tenantId: params.tenantId,
        title: 'Web Design & Accessibility',
        subject: 'Web Design',
        classLabel: 'Class 8–12',
        category: 'skill_programme',
        description: 'Semantic HTML, responsive CSS grid/flex architecture, and WCAG accessibility.',
        chaptersJson: JSON.stringify([
          {
            id: `ch_web_1_${suffix}`,
            title: 'Semantic Layout & Contrast Ratios',
            kind: 'notes',
            content: 'Structure pages with landmark elements (<main>, <nav>, <header>) and readable contrast.',
            quizPrompt: 'Which landmark wraps the primary unique content of a web page?',
            quizOptions: ['<main>', '<div>', '<span>', '<b>'],
            correctIndex: 0,
          },
        ]),
        createdBy: params.adminName,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const res = await db.select({ total: count() }).from(tenants);
      if (Number(res[0]?.total ?? 0) === 0) {
        await seedDatabase();
      } else if (isDemoModeEnabled()) {
        await seedDemoTenant();
      }
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export function resetSeedCheckForTest(): void {
  seedPromise = null;
}

export async function seedDemoTenant(): Promise<void> {
  if (!isDemoModeEnabled()) return;
  const now = new Date().toISOString();
  const demoSecret = process.env.DEMO_PASSCODE || crypto.randomBytes(16).toString('hex');
  const demoHash = hashPassword(demoSecret);

  await db
    .insert(tenants)
    .values({
      id: 'tenant_demo',
      name: 'Classory Sandbox Academy (Demo)',
      shortName: 'Demo Sandbox',
      subdomain: 'demo.classory.app',
      logoUrl: '',
      primaryColor: '#1A6560',
      accentColor: '#2BA89A',
      coralColor: '#F4A582',
      hideClassoryBranding: false,
      aiEnabled: true,
      plan: 'enterprise_premium',
      allowSelfSignup: true,
      proctoringEnabled: false,
      proctoringRetentionDays: 30,
      codeLoopEnabled: true,
      groupId: '',
      branchName: 'Demo Sandbox',
      isDemo: true,
      privacyPolicyText: DEFAULT_PRIVACY_POLICY,
      termsOfServiceText: DEFAULT_TERMS_TEXT,
      policyVersion: '2026.1',
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(users)
    .values([
      {
        id: 'u_demo_principal',
        tenantId: 'tenant_demo',
        name: 'Demo Principal',
        email: 'principal@demo.classory.app',
        phone: '+91 90000 00001',
        passwordHash: demoHash,
        role: 'principal',
        classLabel: 'All Classes',
        streakDays: 0,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      },
      {
        id: 'u_demo_teacher',
        tenantId: 'tenant_demo',
        name: 'Demo Teacher',
        email: 'teacher@demo.classory.app',
        phone: '+91 90000 00002',
        passwordHash: demoHash,
        role: 'teacher',
        classLabel: 'Class 11',
        streakDays: 0,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      },
      {
        id: 'u_demo_student',
        tenantId: 'tenant_demo',
        name: 'Demo Student',
        email: 'student@demo.classory.app',
        phone: '+91 90000 00003',
        passwordHash: demoHash,
        role: 'student',
        classLabel: 'Class 11',
        streakDays: 7,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      },
      {
        id: 'u_demo_parent',
        tenantId: 'tenant_demo',
        name: 'Demo Parent',
        email: 'parent@demo.classory.app',
        phone: '+91 90000 00004',
        passwordHash: demoHash,
        role: 'parent',
        classLabel: 'Parent of Demo Student',
        streakDays: 0,
        linkedStudentId: 'u_demo_student',
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();
}

export async function seedDatabase(): Promise<{ seeded: boolean }> {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // 1. School Groups & Multi-Tenant Schools (no hardcoded demo user credentials)
  await db
    .insert(schoolGroups)
    .values({
      id: 'grp_st_marys',
      name: "St. Mary's Educational Trust",
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(tenants)
    .values([
      {
        id: 'tenant_st_marys',
        name: "St. Mary's Higher Secondary",
        shortName: "St. Mary's",
        subdomain: 'learn.stmarys.in',
        logoUrl: '',
        primaryColor: '#1A6560',
        accentColor: '#2BA89A',
        coralColor: '#F4A582',
        hideClassoryBranding: false,
        aiEnabled: true,
        plan: 'enterprise_premium',
        allowSelfSignup: true,
        proctoringEnabled: false,
        proctoringRetentionDays: 30,
        codeLoopEnabled: true,
        groupId: 'grp_st_marys',
        branchName: 'Main campus',
        isDemo: false,
        privacyPolicyText: DEFAULT_PRIVACY_POLICY,
        termsOfServiceText: DEFAULT_TERMS_TEXT,
        policyVersion: '2026.1',
        createdAt: now,
      },
      {
        id: 'tenant_stmarys_north',
        name: "St. Mary's North Campus",
        shortName: "St. Mary's North",
        subdomain: 'north.stmarys.in',
        logoUrl: '',
        primaryColor: '#1A6560',
        accentColor: '#2BA89A',
        coralColor: '#F4A582',
        hideClassoryBranding: false,
        aiEnabled: true,
        plan: 'enterprise_premium',
        allowSelfSignup: true,
        proctoringEnabled: false,
        proctoringRetentionDays: 30,
        codeLoopEnabled: true,
        groupId: 'grp_st_marys',
        branchName: 'Branch 2 · North',
        isDemo: false,
        privacyPolicyText: DEFAULT_PRIVACY_POLICY,
        termsOfServiceText: DEFAULT_TERMS_TEXT,
        policyVersion: '2026.1',
        createdAt: now,
      },
      {
        id: 'tenant_stmarys_town',
        name: "St. Mary's Town High",
        shortName: "St. Mary's Town",
        subdomain: 'town.stmarys.in',
        logoUrl: '',
        primaryColor: '#1A6560',
        accentColor: '#2BA89A',
        coralColor: '#F4A582',
        hideClassoryBranding: false,
        aiEnabled: true,
        plan: 'enterprise_premium',
        allowSelfSignup: true,
        proctoringEnabled: false,
        proctoringRetentionDays: 30,
        codeLoopEnabled: true,
        groupId: 'grp_st_marys',
        branchName: 'Branch 3 · Town',
        isDemo: false,
        privacyPolicyText: DEFAULT_PRIVACY_POLICY,
        termsOfServiceText: DEFAULT_TERMS_TEXT,
        policyVersion: '2026.1',
        createdAt: now,
      },
      {
        id: 'tenant_stmarys_girls',
        name: "St. Mary's Girls Academy",
        shortName: "St. Mary's Girls",
        subdomain: 'girls.stmarys.in',
        logoUrl: '',
        primaryColor: '#1A6560',
        accentColor: '#2BA89A',
        coralColor: '#F4A582',
        hideClassoryBranding: false,
        aiEnabled: true,
        plan: 'enterprise_premium',
        allowSelfSignup: true,
        proctoringEnabled: false,
        proctoringRetentionDays: 30,
        codeLoopEnabled: true,
        groupId: 'grp_st_marys',
        branchName: 'Branch 4 · Girls',
        isDemo: false,
        privacyPolicyText: DEFAULT_PRIVACY_POLICY,
        termsOfServiceText: DEFAULT_TERMS_TEXT,
        policyVersion: '2026.1',
        createdAt: now,
      },
      {
        id: 'tenant_lotus',
        name: 'Lotus Public School',
        shortName: 'Lotus Public',
        subdomain: 'portal.lotuspublic.in',
        logoUrl: '',
        primaryColor: '#1E3A5F',
        accentColor: '#2D6CDF',
        coralColor: '#F59E0B',
        hideClassoryBranding: true,
        aiEnabled: true,
        plan: 'enterprise_basic',
        allowSelfSignup: true,
        proctoringEnabled: false,
        proctoringRetentionDays: 30,
        codeLoopEnabled: true,
        groupId: '',
        branchName: 'Lotus Main Campus',
        isDemo: false,
        privacyPolicyText: DEFAULT_PRIVACY_POLICY,
        termsOfServiceText: DEFAULT_TERMS_TEXT,
        policyVersion: '2026.1',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  // Optional production admin bootstrap via environment variables (no hardcoded default password)
  const bootstrapEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const bootstrapTenantId = process.env.BOOTSTRAP_TENANT_ID?.trim() || 'tenant_st_marys';
  if (bootstrapEmail && bootstrapPassword && bootstrapPassword.length >= 8) {
    const existingAdmin = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, bootstrapTenantId), eq(users.email, bootstrapEmail)));
    if (!existingAdmin[0]) {
      await db.insert(users).values({
        id: `u_admin_${crypto.randomUUID().slice(0, 8)}`,
        tenantId: bootstrapTenantId,
        name: process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'School Principal',
        email: bootstrapEmail,
        phone: '',
        passwordHash: hashPassword(bootstrapPassword),
        role: 'principal',
        classLabel: 'All Classes',
        streakDays: 0,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      });
    }
  }

  // Demo users and sandbox tenant are strictly gated behind DEMO_MODE=true
  if (isDemoModeEnabled()) {
    await seedDemoTenant();
  }

  // Curriculum-only seed proceeds without creating default user logins on regular tenants.

  // 3. Lessons (Source grounding for Clay AI)
  await db
    .insert(lessons)
    .values([
      {
        id: 'les_chem_1',
        tenantId: 'tenant_st_marys',
        subject: 'Chemistry',
        chapter: 'Chemical reactions',
        classLabel: 'Class 11',
        title: 'Thermal & Electrolytic Decomposition Reactions',
        content:
          'A decomposition reaction occurs when a single compound breaks down into two or more simpler substances when supplied with energy (heat, light, or electricity). Example 1: Thermal decomposition of calcium carbonate: CaCO3(s) --(heat)--> CaO(s) + CO2(g). Example 2: Electrolysis of water: 2H2O(l) --> 2H2(g) + O2(g). In combination reactions, two or more reactants combine to form one single product, which is the exact opposite of decomposition. In redox reactions, oxidation involves loss of electrons or gain of oxygen, while reduction involves gain of electrons or loss of oxygen.',
        teacherName: 'Kavitha Krishnan',
        updatedAt: now,
      },
      {
        id: 'les_phy_1',
        tenantId: 'tenant_st_marys',
        subject: 'Physics',
        chapter: 'Motion under Gravity',
        classLabel: 'Class 11',
        title: 'Why a Ball Slows Down When Thrown Upward',
        content:
          'When a ball is thrown vertically upward, Earth exerts a constant downward gravitational acceleration g = 9.8 m/s². Because velocity points upward while acceleration points downward, the upward speed decreases linearly by 9.8 m/s every second until velocity becomes zero at the highest point. Even at the peak where instantaneous velocity v = 0, gravitational acceleration g continues acting downward.',
        teacherName: 'Kavitha Krishnan',
        updatedAt: now,
      },
      {
        id: 'les_sci_9a',
        tenantId: 'tenant_st_marys',
        subject: 'Science',
        chapter: 'Structure of the atom',
        classLabel: 'Class 9A',
        title: 'Bohr Shells, Valency & Isotopes',
        content:
          'Electrons revolve in discrete energy shells (K, L, M, N) with maximum capacity 2n². The outermost valence shell determines chemical reactivity. Isotopes are atoms of the same element having the same atomic number (protons) but different mass numbers (neutrons), such as Carbon-12 and Carbon-14.',
        teacherName: 'Kavitha Krishnan',
        updatedAt: now,
      },
      {
        id: 'les_lotus_math',
        tenantId: 'tenant_lotus',
        subject: 'Mathematics',
        chapter: 'Trigonometric Identities',
        classLabel: 'Class 10',
        title: 'Pythagorean Trigonometric Identities',
        content:
          'In any right-angled triangle, sin²θ + cos²θ = 1 holds for every angle θ. Dividing by cos²θ gives 1 + tan²θ = sec²θ, and dividing by sin²θ gives 1 + cot²θ = cosec²θ.',
        teacherName: 'R. Rajeshwari',
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

  // 4. Question Bank (10 MCQs for Chemistry daily practice + extra bank questions)
  const chemQuestions = [
    {
      id: 'qb_cr_1',
      prompt: 'When calcium carbonate (CaCO3) is heated strongly, it breaks into CaO and CO2. What type of reaction is this?',
      options: ['Combination reaction', 'Thermal decomposition reaction', 'Displacement reaction', 'Neutralisation'],
      correct: 'Thermal decomposition reaction',
      explanation: 'A single compound (CaCO3) breaks into two simpler products upon heating.',
    },
    {
      id: 'qb_cr_2',
      prompt: 'During electrolysis of acidulated water, hydrogen gas is collected at the:',
      options: ['Anode', 'Cathode', 'Salt bridge', 'Both electrodes equally'],
      correct: 'Cathode',
      explanation: 'H+ ions gain electrons (reduction) at the negatively charged cathode to form H2 gas.',
    },
    {
      id: 'qb_cr_3',
      prompt: 'In the reaction Fe(s) + CuSO4(aq) -> FeSO4(aq) + Cu(s), iron acts as a:',
      options: ['More reactive metal displacing copper', 'Catalyst only', 'Oxidising agent', 'Inert solid'],
      correct: 'More reactive metal displacing copper',
      explanation: 'Iron is higher than copper in the reactivity series and displaces Cu2+ from solution.',
    },
    {
      id: 'qb_cr_4',
      prompt: 'Which gas turns lime water milky due to the formation of insoluble CaCO3?',
      options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'],
      correct: 'Carbon dioxide',
      explanation: 'Ca(OH)2(aq) + CO2(g) -> CaCO3(s) + H2O(l).',
    },
    {
      id: 'qb_cr_5',
      prompt: 'Photochemical decomposition of silver chloride (AgCl) turns white AgCl crystals into:',
      options: ['Grey metallic silver', 'Blue copper oxide', 'Yellow sulphur', 'Red iron rust'],
      correct: 'Grey metallic silver',
      explanation: 'Sunlight decomposes 2AgCl(s) into grey 2Ag(s) and Cl2(g).',
    },
    {
      id: 'qb_cr_6',
      prompt: 'A balanced chemical equation satisfies which fundamental law?',
      options: ['Law of conservation of mass', 'Boyle’s law', 'Ohm’s law', 'Kepler’s second law'],
      correct: 'Law of conservation of mass',
      explanation: 'Total number of atoms of each element remains equal on both reactant and product sides.',
    },
    {
      id: 'qb_cr_7',
      prompt: 'In CuO + H2 -> Cu + H2O, which substance is oxidised?',
      options: ['CuO', 'H2', 'Cu', 'H2O'],
      correct: 'H2',
      explanation: 'Hydrogen gains oxygen to become H2O, so H2 is oxidised.',
    },
    {
      id: 'qb_cr_8',
      prompt: 'Reactions that release heat energy to the surroundings are called:',
      options: ['Endothermic', 'Exothermic', 'Photolytic', 'Reversible only'],
      correct: 'Exothermic',
      explanation: 'Exothermic reactions evolve heat, raising the temperature of the surroundings.',
    },
    {
      id: 'qb_cr_9',
      prompt: 'Mixing sodium sulphate and barium chloride yields a white precipitate of:',
      options: ['Sodium chloride', 'Barium sulphate', 'Barium hydroxide', 'Sulphur dioxide'],
      correct: 'Barium sulphate',
      explanation: 'This double displacement precipitation reaction produces insoluble BaSO4.',
    },
    {
      id: 'qb_cr_10',
      prompt: 'Rancidity in fried food is slowed down by flushing packets with:',
      options: ['Oxygen', 'Nitrogen', 'Chlorine', 'Hydrogen'],
      correct: 'Nitrogen',
      explanation: 'Inert nitrogen prevents aerial oxidation of fats and oils.',
    },
  ];

  await db
    .insert(questions)
    .values([
      ...chemQuestions.map((q, idx) => ({
        id: q.id,
        tenantId: 'tenant_st_marys',
        subject: 'Chemistry',
        chapter: 'Chemical reactions',
        difficulty: idx < 4 ? 'easy' : idx < 8 ? 'medium' : 'hard',
        yearTag: idx % 2 === 0 ? '2024 Board PYQ' : '2023 NCERT Exemplar',
        type: 'mcq',
        prompt: q.prompt,
        optionsJson: JSON.stringify(q.options),
        correctAnswer: q.correct,
        explanation: q.explanation,
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      })),
      {
        id: 'qb_atom_1',
        tenantId: 'tenant_st_marys',
        subject: 'Science',
        chapter: 'Structure of the atom',
        difficulty: 'medium',
        yearTag: '2025 Unit Test',
        type: 'descriptive',
        prompt: 'Explain how Bohr’s model overcame Rutherford’s limitation regarding atomic stability.',
        optionsJson: JSON.stringify([]),
        correctAnswer:
          'Electrons revolve in discrete stationary energy levels (K, L, M, N) without radiating energy continuously, preventing spiral collapse into the nucleus.',
        explanation: 'Quantised shells keep electrons stable unless jumping between levels.',
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'qb_phy_1',
        tenantId: 'tenant_st_marys',
        subject: 'Physics',
        chapter: 'Motion under Gravity',
        difficulty: 'medium',
        yearTag: '2025 NEET Foundation',
        type: 'mcq',
        prompt: 'At the highest point of a ball thrown vertically upward, what are its velocity and acceleration?',
        optionsJson: JSON.stringify([
          'Velocity = 0, Acceleration = 9.8 m/s² downward',
          'Velocity = 0, Acceleration = 0',
          'Velocity = 9.8 m/s, Acceleration = 0',
          'Velocity = -9.8 m/s, Acceleration = 0',
        ]),
        correctAnswer: 'Velocity = 0, Acceleration = 9.8 m/s² downward',
        explanation: 'Gravity acts continuously downward even at the instantaneous turning point.',
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'qb_phy_2',
        tenantId: 'tenant_st_marys',
        subject: 'Physics',
        chapter: 'Rotation',
        difficulty: 'hard',
        yearTag: '2024 NEET PYQ',
        type: 'mcq',
        prompt: 'What is the moment of inertia of a solid sphere of mass M and radius R about its diameter?',
        optionsJson: JSON.stringify(['2/5 MR²', '2/3 MR²', '1/2 MR²', 'MR²']),
        correctAnswer: '2/5 MR²',
        explanation: 'Standard rigid body moment of inertia about a central axis is (2/5)MR².',
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'qb_lotus_1',
        tenantId: 'tenant_lotus',
        subject: 'Mathematics',
        chapter: 'Trigonometric Identities',
        difficulty: 'easy',
        yearTag: '2025 Board Prep',
        type: 'mcq',
        prompt: 'What is the exact value of sin²30° + cos²30°?',
        optionsJson: JSON.stringify(['1', '0', '1/2', 'sqrt(3)/2']),
        correctAnswer: '1',
        explanation: 'By the Pythagorean identity, sin²θ + cos²θ = 1 for all θ.',
        createdBy: 'R. Rajeshwari',
        createdAt: now,
      },
      {
        id: 'qb_lotus_2',
        tenantId: 'tenant_lotus',
        subject: 'Mathematics',
        chapter: 'Trigonometric Identities',
        difficulty: 'medium',
        yearTag: '2024 School Bank',
        type: 'mcq',
        prompt: 'If sec²θ - tan²θ = k, then the value of k is:',
        optionsJson: JSON.stringify(['1', '0', '2', '-1']),
        correctAnswer: '1',
        explanation: '1 + tan²θ = sec²θ rearranges directly to sec²θ - tan²θ = 1.',
        createdBy: 'R. Rajeshwari',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  // 5. Published Tests (with Phase 2 settings)
  await db
    .insert(tests)
    .values([
      {
        id: 'test_unit_3_9a',
        tenantId: 'tenant_st_marys',
        title: 'Unit Test 3 · Chemical Reactions & Gravity',
        classLabel: 'Class 9A',
        subject: 'Science',
        chapter: 'Chemical reactions',
        durationMinutes: 25,
        questionIdsJson: JSON.stringify(['qb_cr_1', 'qb_cr_2', 'qb_cr_3', 'qb_phy_1']),
        published: true,
        settingsJson: JSON.stringify({
          durationMinutes: 25,
          startAt: '',
          endAt: '',
          shuffleQuestions: true,
          negativeMarkFraction: 0.25,
          antiCheatEnabled: true,
          tabSwitchLimit: 3,
          sections: [
            {
              id: 'sec_chem',
              title: 'Section A · Chemistry',
              subject: 'Chemistry',
              marksPerQuestion: 4,
              questionIds: ['qb_cr_1', 'qb_cr_2', 'qb_cr_3'],
            },
            {
              id: 'sec_phy',
              title: 'Section B · Physics',
              subject: 'Physics',
              marksPerQuestion: 4,
              questionIds: ['qb_phy_1'],
            },
          ],
        }),
        createdAt: now,
      },
      {
        id: 'test_midterm_11',
        tenantId: 'tenant_st_marys',
        title: 'Class 11 · NEET Foundation Weekly Mock',
        classLabel: 'Class 11',
        subject: 'Chemistry & Physics',
        chapter: 'Chemical reactions & Rotation',
        durationMinutes: 30,
        questionIdsJson: JSON.stringify(['qb_cr_4', 'qb_cr_5', 'qb_cr_6', 'qb_cr_7', 'qb_phy_2']),
        published: true,
        settingsJson: JSON.stringify({
          durationMinutes: 30,
          startAt: '',
          endAt: '',
          shuffleQuestions: false,
          negativeMarkFraction: 0.25,
          antiCheatEnabled: true,
          tabSwitchLimit: 2,
          sections: [
            {
              id: 'sec_11_chem',
              title: 'Section A · Chemistry',
              subject: 'Chemistry',
              marksPerQuestion: 4,
              questionIds: ['qb_cr_4', 'qb_cr_5', 'qb_cr_6', 'qb_cr_7'],
            },
            {
              id: 'sec_11_phy',
              title: 'Section B · Physics',
              subject: 'Physics',
              marksPerQuestion: 4,
              questionIds: ['qb_phy_2'],
            },
          ],
        }),
        createdAt: now,
      },
      {
        id: 'test_lotus_trig',
        tenantId: 'tenant_lotus',
        title: 'Trigonometry Checkpoint 1',
        classLabel: 'Class 10',
        subject: 'Mathematics',
        chapter: 'Trigonometric Identities',
        durationMinutes: 15,
        questionIdsJson: JSON.stringify(['qb_lotus_1', 'qb_lotus_2']),
        published: true,
        settingsJson: JSON.stringify({
          durationMinutes: 15,
          startAt: '',
          endAt: '',
          shuffleQuestions: false,
          negativeMarkFraction: 0,
          antiCheatEnabled: true,
          tabSwitchLimit: 3,
          sections: [
            {
              id: 'sec_lotus_math',
              title: 'Section A · Mathematics',
              subject: 'Mathematics',
              marksPerQuestion: 4,
              questionIds: ['qb_lotus_1', 'qb_lotus_2'],
            },
          ],
        }),
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  // 6. Clay Messages, Classroom Posts & Grading Submissions
  await db
    .insert(clayMessages)
    .values([
      {
        id: 'cm_seed_1',
        tenantId: 'tenant_st_marys',
        userId: 'u_student_priya',
        role: 'student',
        text: 'Why is this a decomposition?',
        sourceLesson: null,
        createdAt: now,
      },
      {
        id: 'cm_seed_2',
        tenantId: 'tenant_st_marys',
        userId: 'u_student_priya',
        role: 'clay',
        text: "One compound breaks into two or more simpler substances when heat, light, or electricity is supplied. In your teacher's lesson on Chemical reactions, CaCO3(s) breaks into CaO(s) and CO2(g) upon heating. Looking at the equation in your notes, can you spot what energy source triggers it?",
        sourceLesson: 'Thermal & Electrolytic Decomposition Reactions',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(classroomPosts)
    .values([
      {
        id: 'post_1',
        tenantId: 'tenant_st_marys',
        classLabel: 'Class 11',
        subject: 'Chemistry',
        kind: 'announcement',
        authorName: 'Kavitha Krishnan',
        authorRole: 'teacher',
        title: 'Daily 10-question practice set on Chemical reactions is live',
        body: 'Complete tonight’s 10 questions before 9:30 PM to keep your streak alive. Ask Clay AI if you get stuck on decomposition equations.',
        createdAt: now,
      },
      {
        id: 'post_2',
        tenantId: 'tenant_st_marys',
        classLabel: 'Class 9A',
        subject: 'Science',
        kind: 'assignment',
        authorName: 'Kavitha Krishnan',
        authorRole: 'teacher',
        title: 'Revision worksheet: Structure of the atom',
        body: 'Class average on Bohr shells was 49% in Unit Test 3. Review the lesson notes uploaded today before Friday’s reteach session.',
        createdAt: now,
      },
      {
        id: 'post_3',
        tenantId: 'tenant_lotus',
        classLabel: 'Class 10',
        subject: 'Mathematics',
        kind: 'announcement',
        authorName: 'R. Rajeshwari',
        authorRole: 'principal',
        title: 'Trigonometric identities revision scheduled this week',
        body: 'Solve the 10-minute checkpoint in your Lotus portal before Thursday.',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(gradingSubmissions)
    .values([
      {
        id: 'gs_1',
        tenantId: 'tenant_st_marys',
        testTitle: 'Unit test 3',
        classLabel: 'Class 9A',
        subject: 'Science',
        studentName: 'Sanjay K',
        questionPrompt: 'Why do electrons in Bohr’s model not spiral into the nucleus?',
        studentAnswer: 'Because they stay in fixed circular orbits with fixed energy levels.',
        referenceAnswer:
          'Electrons revolve in discrete stationary energy levels (shells) where they do not radiate energy continuously, keeping the atom stable.',
        maxMarks: 4,
        awardedMarks: 3,
        feedback: 'Good core idea! Explicitly mention discrete stationary shells and zero radiation while in an orbit for full marks.',
        conceptGap: 'Stationary energy shells',
        gradedBy: 'ai',
      },
      {
        id: 'gs_2',
        tenantId: 'tenant_st_marys',
        testTitle: 'Unit test 3',
        classLabel: 'Class 9A',
        subject: 'Science',
        studentName: 'Ananya R',
        questionPrompt: 'Define isotopes with one example and explain why their chemical properties match.',
        studentAnswer: 'Isotopes have the same number of protons but different neutrons, like C-12 and C-14.',
        referenceAnswer:
          'Isotopes share the same atomic number (protons & electrons) so their electronic configuration and chemical properties remain identical, while neutron count differs.',
        maxMarks: 4,
        awardedMarks: 0,
        feedback: 'Awaiting teacher or AI evaluation.',
        conceptGap: 'Pending review',
        gradedBy: 'pending',
      },
      {
        id: 'gs_3',
        tenantId: 'tenant_lotus',
        testTitle: 'Midterm Unit 2',
        classLabel: 'Class 10',
        subject: 'Mathematics',
        studentName: 'Arjun V',
        questionPrompt: 'Prove that 1 + tan²θ = sec²θ from sin²θ + cos²θ = 1.',
        studentAnswer: 'Divide every term of sin²θ + cos²θ = 1 by cos²θ to get tan²θ + 1 = sec²θ.',
        referenceAnswer: 'Divide both sides of sin²θ + cos²θ = 1 by cos²θ (for cosθ ≠ 0) yielding tan²θ + 1 = sec²θ.',
        maxMarks: 4,
        awardedMarks: 0,
        feedback: 'Awaiting evaluation.',
        conceptGap: 'Pending review',
        gradedBy: 'pending',
      },
    ])
    .onConflictDoNothing();

  // 7. Seed Exam Attempts, Practice Completions, Courses (Curriculum + 3 Skill Programmes) & Learning Paths
  await db
    .insert(examAttempts)
    .values([
      {
        id: 'att_seed_1',
        tenantId: 'tenant_st_marys',
        testId: 'test_unit_3_9a',
        testTitle: 'Unit Test 3 · Chemical Reactions & Gravity',
        userId: 'u_student_priya',
        studentName: 'Priya',
        score: 16,
        maxScore: 16,
        percentage: 100,
        correctCount: 4,
        wrongCount: 0,
        tabSwitches: 0,
        sectionScoresJson: JSON.stringify([
          { sectionTitle: 'Section A · Chemistry', earned: 12, total: 12 },
          { sectionTitle: 'Section B · Physics', earned: 4, total: 4 },
        ]),
        answersJson: JSON.stringify({}),
        submittedAt: now,
      },
      {
        id: 'att_seed_2',
        tenantId: 'tenant_st_marys',
        testId: 'test_unit_3_9a',
        testTitle: 'Unit Test 3 · Chemical Reactions & Gravity',
        userId: 'u_student_sanjay',
        studentName: 'Sanjay K',
        score: 6,
        maxScore: 16,
        percentage: 38,
        correctCount: 2,
        wrongCount: 2,
        tabSwitches: 3,
        sectionScoresJson: JSON.stringify([
          { sectionTitle: 'Section A · Chemistry', earned: 6, total: 12 },
          { sectionTitle: 'Section B · Physics', earned: 0, total: 4 },
        ]),
        answersJson: JSON.stringify({}),
        submittedAt: now,
      },
      {
        id: 'att_seed_lotus',
        tenantId: 'tenant_lotus',
        testId: 'test_lotus_trig',
        testTitle: 'Trigonometry Checkpoint 1',
        userId: 'u_student_arjun',
        studentName: 'Arjun',
        score: 8,
        maxScore: 8,
        percentage: 100,
        correctCount: 2,
        wrongCount: 0,
        tabSwitches: 0,
        sectionScoresJson: JSON.stringify([
          { sectionTitle: 'Section A · Mathematics', earned: 8, total: 8 },
        ]),
        answersJson: JSON.stringify({}),
        submittedAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(practiceCompletions)
    .values([
      {
        id: 'pc_seed_priya',
        tenantId: 'tenant_st_marys',
        userId: 'u_student_priya',
        practiceDate: today,
        chapter: 'Chemical reactions',
        score: 9,
        total: 10,
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(courses)
    .values([
      {
        id: 'course_chem_11',
        tenantId: 'tenant_st_marys',
        title: 'Chemical Reactions & Equations Mastery',
        subject: 'Chemistry',
        classLabel: 'Class 11',
        category: 'curriculum',
        description: 'Protected video lessons, balanced equation worksheets, and redox checkpoints.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_chem_1',
            title: '1. Thermal & Electrolytic Decomposition',
            kind: 'video',
            durationLabel: '12 min protected video',
            summary: 'How single compounds break apart using heat, sunlight, or electric current.',
            content:
              'Key Takeaway: Endothermic energy input breaks chemical bonds. Example: CaCO3(s) --(heat)--> CaO(s) + CO2(g). Water electrolysis yields 2:1 volume ratio of H2 at cathode to O2 at anode.',
            quizQuestion: {
              prompt: 'Which gas is produced at the cathode during electrolysis of water?',
              options: ['Hydrogen (H2)', 'Oxygen (O2)', 'Carbon dioxide', 'Nitrogen'],
              correctIndex: 0,
            },
          },
          {
            id: 'ch_chem_2',
            title: '2. Displacement & Redox Balancing',
            kind: 'pdf',
            durationLabel: '8 min study sheet',
            summary: 'Reactivity series displacement and identifying oxidising/reducing agents.',
            content:
              'Key Takeaway: Oxidation is electron loss (or oxygen gain); reduction is electron gain (or oxygen loss). In CuO + H2 -> Cu + H2O, H2 is oxidised and CuO is reduced.',
            quizQuestion: {
              prompt: 'In Zn + CuSO4 -> ZnSO4 + Cu, zinc undergoes:',
              options: ['Oxidation by displacing copper', 'Thermal decomposition', 'Neutralisation', 'Sublimation'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'course_phy_11',
        tenantId: 'tenant_st_marys',
        title: 'Kinematics & Rotational Dynamics',
        subject: 'Physics',
        classLabel: 'Class 11',
        category: 'curriculum',
        description: 'Core Class 11 mechanics bridging board exams and NEET/JEE foundation.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_phy_1',
            title: '1. Motion Under Gravity (1D Vertical)',
            kind: 'video',
            durationLabel: '14 min protected video',
            summary: 'Velocity-time graphs and upward throw symmetry under constant g.',
            content:
              'Key Takeaway: Acceleration g = 9.8 m/s² remains downward throughout ascent, peak, and descent. Time of ascent equals time of descent when air resistance is neglected.',
            quizQuestion: {
              prompt: 'At the peak of vertical throw, acceleration due to gravity is:',
              options: ['9.8 m/s² downward', 'Zero', '9.8 m/s² upward', 'Infinite'],
              correctIndex: 0,
            },
          },
          {
            id: 'ch_phy_2',
            title: '2. Moment of Inertia & Rolling Motion',
            kind: 'notes',
            durationLabel: '10 min interactive notes',
            summary: 'Comparing solid sphere, cylinder, and ring rolling without slipping.',
            content:
              'Key Takeaway: Rotational inertia I = sum(m r²). Solid sphere (2/5 MR²) reaches the bottom of an incline faster than a hollow ring (MR²).',
            quizQuestion: {
              prompt: 'Which object has the smallest moment of inertia for equal M and R?',
              options: ['Solid sphere (2/5 MR²)', 'Thin ring (MR²)', 'Hollow sphere (2/3 MR²)', 'Solid disc (1/2 MR²)'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      // Free Skill Programmes (Brochure promise for Enterprise Basic & Premium)
      {
        id: 'course_skill_robotics',
        tenantId: 'tenant_st_marys',
        title: 'Robotics Foundations',
        subject: 'Skill Programme',
        classLabel: 'Classes 6–12',
        category: 'skill_programme',
        description: 'Free school skill programme: microcontrollers, ultrasonic sensors, motor drivers, and line-follower logic.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_rob_1',
            title: '1. Sensors, Actuators & Ultrasonic Distance',
            kind: 'video',
            durationLabel: '12 min lab guide',
            summary: 'How robots perceive obstacles using IR and ultrasonic pulse timing.',
            content:
              'Ultrasonic modules trigger a 40 kHz pulse and measure echo return time t. Distance = (t × 343 m/s) / 2. Pair this with an L298N H-bridge driver to steer DC motors smoothly.',
            quizQuestion: {
              prompt: 'Why is echo time divided by 2 when computing ultrasonic obstacle distance?',
              options: ['The sound pulse travels to the object and back', 'Ultrasonic waves travel at half speed', 'To convert cm to metres', 'Sensors emit two pulses'],
              correctIndex: 0,
            },
          },
          {
            id: 'ch_rob_2',
            title: '2. Closed-Loop Line Follower Control',
            kind: 'notes',
            durationLabel: '10 min studio project',
            summary: 'Proportional steering logic using dual IR reflectance sensors.',
            content:
              'Dark electrical tape absorbs infrared light while white surfaces reflect it back to the photodiode. When the left IR sensor crosses black, slow the left wheel so the rover turns smoothly back onto track.',
            quizQuestion: {
              prompt: 'On a white track with a black line, what does an IR sensor detect over the black line?',
              options: ['Lower reflected IR light', 'Maximum reflected IR light', 'Ultrasonic echo', 'High voltage surge'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Classory Skill Studio',
        createdAt: now,
      },
      {
        id: 'course_skill_ai_coding',
        tenantId: 'tenant_st_marys',
        title: 'AI & Coding Starter',
        subject: 'Skill Programme',
        classLabel: 'Classes 6–12',
        category: 'skill_programme',
        description: 'Free school skill programme: Python logic, decision trees, and building safe school classification mini-projects.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_ai_1',
            title: '1. Python Variables, Loops & Functions',
            kind: 'notes',
            durationLabel: '10 min interactive module',
            summary: 'Writing clean loops and reusable functions for real classroom problems.',
            content:
              'Every AI pipeline starts with clean Python data structures: lists for marks or sensor logs, loops to aggregate averages, and functions to keep code testable and modular.',
            quizQuestion: {
              prompt: 'Which Python keyword defines a reusable function?',
              options: ['def', 'func', 'lambda_block', 'define'],
              correctIndex: 0,
            },
          },
          {
            id: 'ch_ai_2',
            title: '2. How Classification Models Learn from Features',
            kind: 'video',
            durationLabel: '12 min concept lab',
            summary: 'Training vs testing splits, accuracy metrics, and avoiding data leakage.',
            content:
              'Supervised classifiers learn patterns from labelled examples (features -> label). Always evaluate on an unseen validation split so the model generalises instead of memorising.',
            quizQuestion: {
              prompt: 'Why do we separate training data from test data?',
              options: ['To measure generalisation on unseen examples', 'To make files smaller', 'To skip labelling', 'To delete outliers automatically'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Classory Skill Studio',
        createdAt: now,
      },
      {
        id: 'course_skill_web_design',
        tenantId: 'tenant_st_marys',
        title: 'Web Design Studio',
        subject: 'Skill Programme',
        classLabel: 'Classes 6–12',
        category: 'skill_programme',
        description: 'Free school skill programme: semantic HTML5, responsive CSS Flexbox/Grid, and accessible UI design.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_web_1',
            title: '1. Semantic HTML & Accessible Typography',
            kind: 'notes',
            durationLabel: '10 min design guide',
            summary: 'Building screen-reader-friendly headings, landmarks, and clean type hierarchy.',
            content:
              'Use semantic landmarks (<header>, <nav>, <main>, <footer>) and native <button> elements so every student on mobile or desktop gets keyboard and screen-reader accessibility.',
            quizQuestion: {
              prompt: 'Which HTML element should always be used for an in-page interactive action?',
              options: ['<button>', '<div>', '<span>', '<section>'],
              correctIndex: 0,
            },
          },
          {
            id: 'ch_web_2',
            title: '2. Responsive Layouts with CSS Grid & Mobile-First CSS',
            kind: 'video',
            durationLabel: '12 min walkthrough',
            summary: 'Designing cards and navigation that adapt seamlessly from 390px phones to desktops.',
            content:
              'Mobile-first layouts start as a clean single column on 4G phones and expand via CSS Grid breakpoints (grid-template-columns) on tablets and laptops without horizontal overflow.',
            quizQuestion: {
              prompt: 'What is the core principle of mobile-first responsive CSS?',
              options: ['Style single-column mobile first, then layer wider breakpoints', 'Hide all content on phones', 'Use fixed 1200px widths', 'Disable viewport scaling'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Classory Skill Studio',
        createdAt: now,
      },
      // Lotus Public School (Enterprise Basic) courses + Free Skill Programmes
      {
        id: 'course_lotus_trig',
        tenantId: 'tenant_lotus',
        title: 'Class 10 Trigonometry Bootcamp',
        subject: 'Mathematics',
        classLabel: 'Class 10',
        category: 'curriculum',
        description: 'Identities, heights & distances, and board exam problems.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_trig_1',
            title: '1. Core Trigonometric Identities',
            kind: 'pdf',
            durationLabel: '10 min study notes',
            summary: 'Pythagorean identities and simplification strategies.',
            content:
              'sin²θ + cos²θ = 1, 1 + tan²θ = sec²θ, and 1 + cot²θ = cosec²θ. Always convert LHS expressions into sin θ and cos θ when proving identities.',
            quizQuestion: {
              prompt: '1 + tan²θ is always equal to:',
              options: ['sec²θ', 'cosec²θ', 'cos²θ', 'sin²θ'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'R. Rajeshwari',
        createdAt: now,
      },
      {
        id: 'course_lotus_skill_robotics',
        tenantId: 'tenant_lotus',
        title: 'Robotics Foundations',
        subject: 'Skill Programme',
        classLabel: 'Classes 6–12',
        category: 'skill_programme',
        description: 'Free school skill programme: sensors, motor drivers, and autonomous rover fundamentals.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_lotus_rob_1',
            title: '1. Sensors, Actuators & Ultrasonic Distance',
            kind: 'video',
            durationLabel: '12 min lab guide',
            summary: 'Obstacle avoidance using ultrasonic pulse reflection.',
            content:
              'Distance = (echo_time × 343 m/s) / 2. Combine sensor thresholds with motor driver PWM speed control for reliable turns.',
            quizQuestion: {
              prompt: 'Which sensor type measures distance via high-frequency sound waves?',
              options: ['Ultrasonic sensor', 'Photoresistor', 'Thermocouple', 'Barometer'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Classory Skill Studio',
        createdAt: now,
      },
      {
        id: 'course_lotus_skill_ai',
        tenantId: 'tenant_lotus',
        title: 'AI & Coding Starter',
        subject: 'Skill Programme',
        classLabel: 'Classes 6–12',
        category: 'skill_programme',
        description: 'Free school skill programme: Python fundamentals and practical school AI mini-projects.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_lotus_ai_1',
            title: '1. Python Loops, Lists & Classification Basics',
            kind: 'notes',
            durationLabel: '10 min interactive module',
            summary: 'From Python variables to evaluating a simple classifier.',
            content:
              'Store structured classroom examples in lists/dictionaries and test models on held-out examples to measure genuine accuracy.',
            quizQuestion: {
              prompt: 'Why is a held-out test set important when evaluating an AI model?',
              options: ['To verify performance on unseen inputs', 'To speed up HTML rendering', 'To avoid writing functions', 'To encrypt passwords'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Classory Skill Studio',
        createdAt: now,
      },
      {
        id: 'course_lotus_skill_web',
        tenantId: 'tenant_lotus',
        title: 'Web Design Studio',
        subject: 'Skill Programme',
        classLabel: 'Classes 6–12',
        category: 'skill_programme',
        description: 'Free school skill programme: semantic HTML, CSS Grid, and mobile-first school web projects.',
        chaptersJson: JSON.stringify([
          {
            id: 'ch_lotus_web_1',
            title: '1. Semantic HTML5 & Responsive Grids',
            kind: 'notes',
            durationLabel: '10 min design guide',
            summary: 'Clean, accessible layout patterns for phones and laptops.',
            content:
              'Combine semantic HTML landmarks with responsive CSS Grid tracks so content stays crisp without horizontal overflow.',
            quizQuestion: {
              prompt: 'Which CSS layout system creates two-dimensional rows and columns cleanly?',
              options: ['CSS Grid', 'HTML Table spacing', 'Marquee tags', 'Inline font tags'],
              correctIndex: 0,
            },
          },
        ]),
        createdBy: 'Classory Skill Studio',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(courseProgress)
    .values([
      {
        id: 'cp_priya_chem',
        tenantId: 'tenant_st_marys',
        courseId: 'course_chem_11',
        userId: 'u_student_priya',
        completedChaptersJson: JSON.stringify(['ch_chem_1', 'ch_chem_2']),
        certificateIssuedAt: now,
        updatedAt: now,
      },
      {
        id: 'cp_priya_phy',
        tenantId: 'tenant_st_marys',
        courseId: 'course_phy_11',
        userId: 'u_student_priya',
        completedChaptersJson: JSON.stringify(['ch_phy_1']),
        certificateIssuedAt: null,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(learningPaths)
    .values([
      {
        id: 'lp_science_11',
        tenantId: 'tenant_st_marys',
        title: 'Class 11 Science & NEET Foundation Credential',
        description: 'Complete Chemistry and Physics foundational courses to unlock your school credential.',
        credentialTitle: 'Science Honours Badge · Class 11',
        courseIdsJson: JSON.stringify(['course_chem_11', 'course_phy_11']),
        createdAt: now,
      },
      {
        id: 'lp_skill_studio',
        tenantId: 'tenant_st_marys',
        title: 'Future Builders Skill Credential (Free)',
        description: 'Finish Robotics Foundations, AI & Coding Starter, and Web Design Studio.',
        credentialTitle: 'Applied Tech & Robotics Certificate',
        courseIdsJson: JSON.stringify([
          'course_skill_robotics',
          'course_skill_ai_coding',
          'course_skill_web_design',
        ]),
        createdAt: now,
      },
      {
        id: 'lp_lotus_10',
        tenantId: 'tenant_lotus',
        title: 'Board Exam Mathematics Excellence Track',
        description: 'Master Trigonometry & Quadratic Equations with full checkpoint scores.',
        credentialTitle: 'Lotus Maths Merit Certificate',
        courseIdsJson: JSON.stringify(['course_lotus_trig']),
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(gamificationStats)
    .values([
      {
        id: 'gam_priya',
        tenantId: 'tenant_st_marys',
        userId: 'u_student_priya',
        xp: 440,
        gamesWon: 6,
        trophiesJson: JSON.stringify(['first_win', 'streak_14', 'sudoku_pro']),
        updatedAt: now,
      },
      {
        id: 'gam_arjun',
        tenantId: 'tenant_lotus',
        userId: 'u_student_arjun',
        xp: 260,
        gamesWon: 3,
        trophiesJson: JSON.stringify(['first_win']),
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();

  // 8. Group Library Assets
  await db
    .insert(groupLibraryAssets)
    .values([
      {
        id: 'gla_seed_1',
        groupId: 'grp_st_marys',
        kind: 'course',
        title: 'Class 11 Thermodynamics Unified Module',
        subject: 'Physics',
        classLabel: 'Class 11',
        summary: 'Lead Physics faculty notes on First Law, Carnot cycle & adiabatic equations.',
        sharedToBranchesJson: JSON.stringify([
          'tenant_st_marys',
          'tenant_stmarys_north',
          'tenant_stmarys_town',
          'tenant_stmarys_girls',
        ]),
        createdBy: 'S. Natarajan (Trust)',
        createdAt: now,
      },
      {
        id: 'gla_seed_2',
        groupId: 'grp_st_marys',
        kind: 'test',
        title: 'Trust Common Unit Test · Chemical Bonding',
        subject: 'Chemistry',
        classLabel: 'Class 11',
        summary: 'Standardised 25-minute diagnostic exam across all 4 St. Mary’s campuses.',
        sharedToBranchesJson: JSON.stringify(['tenant_st_marys', 'tenant_stmarys_north']),
        createdBy: 'Dr. Meenakshi Sundaram',
        createdAt: now,
      },
      {
        id: 'gla_seed_3',
        groupId: 'grp_st_marys',
        kind: 'question',
        title: 'PYQ Bank · Plant Kingdom & Rotation (2019–2024)',
        subject: 'Biology & Physics',
        classLabel: 'Class 11 · NEET',
        summary: 'Curated question cluster targeting common mistakes across campuses.',
        sharedToBranchesJson: JSON.stringify(['tenant_st_marys', 'tenant_stmarys_girls']),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  // 9. Phase 3A NEET & JEE Content Library (Sample Content for Premium Tenants)
  const bank = buildSampleCompetitiveBank();
  const premiumTenants = ['tenant_st_marys', 'tenant_stmarys_north'];

  for (const tid of premiumTenants) {
    await db
      .insert(competitiveNotes)
      .values(
        bank.notes.map((n) => ({
          id: `${n.id}_${tid}`,
          tenantId: tid,
          track: n.track,
          subject: n.subject,
          chapter: n.chapter,
          classLabel: n.classLabel,
          title: n.title,
          ncertMapping: n.ncertMapping,
          summary: n.summary,
          content: n.content,
          isSample: true,
          updatedBy: n.updatedBy,
          updatedAt: now,
        }))
      )
      .onConflictDoNothing();

    await db
      .insert(competitiveQuestions)
      .values(
        bank.questions.map((q) => ({
          id: `${q.id}_${tid}`,
          tenantId: tid,
          track: q.track,
          subject: q.subject,
          chapter: q.chapter,
          classLabel: q.classLabel,
          difficulty: q.difficulty,
          yearTag: q.yearTag,
          prompt: q.prompt,
          optionsJson: JSON.stringify(q.options),
          correctAnswer: q.correctAnswer,
          solution: q.solution,
          isSample: true,
        }))
      )
      .onConflictDoNothing();

    const neetQIds = bank.questions.filter((q) => q.track === 'NEET').map((q) => `${q.id}_${tid}`);
    const jeeQIds = bank.questions.filter((q) => q.track === 'JEE').map((q) => `${q.id}_${tid}`);

    await db
      .insert(competitiveAssessments)
      .values([
        {
          id: `ca_neet_daily_${tid}`,
          tenantId: tid,
          track: 'NEET',
          kind: 'chapter_test',
          title: 'Weekday Daily Practice Set · Rotation & Bonding (Sample)',
          patternLabel: '15 MCQs · +4/-1 · Weekday 20 min',
          durationMinutes: 20,
          maxMarks: 60,
          scheduleTag: 'Weekday Daily Set',
          questionIdsJson: JSON.stringify(neetQIds.slice(0, 15)),
          isSample: true,
        },
        {
          id: `ca_neet_unit_${tid}`,
          tenantId: tid,
          track: 'NEET',
          kind: 'unit_test',
          title: 'NEET Class 11 Unit Test · Phy, Chem & Bio (Sample)',
          patternLabel: '30 NCERT Questions · 45 min',
          durationMinutes: 45,
          maxMarks: 120,
          scheduleTag: 'Mid-week Unit Check',
          questionIdsJson: JSON.stringify(neetQIds.slice(0, 30)),
          isSample: true,
        },
        {
          id: `ca_neet_mock_${tid}`,
          tenantId: tid,
          track: 'NEET',
          kind: 'full_mock',
          title: 'NEET Weekend Full Pattern Mock 4 (Sample)',
          patternLabel: 'NCERT Physics + Chemistry + Biology · Real NEET Pattern (3h 20m / +4, -1)',
          durationMinutes: 200,
          maxMarks: 720,
          scheduleTag: 'Weekend Full Mock',
          questionIdsJson: JSON.stringify(neetQIds),
          isSample: true,
        },
        {
          id: `ca_jee_daily_${tid}`,
          tenantId: tid,
          track: 'JEE',
          kind: 'chapter_test',
          title: 'Weekday Daily Practice Set · Rotational Mechanics & Quadratics (Sample)',
          patternLabel: '15 MCQs · +4/-1 · Weekday 25 min',
          durationMinutes: 25,
          maxMarks: 60,
          scheduleTag: 'Weekday Daily Set',
          questionIdsJson: JSON.stringify(jeeQIds.slice(0, 15)),
          isSample: true,
        },
        {
          id: `ca_jee_unit_${tid}`,
          tenantId: tid,
          track: 'JEE',
          kind: 'unit_test',
          title: 'JEE Main Class 11 Unit Test · PCM (Sample)',
          patternLabel: '30 NCERT + PYQ Questions · 60 min',
          durationMinutes: 60,
          maxMarks: 120,
          scheduleTag: 'Mid-week Unit Check',
          questionIdsJson: JSON.stringify(jeeQIds.slice(0, 30)),
          isSample: true,
        },
        {
          id: `ca_jee_mock_${tid}`,
          tenantId: tid,
          track: 'JEE',
          kind: 'full_mock',
          title: 'JEE Main Weekend Full Pattern Mock 2 (Sample)',
          patternLabel: 'PCM Real Exam Pattern (3h / +4, -1)',
          durationMinutes: 180,
          maxMarks: 300,
          scheduleTag: 'Weekend Full Mock',
          questionIdsJson: JSON.stringify(jeeQIds),
          isSample: true,
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(competitiveAdoptedTracks)
      .values({ tenantId: tid, track: 'NEET', adoptedAt: now })
      .onConflictDoNothing();
  }

  // 10. Phase 3C Drive Folders & Files (stateless storage via GCS or Cloud SQL storage_blobs)
  await db
    .insert(driveFolders)
    .values([
      {
        id: 'fld_school_notes',
        tenantId: 'tenant_st_marys',
        ownerUserId: 'u_teacher_kavitha',
        scope: 'school',
        name: 'Class 11 Science Syllabus & Handouts',
        createdAt: now,
      },
      {
        id: 'fld_kavitha_personal',
        tenantId: 'tenant_st_marys',
        ownerUserId: 'u_teacher_kavitha',
        scope: 'personal',
        name: 'Kavitha Private Draft Papers',
        createdAt: now,
      },
      {
        id: 'fld_lotus_shared',
        tenantId: 'tenant_lotus',
        ownerUserId: 'u_principal_lotus',
        scope: 'school',
        name: 'Lotus Board Exam Blueprints',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  const seedDriveSpecs = [
    {
      id: 'drv_seed_1',
      tenantId: 'tenant_st_marys',
      ownerUserId: 'u_teacher_kavitha',
      ownerName: 'Kavitha Krishnan',
      scope: 'school',
      folderId: 'fld_school_notes',
      fileName: 'Chemical_Reactions_Summary.txt',
      mimeType: 'text/plain',
      sharedToClass: 'Class 11',
      text: 'Classory Sample Handout — Chemical Reactions & Decomposition Equations\n1. CaCO3(s) --(heat)--> CaO(s) + CO2(g)\n2. 2H2O(l) --(electricity)--> 2H2(g) + O2(g)\n',
    },
    {
      id: 'drv_seed_2',
      tenantId: 'tenant_st_marys',
      ownerUserId: 'u_teacher_kavitha',
      ownerName: 'Kavitha Krishnan',
      scope: 'personal',
      folderId: 'fld_kavitha_personal',
      fileName: 'Unit_Test_4_Draft_Key.txt',
      mimeType: 'text/plain',
      sharedToClass: '',
      text: 'Confidential teacher answer key draft for Class 11 Midterm.\n',
    },
    {
      id: 'drv_seed_lotus',
      tenantId: 'tenant_lotus',
      ownerUserId: 'u_principal_lotus',
      ownerName: 'R. Rajeshwari',
      scope: 'school',
      folderId: 'fld_lotus_shared',
      fileName: 'Lotus_Class10_Maths_Schedule.txt',
      mimeType: 'text/plain',
      sharedToClass: 'Class 10',
      text: 'Lotus Public School Class 10 Board Prep Timetable 2026.\n',
    },
  ];

  for (const s of seedDriveSpecs) {
    const buf = Buffer.from(s.text, 'utf8');
    const objectKey = `tenants/${s.tenantId}/drive/${s.id}_${s.fileName}`;
    const storageBackend = await putTenantObject({
      objectKey,
      tenantId: s.tenantId,
      mimeType: s.mimeType,
      buffer: buf,
    });
    await db
      .insert(driveFiles)
      .values({
        id: s.id,
        tenantId: s.tenantId,
        ownerUserId: s.ownerUserId,
        ownerName: s.ownerName,
        scope: s.scope,
        folderId: s.folderId,
        fileName: s.fileName,
        mimeType: s.mimeType,
        sizeBytes: buf.byteLength,
        sharedToClass: s.sharedToClass,
        storagePath: objectKey,
        storageBackend,
        createdAt: now,
      })
      .onConflictDoNothing();
  }

  // 11. Phase 3D CodeLoop Coding Lab Problems
  await db
    .insert(codingProblems)
    .values([
      {
        id: 'code_py_sum',
        tenantId: 'tenant_st_marys',
        title: 'Sum of Even Numbers in a List',
        language: 'python',
        difficulty: 'easy',
        classLabel: 'Class 11 · CS',
        prompt: 'Given space-separated integers on a single line, print the sum of all even integers.',
        starterCode: 'nums = list(map(int, input().split()))\nprint(sum(x for x in nums if x % 2 == 0))\n',
        testCasesJson: JSON.stringify([
          { id: 'tc1', input: '1 2 3 4 6', expectedOutput: '12', isHidden: false },
          { id: 'tc2', input: '5 7 9', expectedOutput: '0', isHidden: true },
          { id: 'tc3', input: '10 15 20 25', expectedOutput: '30', isHidden: true },
        ]),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'code_js_pal',
        tenantId: 'tenant_st_marys',
        title: 'Palindrome Word Check',
        language: 'javascript',
        difficulty: 'easy',
        classLabel: 'Class 11 · CS',
        prompt: 'Read a lowercase word from stdin and print YES if it reads the same backwards, otherwise NO.',
        starterCode:
          'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\nconst rev = s.split("").reverse().join("");\nconsole.log(s === rev ? "YES" : "NO");\n',
        testCasesJson: JSON.stringify([
          { id: 'tc1', input: 'radar', expectedOutput: 'YES', isHidden: false },
          { id: 'tc2', input: 'classory', expectedOutput: 'NO', isHidden: true },
        ]),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'code_java_fact',
        tenantId: 'tenant_st_marys',
        title: 'Factorial Calculator (Java)',
        language: 'java',
        difficulty: 'medium',
        classLabel: 'Class 12 · CS',
        prompt: 'Read integer N (0 <= N <= 12) and print N! on stdout.',
        starterCode:
          'import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n    int n = sc.nextInt();\n    long ans = 1;\n    for(int i=2; i<=n; i++) ans *= i;\n    System.out.println(ans);\n  }\n}\n',
        testCasesJson: JSON.stringify([
          { id: 'tc1', input: '5', expectedOutput: '120', isHidden: false },
          { id: 'tc2', input: '0', expectedOutput: '1', isHidden: true },
        ]),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'code_cpp_max',
        tenantId: 'tenant_st_marys',
        title: 'Maximum of Three Marks (C++)',
        language: 'cpp',
        difficulty: 'easy',
        classLabel: 'Class 11 · CS',
        prompt: 'Read 3 space-separated integers and print the largest.',
        starterCode:
          '#include <iostream>\nusing namespace std;\nint main() {\n  int a, b, c; cin >> a >> b >> c;\n  cout << max(a, max(b, c)) << endl;\n  return 0;\n}\n',
        testCasesJson: JSON.stringify([
          { id: 'tc1', input: '71 86 64', expectedOutput: '86', isHidden: false },
          { id: 'tc2', input: '12 9 12', expectedOutput: '12', isHidden: true },
        ]),
        createdBy: 'Kavitha Krishnan',
        createdAt: now,
      },
      {
        id: 'code_lotus_py',
        tenantId: 'tenant_lotus',
        title: 'Square of N',
        language: 'python',
        difficulty: 'easy',
        classLabel: 'Class 10 · IT',
        prompt: 'Read integer N and print N*N.',
        starterCode: 'n = int(input())\nprint(n * n)\n',
        testCasesJson: JSON.stringify([
          { id: 'tc1', input: '9', expectedOutput: '81', isHidden: false },
          { id: 'tc2', input: '-4', expectedOutput: '16', isHidden: true },
        ]),
        createdBy: 'R. Rajeshwari',
        createdAt: now,
      },
    ])
    .onConflictDoNothing();

  // 12. Seed sample Proctoring Attempt (privacy-safe demo record when admin enables proctoring)
  await db
    .insert(proctoringAttempts)
    .values({
      id: 'proc_seed_1',
      tenantId: 'tenant_st_marys',
      examId: 'test_unit_3_9a',
      examTitle: 'Unit Test 3 · Chemical Reactions & Gravity',
      userId: 'u_student_sanjay',
      studentName: 'Sanjay K',
      consentGiven: true,
      retentionDays: 30,
      flaggedMomentsCount: 2,
      eventsJson: JSON.stringify([
        {
          timestamp: now,
          type: 'consent_granted',
          detail: 'Student confirmed consent; visible recording indicator active (no face recognition).',
          flagged: false,
        },
        {
          timestamp: now,
          type: 'tab_switch',
          detail: 'Window switched away from exam tab for 11 seconds.',
          flagged: true,
        },
        {
          timestamp: now,
          type: 'window_blur',
          detail: 'Browser focus lost during Section B.',
          flagged: true,
        },
      ]),
      snapshotsJson: JSON.stringify([]),
      reviewedStatus: 'pending',
      submittedAt: now,
    })
    .onConflictDoNothing();

  return { seeded: true };
}

/**
 * Optional one-time migration helper: copies any extra rows from an existing legacy SQLite database
 * (passed via --from-sqlite=/path/to/classory.sqlite or LEGACY_SQLITE_PATH) into Cloud SQL PostgreSQL.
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
      await seedDatabase();
      const extraMigrated = await migrateFromLegacySqliteIfRequested();
      const tenantCountRes = await db.select({ total: count() }).from(tenants);
      const userCountRes = await db.select({ total: count() }).from(users);
      const courseCountRes = await db.select({ total: count() }).from(courses);
      console.log(
        `Classory Cloud SQL seed complete: ${tenantCountRes[0]?.total ?? 0} tenants, ${userCountRes[0]?.total ?? 0} users, ${courseCountRes[0]?.total ?? 0} courses.` +
          (extraMigrated > 0 ? ` Migrated ${extraMigrated} extra legacy SQLite records.` : '')
      );
      await pool.end();
      process.exit(0);
    } catch (error) {
      console.error('Migration/seed failed:', error);
      await pool.end().catch(() => {});
      process.exit(1);
    }
  })();
}
