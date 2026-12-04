import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  callJevSystemOne,
  compositeFromScores,
  scoreToHundred,
  type JevQuestion,
} from "../lib/jev.js";

const FIVE_LEVEL = [
  "Very weak / skip",
  "Weak / watch only",
  "Neutral / mixed",
  "Attractive / consider",
  "Strong / high conviction",
] as const;

const RISK_LEVEL = [
  "Low risk relative to stated facts",
  "Moderate risk — manageable with size limits",
  "Elevated risk — needs tight stop / small size",
  "High risk — easy to lose significant capital",
  "Severe risk — skip or hedge only",
] as const;

const ACTION_CRITERIA = {
  SKIP: "Skip or avoid for now",
  WATCH: "Watchlist; wait for clearer evidence",
  CONSIDER: "Consider a small position or IPO apply within risk budget",
  APPLY_OR_BUY: "Apply / buy with conviction if risk budget fits",
  HOLD: "Hold an existing position; no add",
  TRIM: "Trim or take partial profits / reduce risk",
  ADD: "Add to an existing position within risk budget",
  CUT: "Exit or cut the position",
} as const;

function buildQuestions(kind: "ipo" | "stock" | "fno" | "general"): Record<
  string,
  JevQuestion
> {
  const actionCriteria: Record<string, string> =
    kind === "fno"
      ? {
          SKIP: ACTION_CRITERIA.SKIP,
          WATCH: ACTION_CRITERIA.WATCH,
          HOLD: ACTION_CRITERIA.HOLD,
          TRIM: ACTION_CRITERIA.TRIM,
          ADD: ACTION_CRITERIA.ADD,
          CUT: ACTION_CRITERIA.CUT,
        }
      : {
          SKIP: ACTION_CRITERIA.SKIP,
          WATCH: ACTION_CRITERIA.WATCH,
          CONSIDER: ACTION_CRITERIA.CONSIDER,
          APPLY_OR_BUY: ACTION_CRITERIA.APPLY_OR_BUY,
        };

  return {
    overall_attractiveness: {
      type: "score",
      instructions:
        "Overall opportunity attractiveness for a retail investor based only on the state facts. Do not invent missing data.",
      criteria: [...FIVE_LEVEL],
    },
    business_or_setup_quality: {
      type: "score",
      instructions:
        kind === "fno"
          ? "Quality of the trade setup (regime alignment, levels, risk/reward) based only on the state."
          : "Business / franchise quality based only on the state (moat, customers, execution).",
      criteria: [...FIVE_LEVEL],
    },
    downside_risk: {
      type: "score",
      instructions:
        "Downside risk severity based only on the state (leverage, concentration, listing/gap risk, option decay).",
      criteria: [...RISK_LEVEL],
    },
    evidence_enough: {
      type: "noul",
      instructions:
        "Is the state evidence sufficient to support a high-confidence decision without inventing facts?",
    },
    dependency_material: {
      type: "noul",
      instructions:
        "Is a key customer, parent, index, or commodity dependency material to the outcome based on the state?",
    },
    action_frame: {
      type: "choice",
      instructions:
        "Pick the single best decision frame for the owner based only on the state.",
      criteria: actionCriteria,
    },
  };
}

export default defineTool({
  description: prompt`
    Call TypeSafe Jev Score on assembled market evidence. Returns calibrated
    scores, action Choice, Nouls, and a 0–100 composite. Use after gathering
    facts (research-company / market-decision-stats / news / F&O tools).
    Evidence only — not personalized advice. Requires TYPESAFE_API_KEY.
  `,
  effect: "read",
  inputSchema: z.object({
    kind: z
      .enum(["ipo", "stock", "fno", "general"])
      .default("general")
      .describe("Decision surface — shapes the action Choice set"),
    subject: z
      .string()
      .min(1)
      .describe("Company, IPO, ticker, or F&O subject name"),
    evidence: z
      .string()
      .min(20)
      .describe(
        "Compact factual evidence pack: numbers, news, stats, dependencies. No invented claims.",
      ),
    dependency: z
      .string()
      .optional()
      .describe("Key customer / parent / index / commodity dependency note"),
    peers: z.string().optional().describe("Peer or alternative names + notes"),
    ask: z
      .string()
      .optional()
      .describe("Owner's decision question in one line"),
  }),
  async execute({ kind, subject, evidence, dependency, peers, ask }) {
    const state = {
      subject,
      kind,
      ask: ask ?? null,
      dependency: dependency ?? null,
      peers: peers ?? null,
      evidence,
      rules: [
        "Judge only from state; do not invent filings, prices, OI, or GMP.",
        "GMP and subscription are soft signals only.",
        "This is decision support for Ultron_MS, not personalized financial advice.",
      ],
    };

    const questions = buildQuestions(kind);
    const called = await callJevSystemOne({ state, questions });
    if (!called.ok) {
      return {
        ok: false as const,
        subject,
        kind,
        error: called.error,
        status: called.status ?? null,
        hint: "Set TYPESAFE_API_KEY in .env or hosting secrets, then retry.",
      };
    }

    const answers = called.result.answers;
    const overall = answers.overall_attractiveness;
    const quality = answers.business_or_setup_quality;
    const risk = answers.downside_risk;
    const evidenceEnough = answers.evidence_enough;
    const dependencyMaterial = answers.dependency_material;
    const action = answers.action_frame;

    const overall100 =
      overall?.type === "score" ? scoreToHundred(overall.score, 4) : null;
    const quality100 =
      quality?.type === "score" ? scoreToHundred(quality.score, 4) : null;
    // Invert risk: higher rubric = worse → lower composite contribution
    const risk100 =
      risk?.type === "score" ? 100 - scoreToHundred(risk.score, 4) : null;

    const compositeParts = [
      overall100 != null ? { weight: 0.45, score0to100: overall100 } : null,
      quality100 != null ? { weight: 0.3, score0to100: quality100 } : null,
      risk100 != null ? { weight: 0.25, score0to100: risk100 } : null,
    ].filter((p): p is { weight: number; score0to100: number } => p != null);

    const composite0to100 = compositeFromScores(compositeParts);

    return {
      ok: true as const,
      subject,
      kind,
      model: called.result.model,
      usage: called.result.usage ?? null,
      jevComposite0to100: composite0to100,
      action:
        action?.type === "choice"
          ? {
              choice: action.choice,
              confidence: action.confidence,
              probabilities: action.probabilities,
            }
          : null,
      scores: {
        overallAttractiveness:
          overall?.type === "score"
            ? {
                score: overall.score,
                confidence: overall.confidence,
                outOf: 4,
                legend: overall.legend,
                probabilities: overall.probabilities,
              }
            : null,
        businessOrSetupQuality:
          quality?.type === "score"
            ? {
                score: quality.score,
                confidence: quality.confidence,
                outOf: 4,
                legend: quality.legend,
                probabilities: quality.probabilities,
              }
            : null,
        downsideRisk:
          risk?.type === "score"
            ? {
                score: risk.score,
                confidence: risk.confidence,
                outOf: 4,
                legend: risk.legend,
                probabilities: risk.probabilities,
                note: "Higher score = more severe downside",
              }
            : null,
      },
      nouls: {
        evidenceEnough:
          evidenceEnough?.type === "noul" ? evidenceEnough.noul : null,
        dependencyMaterial:
          dependencyMaterial?.type === "noul"
            ? dependencyMaterial.noul
            : null,
      },
      howToRead: [
        "jevComposite0to100 blends attractiveness + quality − downside risk (weights 0.45/0.30/0.25).",
        "Cite Jev scores with confidence; if evidenceEnough Noul is low, prefer WATCH and say evidence is thin.",
        "Ultron still owns the final consider/watch/skip frame — Jev is a calibrated second opinion.",
      ],
    };
  },
});
