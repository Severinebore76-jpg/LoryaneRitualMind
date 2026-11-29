import editorial from "../../content/personalized/index.cjs";
import { previewPersonalizedRitual } from "./personalizedEditorialPreview.mjs";

export function composePersonalizedRitual(cycle, answers) {
  const decision = previewPersonalizedRitual(cycle, answers);
  if (decision.status === "incomplete") return null;
  const choices = cycle.questions.map(q => q.options.find(o => o.id === answers[q.id]));
  const cues = choices.map(o => o.practiceCue);
  if (cues.some(cue => !cue)) throw new Error("Une réponse n’a pas de consigne de pratique.");
  // All 15 answers shape the instructions below. This independent four-way
  // rotation changes the main exercise for *every* single-answer substitution.
  // Unlike a hash, each row is a permutation in every coordinate.
  const approach = cycle.questions.reduce((sum, q, i) => sum + q.options.indexOf(choices[i]), 0) % 4;
  const base = decision.candidates.length <= 1 ? decision.candidates[0] :
    decision.signals.slice().reverse().map(s => decision.candidates.find(r => r.family === s.family)).find(Boolean);
  const applied = base && decision.practices?.[base.id];
  const source = applied?.practice;
  const topic = source?.title ?? base?.title ?? cycle.title;
  const prefs = decision.preferences;
  const format = choices[8].practiceFormat;
  const minutes = prefs.timeChoice?.minutes;
  const guide = source ? source.actions[format] ?? source.actions.SILENCE : base?.guide;
  const neutral = "Choisis une scène ordinaire qui te fait penser à ce cycle. Retrouve un détail que tu aurais envie d’explorer.";
  const coreText = guide ?? neutral;
  const variants = source?.approaches ?? base?.approaches ?? (cycle.familyApproaches ?? editorial.practices)[base?.family ?? "CLARTÉ"];
  const [title, exercise] = approach === 0 ? [topic, coreText] : variants[approach - 1];
  // Keep the actual theme visible in every variation. A specific anchor matters
  // when the same family appears in several cycles.
  const anchor = source?.opening ?? (base ? coreText.match(/^[\s\S]*?[.!?](?:\s|$)/u)?.[0].trim() : null);
  return {
    title, topic, exercise, anchor: source || approach !== 0 ? anchor : null, approach,
    family: base?.family ?? null, minutes, format, depth: cues[11],
    instructions: [
      [cues[0], cues[2], cues[1]].join(" "),
      [cues[3], cues[4], cues[5]].join(" "),
      [cues[6], cues[8], cues[7]].join(" "),
      [cues[9], cues[10]].join(" "),
      [cues[12], cues[13], cues[14]].join(" "),
    ],
  };
}
