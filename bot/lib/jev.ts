import { loadLocalEnv } from "./smtp.js";

const TYPESAFE_URL = "https://api.typesafe.ai/v1/systemone";
const DEFAULT_MODEL = "jev-latest";

export type JevScoreCriteria = string[] | Record<string, string>;

export type JevQuestion =
  | {
      type: "score";
      instructions: string;
      criteria: JevScoreCriteria;
    }
  | {
      type: "choice";
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: "noul";
      instructions: string;
    };

export type JevScoreAnswer = {
  type: "score";
  score: number;
  confidence: number;
  probabilities: Record<string, number>;
  legend: Record<string, string>;
};

export type JevChoiceAnswer = {
  type: "choice";
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
};

export type JevNoulAnswer = {
  type: "noul";
  noul: number;
};

export type JevAnswer = JevScoreAnswer | JevChoiceAnswer | JevNoulAnswer;

export type JevSystemOneResult = {
  model: string;
  answers: Record<string, JevAnswer>;
  usage?: { input_tokens?: number; output_tokens?: number };
};

export function resolveTypesafeApiKey(): string | null {
  loadLocalEnv();
  const key =
    process.env.TYPESAFE_API_KEY?.trim() ||
    process.env.JEV_API_KEY?.trim() ||
    "";
  return key.length > 0 ? key : null;
}

export async function callJevSystemOne(input: {
  state: unknown;
  questions: Record<string, JevQuestion>;
  model?: string;
  apiKey?: string;
}): Promise<
  | { ok: true; result: JevSystemOneResult }
  | { ok: false; error: string; status?: number }
> {
  const apiKey = input.apiKey ?? resolveTypesafeApiKey();
  if (!apiKey) {
    return {
      ok: false,
      error:
        "TYPESAFE_API_KEY (or JEV_API_KEY) is not set. Add it to local .env or hosting secrets.",
    };
  }

  let response: Response;
  try {
    response = await fetch(TYPESAFE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: input.model ?? DEFAULT_MODEL,
        state: input.state,
        questions: input.questions,
      }),
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const text = await response.text();
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: text.slice(0, 800) || `HTTP ${response.status}`,
    };
  }

  try {
    const result = JSON.parse(text) as JevSystemOneResult;
    return { ok: true, result };
  } catch {
    return { ok: false, error: "Invalid JSON from TypeSafe Jev API" };
  }
}

/** Map a 0..(n-1) rubric score to 0–100. */
export function scoreToHundred(score: number, maxLevel: number): number {
  if (maxLevel <= 0) return 0;
  return Math.max(0, Math.min(100, (score / maxLevel) * 100));
}

export function compositeFromScores(
  parts: Array<{ weight: number; score0to100: number }>,
): number {
  const w = parts.reduce((a, p) => a + p.weight, 0);
  if (w <= 0) return 0;
  const sum = parts.reduce((a, p) => a + p.weight * p.score0to100, 0);
  return Math.round((sum / w) * 10) / 10;
}
