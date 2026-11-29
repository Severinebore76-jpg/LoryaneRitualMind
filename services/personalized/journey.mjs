import editorial from "../../content/personalized/index.cjs";
import { evaluatePersonalizedCycle, parisDayKey } from "./cycleRules.mjs";
import { composePersonalizedRitual } from "./personalizedRitualComposition.mjs";

export function emptyJourney() {
  return {
    version: 1,
    active: null,
    used: [],
    history: [],
    nextStartAfter: null,
    reminders: false,
  };
}

export function progress(state, now) {
  return state.active ? evaluatePersonalizedCycle(state.active, now) : null;
}

export function changeJourney(state, action, now = new Date()) {
  const active = state.active;
  const current = progress(state, now);
  const today = parisDayKey(now);
  switch (action.type) {
    case "reminders":
      return { ...state, reminders: action.enabled };
    case "forget":
      return {
        ...state,
        history: state.history.filter((item) => item.id !== action.id),
      };
    case "start": {
      if (active && current.status !== "interrupted") return state;
      if (state.nextStartAfter && today <= state.nextStartAfter)
        throw Error("Le prochain cycle pourra commencer demain.");
      const cycle = action.cycle;
      if (!cycle || state.used.includes(cycle.id))
        throw Error("Ce questionnaire a déjà été utilisé.");
      return {
        ...state,
        used: [...state.used, cycle.id],
        active: {
          cycle: { ...cycle, familyApproaches: editorial.practices },
          startedOn: today,
          status: "active",
          answers: [],
        },
      };
    }
    case "answer": {
      if (!active || active.cycle.id !== action.cycleId) return state;
      const recorded = active.answers.find(
        (a) => a.questionId === action.questionId,
      );
      if (recorded?.choiceId === action.choiceId) return state;
      if (!current.canAnswer || recorded)
        throw Error("Cette question n’est plus disponible.");
      const question = active.cycle.questions.find(
        (q) => q.day === current.day && q.id === action.questionId,
      );
      if (!question?.options.some((o) => o.id === action.choiceId))
        throw Error("Ce choix ne correspond pas à la question du jour.");
      const answers = [
        ...active.answers,
        {
          day: current.day,
          questionId: question.id,
          choiceId: action.choiceId,
        },
      ];
      if (answers.length < 15)
        return { ...state, active: { ...active, answers } };
      const profile = Object.fromEntries(
        answers.map((a) => [a.questionId, a.choiceId]),
      );
      const ritual = composePersonalizedRitual(active.cycle, profile);
      if (!ritual) throw Error("Le rituel demande quinze réponses.");
      return {
        ...state,
        active: null,
        nextStartAfter: today,
        history: [
          {
            id: active.cycle.id,
            theme: active.cycle.title,
            date: today,
            ritual,
          },
          ...state.history,
        ],
      };
    }
    default:
      throw Error("Action inconnue.");
  }
}
