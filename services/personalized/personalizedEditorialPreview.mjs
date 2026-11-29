const writtenFormats = new Set(["ÉCRITURE", "MOUVEMENT", "OBSERVATION", "SILENCE", "AUDIO GUIDÉ"]);
// These explicit preferences have no format code in the original workbook.
const explicitFormats = new Map([
  ["C04-Q03-A", "SILENCE"], ["C04-Q09-B", "ÉCRITURE"], ["C04-Q09-C", "MOUVEMENT"],
  ["C05-Q03-A", "SILENCE"], ["C05-Q09-C", "MOUVEMENT"]
]);

function readPreferences(choices) {
  const votes = new Map();
  let timeChoice = null;
  for (const { option } of choices) {
    if (option.type !== "PRÉFÉRENCE") continue;
    const minutes = /^DURÉE (3|5|8|12) MIN$/.exec(option.orientation);
    if (minutes) timeChoice = { id: option.id, minutes: Number(minutes[1]) };
    const format = explicitFormats.get(option.id) ?? option.orientation;
    if (!writtenFormats.has(format)) continue;
    votes.set(format, { format, count: (votes.get(format)?.count ?? 0) + 1, id: option.id });
  }
  // Question order is chronological, including when options have been revisited.
  let preferred = null;
  for (const { option } of choices) {
    const vote = votes.get(explicitFormats.get(option.id) ?? option.orientation);
    if (vote?.id === option.id && (!preferred || vote.count >= preferred.count)) preferred = vote;
  }
  return { format: preferred?.format ?? null, formatId: preferred?.id ?? null, timeChoice };
}

// Family selection is shared by the offline app and the editorial preview.
export function previewPersonalizedRitual(cycle, answers) {
  const choices = [];
  for (const question of cycle.questions) {
    const option = question.options.find(item => item.id === answers[question.id]);
    if (option) choices.push({ question, option });
  }
  if (choices.length !== 15 || Object.keys(answers).length !== 15) {
    return { status: "incomplete", candidates: [], signals: [] };
  }

  const signals = choices.filter(({ option }) =>
    (option.type === "BESOIN" || option.type === "INTENTION") &&
    option.family && option.source === "SOURCE_PREVALIDATION"
  ).map(({ question, option }) => ({ question, option, family: option.reviewedFamily ?? option.family }));
  const counts = new Map();
  for (const { family } of signals) {
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  if (!counts.size) return { status: "no_signal", candidates: [], signals, preferences: readPreferences(choices) };

  const highest = Math.max(...counts.values());
  const candidates = cycle.rituals.filter(ritual => counts.get(ritual.family) === highest);
  const practices = {};
  for (const ritual of candidates) {
    if (!ritual.situations) continue;
    const context = choices.find(({ option }) => Object.prototype.hasOwnProperty.call(ritual.situations, option.id));
    if (context) {
      practices[ritual.id] = { choiceId: context.option.id, practice: ritual.situations[context.option.id] };
    }
  }
  return { status: candidates.length === 1 ? "single" : "tie", candidates, signals,
    practices, preferences: readPreferences(choices) };
}
