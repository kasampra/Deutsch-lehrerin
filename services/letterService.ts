import { AIProvider } from './aiProvider';

export interface LetterExplanation {
  summaryDe: string;
  summaryEn: string;
  actionRequired: string;
  deadline: string | null;
  /** The sentence from the letter that states the deadline. */
  deadlineQuote: string | null;
  /** False when the quoted sentence is not actually in the letter. */
  deadlineConfirmed: boolean;
}

const INSTRUCTION = `You help people understand official German letters.
Use only what the letter says. Never guess a deadline, amount or duty.
Reply with one JSON object and nothing else:
{
  "summaryDe": "1-2 sentences in simple German",
  "summaryEn": "1-2 sentences in plain English",
  "actionRequired": "what the letter asks the reader to do, in English, or 'Nothing requested'",
  "deadline": "the deadline exactly as the letter gives it, or null",
  "deadlineQuote": "the full sentence from the letter that gives the deadline, copied word for word, or null"
}`;

const squash = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

const asText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() && value.trim().toLowerCase() !== 'null' ? value.trim() : null;

/** Throws when there is no usable answer. Callers must show that, never a stand-in answer. */
export async function explainLetter(provider: AIProvider, letter: string): Promise<LetterExplanation> {
  const reply = await provider.chat(letter, INSTRUCTION, []);
  const json = reply.match(/\{[\s\S]*\}/);
  if (!json) throw new Error('The AI did not return an explanation.');
  const data = JSON.parse(json[0]) as Record<string, unknown>;

  const summaryDe = asText(data.summaryDe);
  const summaryEn = asText(data.summaryEn);
  const actionRequired = asText(data.actionRequired);
  if (!summaryDe || !summaryEn || !actionRequired) throw new Error('The explanation is incomplete.');

  const deadline = asText(data.deadline);
  const deadlineQuote = asText(data.deadlineQuote);
  const quoted = deadlineQuote ? squash(deadlineQuote) : '';
  return {
    summaryDe,
    summaryEn,
    actionRequired,
    deadline,
    deadlineQuote,
    deadlineConfirmed:
      !!deadline && !!quoted && squash(letter).includes(quoted) && quoted.includes(squash(deadline)),
  };
}
