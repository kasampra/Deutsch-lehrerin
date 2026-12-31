import { FeedbackReport } from "../types";
import { AIProvider } from "./aiProvider";

export interface TrainingExercise {
  german: string;
  english: string;
  focus: string; // e.g., "Dativ Case", "Verb Conjugation"
}

export async function generatePersonalizedTraining(
  provider: AIProvider,
  report: FeedbackReport
): Promise<TrainingExercise[]> {
  const prompt = `
    Based on the following feedback for a learner of German, write 5 correct German practice sentences.
    
    FEEDBACK SUMMARY:
    ${report.generalSummary}
    
    AREAS FOR IMPROVEMENT:
    Grammar: ${report.grammar.areasForImprovement.join(", ")}
    Vocabulary: ${report.vocabulary.areasForImprovement.join(", ")}

    Respond ONLY with a JSON array of objects:
    [{ "german": "sentence", "english": "translation", "focus": "reason for this exercise" }]
  `;

  try {
    // Reuse the chat method for simple generation
    const response = await provider.chat(prompt, "You are an exercise generator.", []);
    // Simple extraction of JSON if the LLM adds markdown
    const jsonMatch = response.match(/\[[\s\S]*\]/);
    const jsonStr = jsonMatch ? jsonMatch[0] : response;
    const parsed: unknown = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e): e is TrainingExercise =>
      typeof e?.german === "string" && typeof e?.english === "string" && typeof e?.focus === "string");
  } catch (error) {
    console.error("Failed to generate training:", error);
    return [];
  }
}
