import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { and, eq, inArray, or } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { driveFiles, rateLimits } from '../src/db/schema.ts';
import { classifyDriveFileForAi } from '../src/shared/workspaceRoles.ts';
import { getTenantObject } from './storage.ts';
import type {
  LessonNote,
  MonkQuestionPaperDraft,
  QuestionType,
  UserProfile,
} from '../src/shared/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function evaluateSlidingWindowRateLimit(
  timestamps: number[],
  now: number,
  limit = 20,
  windowMs = 60_000
): { allowed: boolean; nextTimestamps: number[] } {
  const active = timestamps.filter((t) => now - t < windowMs);
  if (active.length >= limit) {
    return { allowed: false, nextTimestamps: active };
  }
  return { allowed: true, nextTimestamps: [...active, now] };
}

// Stateless DB-backed sliding-window rate limiter shared across Cloud Run instances
export async function checkAiRateLimit(key: string, limit = 20, windowMs = 60_000): Promise<boolean> {
  const now = Date.now();
  try {
    const existing = await db.select().from(rateLimits).where(eq(rateLimits.key, key));
    let currentTimestamps: number[] = [];
    if (existing[0]?.timestampsJson) {
      try {
        currentTimestamps = JSON.parse(existing[0].timestampsJson) as number[];
      } catch {
        currentTimestamps = [];
      }
    }

    const evaluation = evaluateSlidingWindowRateLimit(currentTimestamps, now, limit, windowMs);
    await db
      .insert(rateLimits)
      .values({
        key,
        timestampsJson: JSON.stringify(evaluation.nextTimestamps),
        updatedAt: new Date(now).toISOString(),
      })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          timestampsJson: JSON.stringify(evaluation.nextTimestamps),
          updatedAt: new Date(now).toISOString(),
        },
      });

    return evaluation.allowed;
  } catch (error) {
    console.error('Database query failed in checkAiRateLimit:', error);
    throw new Error('Rate limit check failed.', { cause: error });
  }
}

const STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'and', 'any', 'are', 'because',
  'been', 'before', 'being', 'below', 'between', 'both', 'but', 'can', 'could', 'did', 'does',
  'doing', 'done', 'down', 'during', 'each', 'explain', 'few', 'for', 'from', 'further', 'give',
  'had', 'has', 'have', 'having', 'help', 'here', 'how', 'into', 'just', 'know', 'like', 'make',
  'many', 'may', 'mean', 'more', 'most', 'much', 'must', 'need', 'not', 'now', 'off', 'only',
  'other', 'our', 'out', 'over', 'own', 'please', 'question', 'same', 'should', 'show', 'some',
  'such', 'tell', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'today', 'under', 'until', 'very', 'want', 'was', 'were', 'what',
  'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'yesterday',
  'you', 'your',
]);

function normalizeToken(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (cleaned.length <= 3) return cleaned;
  if (cleaned.endsWith('ing') && cleaned.length > 5) return cleaned.slice(0, -3);
  if (cleaned.endsWith('ed') && cleaned.length > 4) return cleaned.slice(0, -2);
  if (cleaned.endsWith('es') && cleaned.length > 4) return cleaned.slice(0, -2);
  if (cleaned.endsWith('s') && cleaned.length > 4) return cleaned.slice(0, -1);
  return cleaned;
}

function extractKeywords(text: string): string[] {
  return text
    .split(/[^a-zA-Z0-9]+/)
    .map((w) => w.toLowerCase().trim())
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map(normalizeToken)
    .filter((w) => w.length >= 3);
}

export interface ClayGroundingResult {
  grounded: boolean;
  matchedLessonTitle: string | null;
  availableChapters: string[];
  declineMessage: string;
}

export function evaluateClayLessonGrounding(question: string, lessons: LessonNote[]): ClayGroundingResult {
  const availableChapters = Array.from(new Set(lessons.map((l) => `${l.subject}: ${l.chapter}`)));
  const chapterListText =
    availableChapters.length > 0
      ? availableChapters.join(', ')
      : 'no teacher lessons uploaded yet';

  const declineMessage =
    availableChapters.length > 0
      ? `I can only answer questions from your teachers' uploaded lessons (${chapterListText}). Ask me a concept or equation from one of those chapters, and we can work through it step by step!`
      : `Your teachers haven't uploaded lesson notes for your class yet. Once your teacher adds a chapter note, I'll help you step by step from that material.`;

  if (lessons.length === 0) {
    return {
      grounded: false,
      matchedLessonTitle: null,
      availableChapters,
      declineMessage,
    };
  }

  const questionKeywords = extractKeywords(question);
  if (questionKeywords.length === 0) {
    return {
      grounded: false,
      matchedLessonTitle: null,
      availableChapters,
      declineMessage,
    };
  }

  let bestTitle: string | null = null;
  let bestScore = 0;

  for (const lesson of lessons) {
    const lessonText = `${lesson.title} ${lesson.subject} ${lesson.chapter} ${lesson.content}`;
    const lessonTokens = new Set(extractKeywords(lessonText));
    let score = 0;
    for (const kw of questionKeywords) {
      if (lessonTokens.has(kw)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTitle = lesson.title;
    }
  }

  if (bestScore >= 1 && bestTitle) {
    return {
      grounded: true,
      matchedLessonTitle: bestTitle,
      availableChapters,
      declineMessage: '',
    };
  }

  return {
    grounded: false,
    matchedLessonTitle: null,
    availableChapters,
    declineMessage,
  };
}

export async function askClayTutor(params: {
  question: string;
  studentName: string;
  classLabel: string;
  lessons: LessonNote[];
  history: Array<{ role: 'student' | 'clay'; text: string }>;
}): Promise<{ answer: string; sourceLesson: string; grounded: boolean }> {
  const grounding = evaluateClayLessonGrounding(params.question, params.lessons);
  const tokens = extractKeywords(params.question);
  const isShortConversationalFollowup = params.history.length > 0 && tokens.length <= 1;

  if (!grounding.grounded && !isShortConversationalFollowup) {
    return {
      answer: grounding.declineMessage,
      sourceLesson: 'Lesson Grounding Guard',
      grounded: false,
    };
  }

  const ai = getGeminiClient();

  const lessonContext = params.lessons
    .map(
      (l) =>
        `LESSON [${l.title}] (Subject: ${l.subject}, Chapter: ${l.chapter}, Teacher: ${l.teacherName}):\n${l.content}`
    )
    .join('\n\n---\n\n');

  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role === 'student' ? 'Student' : 'Monk AI'}: ${m.text}`)
    .join('\n');

  const systemInstruction = `You are Monk AI, an encouraging school AI tutor for ${params.studentName} (${params.classLabel}).
STRICT RULES:
1. Answer ONLY using concepts and facts present in the TEACHER LESSON NOTES provided below. Do not bring in outside syllabus or unrelated facts.
2. Explain step-by-step in clear, concise, student-friendly language instead of giving the final homework answer away directly. Ask one short guiding follow-up question at the end.
3. If the student's question is outside the uploaded teacher notes, politely decline and list the available uploaded chapters (${grounding.availableChapters.join(', ')}).
4. Keep responses concise (3-5 sentences) so they read well on a mobile phone over 4G.

TEACHER LESSON NOTES:
${lessonContext}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: recentHistory
      ? `Recent conversation:\n${recentHistory}\n\nStudent's new question: ${params.question}`
      : params.question,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const answer = (response.text ?? '').trim();
  if (!answer) {
    throw new Error('Empty response from Gemini');
  }

  return {
    answer,
    sourceLesson: grounding.matchedLessonTitle ?? params.lessons[0]?.title ?? 'Teacher Lesson Notes',
    grounded: true,
  };
}

export interface AuthorizedDriveDocForAi {
  id: string;
  fileName: string;
  mimeType: string;
  kind: 'text' | 'pdf' | 'image';
  textContent?: string;
  base64Data?: string;
}

export async function loadAuthorizedDriveDocsForAi(
  tenantId: string,
  user: Pick<UserProfile, 'id' | 'role'>,
  driveFileIds: string[]
): Promise<AuthorizedDriveDocForAi[]> {
  const uniqueIds = Array.from(new Set(driveFileIds.map((id) => id.trim()).filter(Boolean))).slice(0, 5);
  if (uniqueIds.length === 0) return [];

  const rows = await db
    .select()
    .from(driveFiles)
    .where(
      and(
        eq(driveFiles.tenantId, tenantId),
        inArray(driveFiles.id, uniqueIds),
        or(eq(driveFiles.scope, 'school'), eq(driveFiles.ownerUserId, user.id))
      )
    );

  if (rows.length !== uniqueIds.length) {
    throw new Error('DRIVE_FILE_ACCESS_DENIED');
  }

  const docs: AuthorizedDriveDocForAi[] = [];
  for (const row of rows) {
    const kind = classifyDriveFileForAi(row.fileName, row.mimeType);
    if (kind === 'unsupported') {
      throw new Error(`UNSUPPORTED_DRIVE_FILE:${row.fileName}`);
    }
    const stored = await getTenantObject({ objectKey: row.storagePath, tenantId });
    if (!stored) {
      throw new Error(`MISSING_DRIVE_BLOB:${row.fileName}`);
    }
    if (kind === 'text') {
      docs.push({
        id: row.id,
        fileName: row.fileName,
        mimeType: row.mimeType || stored.mimeType || 'text/plain',
        kind: 'text',
        textContent: stored.buffer.toString('utf8').slice(0, 20_000),
      });
    } else {
      docs.push({
        id: row.id,
        fileName: row.fileName,
        mimeType:
          kind === 'pdf'
            ? 'application/pdf'
            : row.mimeType && row.mimeType.startsWith('image/')
              ? row.mimeType
              : 'image/png',
        kind,
        base64Data: stored.buffer.toString('base64'),
      });
    }
  }
  return docs;
}

function buildMultimodalContents(
  mainText: string,
  driveDocs: AuthorizedDriveDocForAi[]
): string | Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> {
  if (driveDocs.length === 0) return mainText;
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  for (const doc of driveDocs) {
    if (doc.kind === 'text' && doc.textContent) {
      parts.push({ text: `SELECTED DRIVE DOCUMENT [${doc.fileName}]:\n${doc.textContent}` });
    } else if (doc.base64Data) {
      parts.push({ text: `Attached Drive file [${doc.fileName}] (${doc.mimeType}):` });
      parts.push({ inlineData: { mimeType: doc.mimeType, data: doc.base64Data } });
    }
  }
  parts.push({ text: mainText });
  return parts;
}

export interface GeneratedQuestionDraft {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export async function generateTestQuestionsWithAi(params: {
  subject: string;
  chapter: string;
  classLabel: string;
  sourceMaterial: string;
  questionTypes: QuestionType[];
  count: number;
  driveDocs?: AuthorizedDriveDocForAi[];
}): Promise<GeneratedQuestionDraft[]> {
  const ai = getGeminiClient();

  const prompt = `Create ${params.count} school assessment questions for ${params.classLabel} ${params.subject}, chapter "${params.chapter}".
Allowed question types: ${params.questionTypes.join(', ')}.
Source material / notes provided by teacher:
${params.sourceMaterial || (params.driveDocs?.length ? 'Use the attached Drive study material files.' : `Standard ${params.classLabel} ${params.subject} curriculum on ${params.chapter}.`)}

Requirements:
- For 'mcq' or 'multi_select', provide 4 clear options in the options array, and set correctAnswer to the exact matching option text (or comma-separated options for multi_select).
- For 'fill_blank' or 'descriptive', return an empty options array [] and put the model answer or rubric in correctAnswer.
- Provide a short 1-sentence explanation for every question.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: buildMultimodalContents(prompt, params.driveDocs ?? []),
    config: {
      systemInstruction:
        'You are an expert Indian K-12 school teacher and paper setter. Output strictly valid JSON matching the schema.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING },
            prompt: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING },
            difficulty: { type: Type.STRING },
          },
          required: ['type', 'prompt', 'options', 'correctAnswer', 'explanation', 'difficulty'],
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '[]').trim()) as GeneratedQuestionDraft[];
  return parsed.map((q) => ({
    type: (['mcq', 'multi_select', 'fill_blank', 'descriptive'].includes(q.type) ? q.type : 'mcq') as QuestionType,
    prompt: String(q.prompt),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    correctAnswer: String(q.correctAnswer),
    explanation: String(q.explanation),
    difficulty: (['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium') as
      | 'easy'
      | 'medium'
      | 'hard',
  }));
}

export async function askMonkStudent(params: {
  mode: 'assignment_work' | 'daily_quiz' | 'chat';
  prompt: string;
  studentName: string;
  classLabel: string;
  subject?: string;
  chapter?: string;
  questionCount?: number;
  lessons: LessonNote[];
  driveDocs: AuthorizedDriveDocForAi[];
  history: Array<{ role: string; text: string }>;
}): Promise<{
  answer: string;
  sourceLesson: string;
  quizQuestions?: GeneratedQuestionDraft[];
}> {
  const ai = getGeminiClient();
  const lessonContext = params.lessons
    .map(
      (l) =>
        `LESSON [${l.title}] (Subject: ${l.subject}, Chapter: ${l.chapter}, Teacher: ${l.teacherName}):\n${l.content}`
    )
    .join('\n\n---\n\n');
  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role === 'student' || m.role === 'user' ? 'Student' : 'Monk AI'}: ${m.text}`)
    .join('\n');

  const sourceTag =
    params.driveDocs.length > 0
      ? `Drive: ${params.driveDocs.map((d) => d.fileName).join(', ')}`
      : params.lessons[0]?.title || 'School Curriculum Notes';

  if (params.mode === 'daily_quiz') {
    const count = Math.max(3, Math.min(10, params.questionCount ?? 5));
    const quizPrompt = `Generate a ${count}-question interactive Daily Quiz for student ${params.studentName} (${params.classLabel}).
Topic / focus: ${params.prompt}
${params.subject ? `Subject: ${params.subject}` : ''} ${params.chapter ? `Chapter: ${params.chapter}` : ''}
Ground questions in the provided teacher lessons and any attached Drive documents.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: buildMultimodalContents(
        lessonContext ? `${quizPrompt}\n\nTEACHER LESSON NOTES:\n${lessonContext}` : quizPrompt,
        params.driveDocs
      ),
      config: {
        systemInstruction:
          'You are Monk AI, a supportive school study companion. Output valid JSON array of MCQ practice questions with 4 options each.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              prompt: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
              difficulty: { type: Type.STRING },
            },
            required: ['type', 'prompt', 'options', 'correctAnswer', 'explanation', 'difficulty'],
          },
        },
      },
    });
    const rawDrafts = JSON.parse((response.text ?? '[]').trim()) as GeneratedQuestionDraft[];
    const quizQuestions: GeneratedQuestionDraft[] = rawDrafts.map((q) => ({
      type: 'mcq',
      prompt: String(q.prompt),
      options: Array.isArray(q.options) ? q.options.map(String) : [],
      correctAnswer: String(q.correctAnswer),
      explanation: String(q.explanation || ''),
      difficulty: (['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium') as
        | 'easy'
        | 'medium'
        | 'hard',
    }));

    return {
      answer: `Created a ${quizQuestions.length}-question Daily Quiz on "${params.prompt}". Try answering each question interactively below.`,
      sourceLesson: sourceTag,
      quizQuestions,
    };
  }

  const modeDirective =
    params.mode === 'assignment_work'
      ? 'Help the student structure, outline, and verify their assignment work step by step without doing dishonest copy-paste shortcuts. Give a clear rubric checklist and worked hints.'
      : 'Answer concisely and clearly, teaching step by step and ending with one guiding check question.';

  const systemInstruction = `You are Monk AI, a helpful and encouraging school study companion for ${params.studentName} (${params.classLabel || 'Student'}).
${modeDirective}
Always prioritize facts from the school teacher lesson notes and any attached Drive files.
${lessonContext ? `\nTEACHER LESSON NOTES:\n${lessonContext}` : ''}`;

  const promptText = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nStudent request: ${params.prompt}`
    : params.prompt;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: buildMultimodalContents(promptText, params.driveDocs),
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const answer = (response.text ?? '').trim();
  if (!answer) {
    throw new Error('Empty response from Gemini');
  }
  return { answer, sourceLesson: sourceTag };
}

export async function runMonkTeacherTool(params: {
  mode: 'question_paper' | 'quiz' | 'teaching_material' | 'chat';
  prompt: string;
  teacherName: string;
  classLabel: string;
  subject: string;
  chapter: string;
  questionCount?: number;
  durationMinutes?: number;
  lessons: LessonNote[];
  driveDocs: AuthorizedDriveDocForAi[];
  history: Array<{ role: string; text: string }>;
}): Promise<{
  answer: string;
  sourceLesson: string;
  paperDraft?: MonkQuestionPaperDraft;
}> {
  const ai = getGeminiClient();
  const lessonContext = params.lessons
    .map(
      (l) =>
        `LESSON [${l.title}] (Subject: ${l.subject}, Chapter: ${l.chapter}):\n${l.content}`
    )
    .join('\n\n---\n\n');
  const sourceTag =
    params.driveDocs.length > 0
      ? `Drive: ${params.driveDocs.map((d) => d.fileName).join(', ')}`
      : params.lessons[0]?.title || `${params.subject || 'Subject'} Notes`;

  if (params.mode === 'question_paper' || params.mode === 'quiz') {
    const count = Math.max(2, Math.min(15, params.questionCount ?? 6));
    const duration = Math.max(10, Math.min(180, params.durationMinutes ?? 45));
    const isQuiz = params.mode === 'quiz';
    const userPrompt = `Design a structured ${isQuiz ? 'classroom quiz' : 'school question paper'} for ${params.classLabel || 'Class 10'} ${params.subject || 'Science'} (${params.chapter || 'General'}).
Teacher instructions: ${params.prompt}
Target total questions: ${count}. Duration: ${duration} minutes.
${lessonContext ? `\nSCHOOL LESSON NOTES:\n${lessonContext}` : ''}
Return valid JSON matching the exact paper schema.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: buildMultimodalContents(userPrompt, params.driveDocs),
      config: {
        systemInstruction:
          'You are Monk AI, an expert academic paper-setter for K-12 teachers. Return strictly valid JSON for the question paper sections and questions.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            classLabel: { type: Type.STRING },
            totalMarks: { type: Type.INTEGER },
            durationMinutes: { type: Type.INTEGER },
            instructions: { type: Type.STRING },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  marksPerQuestion: { type: Type.INTEGER },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        type: { type: Type.STRING },
                        prompt: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctAnswer: { type: Type.STRING },
                        explanation: { type: Type.STRING },
                        difficulty: { type: Type.STRING },
                      },
                      required: ['type', 'prompt', 'options', 'correctAnswer', 'explanation', 'difficulty'],
                    },
                  },
                },
                required: ['title', 'marksPerQuestion', 'questions'],
              },
            },
          },
          required: ['title', 'subject', 'classLabel', 'totalMarks', 'durationMinutes', 'instructions', 'sections'],
        },
      },
    });

    const raw = JSON.parse((response.text ?? '{}').trim()) as Partial<MonkQuestionPaperDraft>;
    const normalizedSections = (Array.isArray(raw.sections) ? raw.sections : []).map((sec, idx) => ({
      title: String(sec.title || `Section ${String.fromCharCode(65 + idx)}`),
      marksPerQuestion: Math.max(1, Number(sec.marksPerQuestion) || 2),
      questions: (Array.isArray(sec.questions) ? sec.questions : []).map((q) => ({
        type: (['mcq', 'multi_select', 'fill_blank', 'descriptive'].includes(q.type) ? q.type : 'mcq') as QuestionType,
        prompt: String(q.prompt || ''),
        options: Array.isArray(q.options) ? q.options.map(String) : [],
        correctAnswer: String(q.correctAnswer || ''),
        explanation: String(q.explanation || ''),
        difficulty: (['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium') as
          | 'easy'
          | 'medium'
          | 'hard',
      })),
    }));

    const totalQ = normalizedSections.reduce((acc, s) => acc + s.questions.length, 0);
    const totalMarks =
      Number(raw.totalMarks) ||
      normalizedSections.reduce((acc, s) => acc + s.questions.length * s.marksPerQuestion, 0);

    const paperDraft: MonkQuestionPaperDraft = {
      title: String(raw.title || `${params.subject || 'Assessment'} ${isQuiz ? 'Quiz' : 'Question Paper'}`),
      subject: String(raw.subject || params.subject || 'Science'),
      classLabel: String(raw.classLabel || params.classLabel || 'Class 10'),
      totalMarks,
      durationMinutes: Number(raw.durationMinutes) || duration,
      instructions: String(raw.instructions || 'Answer all questions clearly.'),
      sections: normalizedSections,
    };

    return {
      answer: `Drafted "${paperDraft.title}" with ${totalQ} questions across ${paperDraft.sections.length} section(s) (${paperDraft.totalMarks} marks · ${paperDraft.durationMinutes} min). Review and edit the draft before saving to Question Bank or publishing to Exams.`,
      sourceLesson: sourceTag,
      paperDraft,
    };
  }

  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role === 'student' || m.role === 'user' ? 'Teacher' : 'Monk AI'}: ${m.text}`)
    .join('\n');

  const systemInstruction =
    params.mode === 'teaching_material'
      ? `You are Monk AI, a curriculum co-pilot for teacher ${params.teacherName}. Generate structured teaching materials, lesson outlines, worked examples, board prompts, and classroom activities for ${params.classLabel || 'Class 10'} ${params.subject || ''}. Ground content in attached Drive documents and school notes when provided.`
      : `You are Monk AI, an academic assistant for teacher ${params.teacherName}. Help with lesson planning, differentiation, rubric clarity, and classroom explanations grounded in uploaded school notes and attached Drive documents.`;

  const mainText = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nTeacher request (${params.subject} · ${params.classLabel}): ${params.prompt}${lessonContext ? `\n\nSCHOOL NOTES:\n${lessonContext}` : ''}`
    : `${params.prompt}${lessonContext ? `\n\nSCHOOL NOTES:\n${lessonContext}` : ''}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: buildMultimodalContents(mainText, params.driveDocs),
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const answer = (response.text ?? '').trim();
  if (!answer) throw new Error('Empty response from Gemini');
  return { answer, sourceLesson: sourceTag };
}

export async function generateRemedialStudyPlanWithAi(params: {
  studentName: string;
  classLabel: string;
  subject: string;
  topic: string;
  notes?: string;
}): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Create a concise 3-step remedial tutoring study plan for ${params.studentName} (${params.classLabel}) on ${params.subject} — "${params.topic}".
Teacher notes: ${params.notes || 'Needs concept reinforcement and guided practice.'}
Keep it practical (3 bullet steps, 10-minute checkpoints).`,
    config: {
      systemInstruction: 'You are Monk AI assisting a school teacher prepare a targeted 1-on-1 tutoring plan.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  return (response.text ?? '').trim();
}

export async function gradeAnswerWithAi(params: {
  questionPrompt: string;
  referenceAnswer: string;
  studentAnswer: string;
  maxMarks: number;
}): Promise<{ awardedMarks: number; feedback: string; conceptGap: string }> {
  const ai = getGeminiClient();

  const prompt = `Grade this student's written answer fairly against the teacher's rubric.
Question: ${params.questionPrompt}
Reference / Rubric Answer: ${params.referenceAnswer}
Maximum Marks: ${params.maxMarks}
Student's Answer: ${params.studentAnswer}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a supportive school examiner. Return integer awardedMarks between 0 and maxMarks, 1-2 sentences of constructive feedback, and a short conceptGap label ("None" if full marks).',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          awardedMarks: { type: Type.INTEGER },
          feedback: { type: Type.STRING },
          conceptGap: { type: Type.STRING },
        },
        required: ['awardedMarks', 'feedback', 'conceptGap'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    awardedMarks: number;
    feedback: string;
    conceptGap: string;
  };
  const clampedMarks = Math.max(0, Math.min(params.maxMarks, Math.round(Number(parsed.awardedMarks) || 0)));
  return {
    awardedMarks: clampedMarks,
    feedback: String(parsed.feedback || 'Evaluated against rubric.'),
    conceptGap: String(parsed.conceptGap || 'Review concept'),
  };
}
