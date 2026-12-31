import { describe, expect, it, vi } from 'vitest';
import { EVERYDAY_SENTENCES } from '../constants';
import { GRAMMAR_DRILLS } from '../constants/grammarDrills';
import { parseFeedback } from '../services/feedbackService';
import { explainLetter } from '../services/letterService';
import { isStopCommand } from '../services/localLiveClient';
import { importSovereignData } from '../utils/progressUtils';
import { goodReport } from './helpers';

const letter = 'Hiermit kündigen wir den Vertrag.\nSie können bis zum 5. Januar\nwidersprechen.';
const ai = (reply: unknown) => ({
  chat: vi.fn(async () => (typeof reply === 'string' ? reply : JSON.stringify(reply))),
  generateFeedback: vi.fn(),
});
const answer = {
  summaryDe: 'Der Vertrag endet.',
  summaryEn: 'The contract ends.',
  actionRequired: 'Object if you disagree.',
  deadline: '5. Januar',
  deadlineQuote: 'Sie können bis zum 5. Januar widersprechen.',
};

describe('letter explainer', () => {
  it('confirms a deadline that is in the letter, despite line breaks', async () =>
    expect(await explainLetter(ai(answer), letter)).toMatchObject({ deadline: '5. Januar', deadlineConfirmed: true }));
  it('does not confirm a made-up deadline', async () => {
    const invented = { ...answer, deadline: '4 Wochen', deadlineQuote: 'Antworten Sie innerhalb von 4 Wochen.' };
    expect((await explainLetter(ai(invented), letter)).deadlineConfirmed).toBe(false);
    expect((await explainLetter(ai({ ...answer, deadline: '15. Januar' }), letter)).deadlineConfirmed).toBe(false);
    expect((await explainLetter(ai({ ...answer, deadlineQuote: null }), letter)).deadlineConfirmed).toBe(false);
  });
  it('fails instead of filling gaps', async () => {
    await expect(explainLetter(ai('Das ist ein Brief.'), letter)).rejects.toThrow();
    await expect(explainLetter(ai({ summaryDe: 'x' }), letter)).rejects.toThrow();
  });
});

describe('stop command', () => {
  it.each(['Stop', 'Ich bin fertig.', 'Okay, ich bin fertig', 'Vielen Dank, auf Wiedersehen!'])('ends on "%s"', (t) =>
    expect(isStopCommand(t)).toBe(true));
  it.each(['Der Bus stoppt hier', 'Ich bin fertig mit der Arbeit', 'Am Ende war es gut', 'An der Stoppuhr'])('continues on "%s"', (t) =>
    expect(isStopCommand(t)).toBe(false));
});

describe('report check', () => {
  it('accepts a good report and limits scores to 1 to 10', () => {
    expect(parseFeedback('```json\n' + JSON.stringify(goodReport) + '\n```').grammar.score).toBe(6);
    expect(parseFeedback(JSON.stringify({ ...goodReport, grammar: { score: 99 } })).grammar).toEqual({
      score: 10, strengths: [], areasForImprovement: [], actionableTips: [],
    });
  });
  it('rejects a report without scores', () => expect(() => parseFeedback('{"grammar":{}}')).toThrow());
});

describe('learning content', () => {
  it('has one right answer in every drill', () => {
    for (const d of GRAMMAR_DRILLS) {
      expect(d.options.filter((o) => o === d.correctAnswer), d.id).toHaveLength(1);
      expect(new Set(d.options).size, d.id).toBe(d.options.length);
    }
    expect(new Set(GRAMMAR_DRILLS.map((d) => d.id)).size).toBe(GRAMMAR_DRILLS.length);
  });
  it('has no duplicate sentences', () =>
    expect(new Set(EVERYDAY_SENTENCES.map((s) => s.german)).size).toBe(EVERYDAY_SENTENCES.length));
});

it('skips damaged cards when restoring a backup', () => {
  localStorage.clear();
  const card = { id: 'a', front: 'a', back: 'b', dueDate: 1 };
  const backup = { schema: 'deutsch_lehrerin_sovereign_backup_v1', flashcards: [{ id: 'x' }, null, card] };
  expect(importSovereignData(JSON.stringify(backup))).toMatchObject({ success: true, flashcardsCount: 1 });
});
