import { FeedbackCategory, FeedbackReport, TranscriptionItem } from '../types';

export function feedbackPrompt(history: TranscriptionItem[]): string {
  const transcript = history.map((item) => `${item.speaker.toUpperCase()}: ${item.text}`).join('\n');
  return `You are an expert German teacher. Assess the student's (USER) German in this transcript.
The transcript comes from speech recognition, so do not judge pronunciation or spelling.

Respond ONLY with a JSON object in this structure. Scores are whole numbers from 1 to 10.
{
  "grammar": { "score": 5, "strengths": [], "areasForImprovement": [], "actionableTips": [] },
  "vocabulary": { "score": 5, "strengths": [], "areasForImprovement": [], "actionableTips": [] },
  "generalSummary": "string"
}

TRANSCRIPT:
${transcript}`;
}

const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

function category(value: any): FeedbackCategory {
  const score = Number(value?.score);
  if (!Number.isFinite(score)) throw new Error('The report has no score.');
  return {
    score: Math.min(10, Math.max(1, Math.round(score))),
    strengths: list(value.strengths),
    areasForImprovement: list(value.areasForImprovement),
    actionableTips: list(value.actionableTips),
  };
}

/** Checks a model's reply before the app shows or stores it. */
export function parseFeedback(reply: string): FeedbackReport {
  const json = reply.match(/\{[\s\S]*\}/);
  if (!json) throw new Error('The AI did not return a report.');
  const data = JSON.parse(json[0]);
  return {
    grammar: category(data.grammar),
    vocabulary: category(data.vocabulary),
    generalSummary: typeof data.generalSummary === 'string' ? data.generalSummary : '',
  };
}
