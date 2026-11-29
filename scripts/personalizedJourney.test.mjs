import assert from "node:assert/strict";
import test from "node:test";
import catalogue from "../content/personalized/index.cjs";
import {
  changeJourney,
  emptyJourney,
  progress,
} from "../services/personalized/journey.mjs";
import { composePersonalizedRitual } from "../services/personalized/personalizedRitualComposition.mjs";

const time = (d) =>
  new Date("2026-03-" + String(d).padStart(2, "0") + "T11:00:00Z");
const c = catalogue.load("C01");
const fresh = () =>
  changeJourney(emptyJourney(), { type: "start", cycle: c }, time(27));
const answer = (q) => ({
  type: "answer",
  cycleId: c.id,
  questionId: q.id,
  choiceId: q.options[1].id,
});

test("cinq jours en heure de Paris, sauvegarde, nouvelle ouverture et résultat identique à l’atelier", () => {
  let state = fresh();
  for (let i = 0; i < 15; i++) {
    const day = Math.floor(i / 3);
    const now = new Date(time(27).getTime() + day * 86400000);
    const q = c.questions[i];
    if (i > 0 && i % 3 === 0)
      assert.equal(
        progress(state, new Date(now.getTime() - 86400000)).status,
        "waiting",
      );
    assert.equal(progress(state, now).day, day + 1);
    state = changeJourney(state, answer(q), now);
    state = JSON.parse(JSON.stringify(state));
    assert.equal(changeJourney(state, answer(q), now), state);
    if (i < 14) assert.equal(state.history.length, 0);
  }
  assert.equal(state.active, null);
  assert.equal(state.history.length, 1);
  const full = Object.fromEntries(
    c.questions.map((q) => [q.id, q.options[1].id]),
  );
  assert.deepEqual(state.history[0].ritual, composePersonalizedRitual(c, full));
  assert.throws(
    () =>
      changeJourney(
        state,
        { type: "start", cycle: catalogue.load("C02") },
        time(31),
      ),
    /demain/,
  );
  const after = new Date("2026-03-31T22:10:00Z");
  assert.throws(
    () => changeJourney(state, { type: "start", cycle: c }, after),
    /déjà/,
  );
  const next = changeJourney(
    state,
    { type: "start", cycle: catalogue.load("C02") },
    after,
  );
  assert.equal(next.active.cycle.id, "C02");
  assert.equal(next.history[0].id, "C01");
  const cleared = changeJourney(next, { type: "forget", id: "C01" }, after);
  assert.equal(cleared.history.length, 0);
  assert.equal(cleared.active.cycle.id, "C02");
});
test("choix hors jour, double pression, cycle interrompu et ancien formulaire", () => {
  const start = fresh();
  assert.throws(() => changeJourney(start, answer(c.questions[3]), time(27)));
  const state = changeJourney(start, answer(c.questions[0]), time(27));
  assert.equal(changeJourney(state, answer(c.questions[0]), time(27)), state);
  assert.equal(progress(state, time(28)).status, "interrupted");
  assert.throws(() => changeJourney(state, answer(c.questions[1]), time(28)));
  const next = changeJourney(
    state,
    { type: "start", cycle: catalogue.load("C02") },
    time(28),
  );
  assert.equal(changeJourney(next, answer(c.questions[1]), time(28)), next);
  assert.equal(next.history.length, 0);
});
