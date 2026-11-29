const DAY_MS = 86_400_000;

const parisFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function parisDayKey(date = new Date()) {
  const parts = Object.fromEntries(
    parisFormatter.formatToParts(date).map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function toUtcDay(dayKey) {
  if (typeof dayKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) {
    throw new Error("Date de cycle invalide.");
  }

  const [year, month, day] = dayKey.split("-").map(Number);
  const timestamp = Date.UTC(year, month - 1, day);

  if (new Date(timestamp).toISOString().slice(0, 10) !== dayKey) {
    throw new Error("Date de cycle invalide.");
  }

  return timestamp;
}

export function evaluatePersonalizedCycle(cycle, now = new Date()) {
  if (!cycle || !Array.isArray(cycle.answers)) {
    throw new Error("Cycle invalide.");
  }

  if (cycle.status === "interrupted" || cycle.status === "completed") {
    return {
      status: cycle.status,
      canAnswer: false,
      canGenerate: false,
    };
  }

  if (cycle.status !== "active") {
    throw new Error("Statut de cycle invalide.");
  }

  const day = Math.floor(
    (toUtcDay(parisDayKey(now)) - toUtcDay(cycle.startedOn)) / DAY_MS
  ) + 1;

  const answered = Array.from({ length: 5 }, () => new Set());

  for (const answer of cycle.answers) {
    if (
      !Number.isInteger(answer.day) ||
      answer.day < 1 ||
      answer.day > 5 ||
      typeof answer.questionId !== "string" ||
      !answer.questionId
    ) {
      throw new Error("Réponse de cycle invalide.");
    }

    answered[answer.day - 1].add(answer.questionId);
  }

  if (answered.some((questions) => questions.size > 3)) {
    throw new Error("Plus de trois questions pour une journée.");
  }

  const allAnswered = answered.every((questions) => questions.size === 3);

  if (day >= 5 && allAnswered) {
    return {
      status: "ready",
      day: 5,
      canAnswer: false,
      canGenerate: true,
    };
  }

  if (
    day > 5 ||
    (day >= 1 && answered.slice(0, day - 1).some((questions) => questions.size !== 3))
  ) {
    return {
      status: "interrupted",
      day,
      canAnswer: false,
      canGenerate: false,
    };
  }

  if (day < 1) {
    return {
      status: "not_started",
      day,
      canAnswer: false,
      canGenerate: false,
    };
  }

  const remaining = 3 - answered[day - 1].size;

  return {
    status: remaining === 0 ? "waiting" : "active",
    day,
    remainingQuestions: remaining,
    canAnswer: remaining > 0,
    canGenerate: false,
  };
}
