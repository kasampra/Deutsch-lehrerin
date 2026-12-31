import { TutorStrictness } from '../types';

const STRICTNESS: Record<TutorStrictness, string> = {
  [TutorStrictness.GENTLE]: 'Only correct major errors that break communication.',
  [TutorStrictness.BALANCED]: 'Correct significant grammar and vocabulary errors.',
  [TutorStrictness.STRICT]: 'Correct every grammatical, gender or case error.',
};

/** The one place that adds correction rules to a scenario, for every AI provider. */
export function buildInstruction(scenario: string, strictness: TutorStrictness): string {
  return `${scenario}

${STRICTNESS[strictness]}
Never invent a mistake. If a sentence is correct, do not correct it.
When you correct a mistake, put the correction at the start of your answer in exactly this format:
[Korrektur: "wrong text" -> "right text" | short explanation]
Example:
[Korrektur: "Ich habe nach Hause gegangen" -> "Ich bin nach Hause gegangen" | "gehen" bildet das Perfekt mit "sein".] Und was hast du dann gemacht?
Explain in simple German. Add English in brackets if the rule is difficult.`;
}
