import { readPublishedContent, readDraft } from "./personalizedContent.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { previewPersonalizedRitual } from "../services/personalized/personalizedEditorialPreview.mjs";

const target = process.argv[2];
if (!target) throw new Error("Indiquez le chemin du fichier HTML à créer.");
const here = path => new URL(path, import.meta.url);
const [template, data, engine, composition, ui] = await Promise.all([
  readFile(here("./ritual-preview/template.html"), "utf8"),
  readPublishedContent(),
  readFile(here("../services/personalized/personalizedEditorialPreview.mjs"), "utf8"),
  readFile(here("../services/personalized/personalizedRitualComposition.mjs"), "utf8"),
  readFile(here("./ritual-preview/interface.js"), "utf8")
]);

const samplePath = process.argv[3];
let example = null;
if (/^C[0-9]{2,3}$/.test(samplePath ?? "")) {
  const cycle = data.cycles.find(c => c.id === samplePath) ?? await readDraft(samplePath, data.families);
  if (!data.cycles.includes(cycle)) data.cycles.push(cycle);
  example = { cycleId: cycle.id };
} else if (samplePath) {
  const { cycleId, answers } = JSON.parse(await readFile(samplePath, "utf8"));
  const cycle = data.cycles.find(item => item.id === cycleId);
  if (!cycle || !answers || previewPersonalizedRitual(cycle, answers).status === "incomplete") {
    throw new Error("L’essai doit contenir quinze choix valides du même cycle.");
  }
  example = { cycleId, answers };
}
function embed(value) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
const markup = template
  .replace("__CATALOGUE__", () => embed(data))
  .replace("__SAVED_EXAMPLE__", () => embed(example))
  .replace("__ENGINE__", () => engine.replace(/^export function /m, "function "))
  .replace("__COMPOSITION__", () => "const editorial = { practices: " + embed(data.practices) + " };\n" + composition.replace(/^import .*;$/gm, "").replace(/^export function /m, "function "))
  .replace("__INTERFACE__", () => ui);
await writeFile(target, markup, "utf8");
