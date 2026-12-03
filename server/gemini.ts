import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { rateLimits } from '../src/db/schema.ts';
import type { LessonNote, QuestionType } from '../src/shared/types.ts';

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
    .map((m) => `${m.role === 'student' ? 'Student' : 'Clay AI'}: ${m.text}`)
    .join('\n');

  const systemInstruction = `You are Clay, an encouraging school AI tutor for ${params.studentName} (${params.classLabel}).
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
}): Promise<GeneratedQuestionDraft[]> {
  const ai = getGeminiClient();

  const prompt = `Create ${params.count} school assessment questions for ${params.classLabel} ${params.subject}, chapter "${params.chapter}".
Allowed question types: ${params.questionTypes.join(', ')}.
Source material / notes provided by teacher:
${params.sourceMaterial || `Standard ${params.classLabel} ${params.subject} curriculum on ${params.chapter}.`}

Requirements:
- For 'mcq' or 'multi_select', provide 4 clear options in the options array, and set correctAnswer to the exact matching option text (or comma-separated options for multi_select).
- For 'fill_blank' or 'descriptive', return an empty options array [] and put the model answer or rubric in correctAnswer.
- Provide a short 1-sentence explanation for every question.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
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
