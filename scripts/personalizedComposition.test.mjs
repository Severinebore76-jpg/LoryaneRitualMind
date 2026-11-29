import test from "node:test";
import assert from "node:assert/strict";
import { readPublishedContent } from "./personalizedContent.mjs";
import { composePersonalizedRitual } from "../services/personalized/personalizedRitualComposition.mjs";

const { cycles } = await readPublishedContent();
const answersFor = (cycle, select) =>
  Object.fromEntries(
    cycle.questions.map((q, i) => [q.id, q.options[select(i)].id]),
  );
const body = (r) =>
  [r.anchor, r.exercise, r.depth, ...r.instructions].filter(Boolean).join("\n");

test("une seule réponse changée remplace toujours l’exercice principal, dans les 73 cycles", () => {
  for (const cycle of cycles) {
    for (const select of [() => 0, () => 1, () => 2, () => 3, (i) => i % 4]) {
      const answers = answersFor(cycle, select);
      const before = composePersonalizedRitual(cycle, answers);
      assert.deepEqual(
        before,
        composePersonalizedRitual(
          cycle,
          Object.fromEntries(Object.entries(answers).reverse()),
        ),
      );
      for (const q of cycle.questions) {
        for (const o of q.options.filter((o) => o.id !== answers[q.id])) {
          const after = composePersonalizedRitual(cycle, {
            ...answers,
            [q.id]: o.id,
          });
          assert.notEqual(after.exercise, before.exercise, o.id);
          assert.notEqual(body(after), body(before), o.id);
          assert.ok(
            after.instructions.every(
              (line) => line && !line.includes("undefined"),
            ),
            o.id,
          );
        }
      }
    }
  }
});

test("chaque trio journalier de réponses conserve 64 consignes distinctes, même si plusieurs réponses varient", () => {
  for (const cycle of cycles) {
    const baseline = answersFor(cycle, () => 0);
    for (let day = 0; day < 5; day++) {
      const instructions = new Set();
      for (let combination = 0; combination < 64; combination++) {
        const answers = { ...baseline };
        for (const [index, q] of cycle.questions
          .slice(day * 3, day * 3 + 3)
          .entries()) {
          answers[q.id] =
            q.options[Math.floor(combination / 4 ** index) % 4].id;
        }
        const ritual = composePersonalizedRitual(cycle, answers);
        instructions.add(
          day === 3
            ? ritual.instructions[day] + " " + ritual.depth
            : ritual.instructions[day],
        );
      }
      assert.equal(instructions.size, 64, cycle.id + " jour " + (day + 1));
    }
  }
});

test("durée et format ont un effet sur les consignes, et les réponses incomplètes ne livrent rien", () => {
  const cycle = cycles[0];
  const baseline = answersFor(cycle, () => 1);
  const duration = new Set(),
    format = new Set();
  for (const option of cycle.questions[11].options) {
    const ritual = composePersonalizedRitual(cycle, {
      ...baseline,
      "C01-Q12": option.id,
    });
    duration.add(ritual.depth);
  }
  for (const option of cycle.questions[8].options) {
    const ritual = composePersonalizedRitual(cycle, {
      ...baseline,
      "C01-Q09": option.id,
    });
    format.add(ritual.instructions[2]);
  }
  assert.equal(duration.size, 4);
  assert.equal(format.size, 4);
  assert.equal(
    composePersonalizedRitual(cycle, { ...baseline, "C01-Q01": "autre cycle" }),
    null,
  );
  assert.equal(composePersonalizedRitual(cycle, {}), null);
});
