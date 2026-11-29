import { constants } from "node:fs";
import assert from "node:assert/strict";
import {
  readFile,
  readdir,
  writeFile,
  mkdir,
  rename,
  copyFile,
  unlink,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { composePersonalizedRitual } from "../services/personalized/personalizedRitualComposition.mjs";

const dir = fileURLToPath(new URL("../content/personalized/", import.meta.url));
const read = async (file) =>
  JSON.parse(await readFile(join(dir, file), "utf8"));
const serialize = (obj) => JSON.stringify(obj, null, 2) + "\n";
const idPattern = /^C(?:0[1-9]|[1-9]\d|[1-9]\d\d)$/;
const order = (a, b) => Number(a.slice(1)) - Number(b.slice(1));

export async function readPublishedContent() {
  const ids = (await readdir(dir))
    .filter((n) => n.endsWith(".json") && idPattern.test(n.slice(0, -5)))
    .map((n) => n.slice(0, -5))
    .sort(order);
  const cycles = await Promise.all(
    ids.map(async (id) => {
      const cycle = await read(id + ".json");
      assert.equal(
        cycle.id,
        id,
        "Le nom du fichier doit correspondre à l’identifiant du cycle.",
      );
      return cycle;
    }),
  );
  return {
    families: await read("families.json"),
    practices: await read("pratiques.json"),
    cycles,
  };
}

export async function readDraft(id, families) {
  assert.ok(idPattern.test(id), "Identifiant du brouillon invalide.");
  const draft = await read("brouillons/" + id + ".json");
  validate(draft, families, id);
  return draft;
}

function checkApproaches(approaches, ref) {
  assert.ok(
    Array.isArray(approaches) &&
      approaches.length === 3 &&
      approaches.every(
        (pair) =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          pair.every((text) => typeof text === "string" && text.trim()),
      ) &&
      new Set(approaches.map((pair) => pair[1].trim())).size === 3,
    "Trois exercices distincts attendus pour " + ref,
  );
}

function validate(cycle, families, id) {
  const check = (condition, message) =>
    assert.ok(condition, id + " · " + message);
  const text = (s) => typeof s === "string" && s.trim().length > 0;
  check(cycle.id === id && text(cycle.title), "identifiant ou titre invalide");
  check(cycle.questions.length === 15, "15 questions attendues");
  const choices = new Set();
  const available = new Set(cycle.rituals.map((r) => r.family));
  for (const [i, q] of cycle.questions.entries()) {
    check(
      q.day === Math.floor(i / 3) + 1 &&
        q.id === id + "-Q" + String(i + 1).padStart(2, "0") &&
        text(q.text),
      "question hors ordre ou vide",
    );
    check(
      q.options.length === 4 &&
        new Set(q.options.map((o) => o.label)).size === 4,
      q.id + " · quatre réponses distinctes attendues",
    );
    check(
      new Set(q.options.map((o) => o.practiceCue.trim())).size === 4,
      q.id + " · quatre consignes distinctes attendues",
    );
    for (const [j, o] of q.options.entries()) {
      check(
        o.id === q.id + "-" + "ABCD"[j] && text(o.label) && text(o.practiceCue),
        q.id + " · vérifier choix et consigne",
      );
      check(!o.family || available.has(o.family), o.id + " · famille absente");
      check(
        !o.reviewedFamily || available.has(o.reviewedFamily),
        o.id + " · famille revue absente",
      );
      if (i === 8)
        check(
          [
            "MOUVEMENT",
            "ÉCRITURE",
            "SILENCE",
            "OBSERVATION",
            "AUDIO GUIDÉ",
            "SENSATIONS",
            "MOTS",
          ].includes(o.practiceFormat),
          o.id + " · forme de pratique absente",
        );
      if (i === 11)
        check(
          ["DURÉE 3 MIN", "DURÉE 5 MIN", "DURÉE 8 MIN", "DURÉE 12 MIN"][j] ===
            o.orientation,
          o.id + " · durée attendue",
        );
      choices.add(o.id);
    }
  }
  check(
    available.size > 0 && available.size === cycle.rituals.length,
    "guides absents ou familles en double",
  );
  for (const r of cycle.rituals) {
    check(
      families[r.family] &&
        r.id === id + "-" + r.family &&
        text(r.title) &&
        text(r.guide),
      "guide incomplet",
    );
    if (r.approaches) checkApproaches(r.approaches, r.id);
    for (const [key, s] of Object.entries(r.situations ?? {})) {
      if (s.approaches) checkApproaches(s.approaches, key);
      check(
        choices.has(key) &&
          text(s.title) &&
          text(s.opening) &&
          text(s.closing) &&
          text(s.longer) &&
          text(s.actions?.SILENCE),
        "situation invalide " + key,
      );
    }
  }
  const answers = Object.fromEntries(
    cycle.questions.map((q) => [q.id, q.options[0].id]),
  );
  const base = composePersonalizedRitual(cycle, answers);
  for (const q of cycle.questions)
    for (const o of q.options.slice(1)) {
      const other = composePersonalizedRitual(cycle, {
        ...answers,
        [q.id]: o.id,
      });
      check(
        other.exercise !== base.exercise,
        o.id + " · exercice principal identique",
      );
    }
}

function registry(cycles) {
  const lines = cycles.map(
    (c) => "  " + c.id + ': () => require("./' + c.id + '.json"),',
  );
  return [
    "// Généré par npm run rituels -- preparer.",
    "const cycles = {",
    ...lines,
    "};",
    'exports.practices = require("./pratiques.json");',
    "exports.ids = Object.keys(cycles);",
    "exports.load = id => cycles[id]();",
    "",
  ].join("\n");
}

async function main([verb = "verifier", id, source]) {
  const data = await readPublishedContent();
  const ids = data.cycles.map((c) => c.id);
  const drafts = "brouillons";
  if (["nouveau", "integrer"].includes(verb)) {
    if (!idPattern.test(id) || ids.includes(id))
      throw Error("Choisis un identifiant de cycle inédit, par exemple C74.");
    await mkdir(join(dir, drafts), { recursive: true });
  }
  if (verb === "nouveau") {
    assert.ok(
      ids.includes(source),
      "Indique un modèle existant, par exemple nouveau C74 C01.",
    );
    const original = data.cycles.find((c) => c.id === source);
    const draft = JSON.parse(
      JSON.stringify(original).replaceAll(source + "-", id + "-"),
    );
    draft.id = id;
    draft.title = "";
    delete draft.exampleAnswers;
    await writeFile(join(dir, drafts, id + ".json"), serialize(draft), {
      flag: "wx",
    });
    console.log(
      "Brouillon à éditer dans content/personalized/brouillons/" + id + ".json",
    );
    return;
  }
  if (verb === "integrer") {
    const draft = await readDraft(id, data.families);
    assert.ok(
      !data.cycles.some((c) => c.title === draft.title),
      "Ce titre de cycle existe déjà.",
    );
    const known = new Set(
      data.cycles.flatMap((c) => c.rituals.map((r) => r.guide.trim())),
    );
    assert.ok(
      draft.rituals.every((r) => !known.has(r.guide.trim())),
      "Remplace les guides copiés du modèle avant l’intégration.",
    );
    data.cycles.push(draft);
    data.cycles.sort((a, b) => order(a.id, b.id));
  } else if (!["preparer", "verifier"].includes(verb))
    throw Error(
      "Commandes : verifier, preparer, nouveau C74 C01, integrer C74.",
    );
  for (const family of Object.keys(data.families))
    checkApproaches(data.practices[family], family);
  for (const c of data.cycles) validate(c, data.families, c.id);
  const output = registry(data.cycles);
  const index = join(dir, "index.cjs");
  if (verb === "integrer")
    await copyFile(join(dir, drafts, id + ".json"), join(dir, id + ".json"), constants.COPYFILE_EXCL);
  if (verb === "verifier")
    assert.equal(
      await readFile(index, "utf8"),
      output,
      "Régénère l’index avec npm run rituels -- preparer.",
    );
  else {
    const temporary = index + "." + process.pid + ".tmp";
    await writeFile(temporary, output);
    await rename(temporary, index);
    if (verb === "integrer") await unlink(join(dir, drafts, id + ".json"));
  }
  console.log(
    data.cycles.length + " cycles vérifiés · 15 questions par cycle.",
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
