import {
  callJevSystemOne,
  compositeFromScores,
  scoreToHundred,
} from "../bot/lib/jev.ts";

async function main() {
  const r = await callJevSystemOne({
    state: {
      subject: "Matangi Rubber IPO",
      dependency: "JK Tyre key customer",
      evidence:
        "Indian IPO; tyre/rubber supplier narrative; key customer JK Tyre concentration risk; GMP soft signal only; thin verified filings in this fixture.",
    },
    questions: {
      overall_attractiveness: {
        type: "score",
        instructions: "Overall attractiveness from state only.",
        criteria: [
          "Very weak / skip",
          "Weak / watch only",
          "Neutral / mixed",
          "Attractive / consider",
          "Strong / high conviction",
        ],
      },
      downside_risk: {
        type: "score",
        instructions: "Downside risk severity from state only.",
        criteria: [
          "Low",
          "Moderate",
          "Elevated",
          "High",
          "Severe",
        ],
      },
      action_frame: {
        type: "choice",
        instructions: "Best frame from state only.",
        criteria: {
          SKIP: "Skip",
          WATCH: "Watch",
          CONSIDER: "Consider",
          APPLY_OR_BUY: "Apply or buy",
        },
      },
      evidence_enough: {
        type: "noul",
        instructions: "Is evidence enough for high confidence?",
      },
    },
  });

  if (!r.ok) {
    console.error(JSON.stringify(r, null, 2));
    process.exit(1);
  }

  const overall = r.result.answers.overall_attractiveness;
  const risk = r.result.answers.downside_risk;
  const overall100 =
    overall?.type === "score" ? scoreToHundred(overall.score, 4) : 0;
  const risk100 =
    risk?.type === "score" ? 100 - scoreToHundred(risk.score, 4) : 0;
  const composite = compositeFromScores([
    { weight: 0.7, score0to100: overall100 },
    { weight: 0.3, score0to100: risk100 },
  ]);

  console.log(
    JSON.stringify(
      {
        ok: true,
        model: r.result.model,
        answers: r.result.answers,
        composite0to100: composite,
        usage: r.result.usage,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
