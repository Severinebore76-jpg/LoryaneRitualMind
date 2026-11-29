export type Choice = { id: string; label: string };
type Question = { id: string; day: number; text: string; options: Choice[] };
export type Cycle = { id: string; title: string; questions: Question[] };
export type Ritual = {
  title: string;
  topic: string;
  exercise: string;
  anchor: string | null;
  depth: string;
  minutes: number;
  format: string;
  instructions: string[];
};
export type Journey = {
  version: 1;
  active: {
    cycle: Cycle;
    startedOn: string;
    status: "active";
    answers: { day: number; questionId: string; choiceId: string }[];
  } | null;
  nextStartAfter: string | null;
  used: string[];
  reminders: boolean;
  history: { id: string; theme: string; date: string; ritual: Ritual }[];
};
export type Action =
  | { type: "start"; cycle: Cycle }
  | { type: "answer"; cycleId: string; questionId: string; choiceId: string }
  | { type: "forget"; id: string }
  | { type: "reminders"; enabled: boolean };
export function emptyJourney(): Journey;
export function progress(
  state: Journey,
  now: Date,
): {
  status: string;
  day: number;
  canAnswer: boolean;
  remainingQuestions?: number;
} | null;
export function changeJourney(
  state: Journey,
  action: Action,
  now?: Date,
): Journey;
