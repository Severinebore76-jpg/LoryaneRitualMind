import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const appConfig = readJson("app.json");
const packageConfig = readJson("package.json");
const backendPackageConfig = readJson("backend/package.json");
if (
  appConfig.expo?.version !== packageConfig.version ||
  backendPackageConfig.version !== packageConfig.version
) {
  throw new Error("Les versions app.json, package.json et backend/package.json ne correspondent pas.");
}

const monthlyAssets = [
  { directory: "assets/rituals", extension: ".json" },
  { directory: "assets/meditations/audio", extension: ".mp3" },
  { directory: "assets/meditations/images", extension: ".jpg" },
  { directory: "assets/meditations/texts", extension: ".json" },
  { directory: "assets/plantes", extension: ".png" },
  { directory: "backend/data/messages_json", extension: ".json" },
  { directory: "backend/data/rituals_json", extension: ".json" },
];

for (const { directory, extension } of monthlyAssets) {
  const files = filesWithExtension(directory, extension);
  const monthPrefixes = files.map(
    (fileName) => fileName.match(/(?:^|-)(0[1-9]|1[0-2])(?:_|-)/)?.[1]
  );

  if (files.length !== 12 && directory !== "assets/plantes") {
    throw new Error(`${directory} doit contenir exactement 12 fichiers mensuels.`);
  }
  if (directory !== "assets/plantes") {
    for (let month = 1; month <= 12; month += 1) {
      const prefix = String(month).padStart(2, "0");
      if (monthPrefixes.filter((value) => value === prefix).length !== 1) {
        throw new Error(`${directory} doit contenir un seul fichier pour le mois ${prefix}.`);
      }
    }
  }

  assertNoExactDuplicates(directory, files);
}

for (const fileName of filesWithExtension("assets/meditations/texts", ".json")) {
  const content = readJson(path.join("assets/meditations/texts", fileName));
  if (typeof content.text !== "string" || content.text.trim().length < 100) {
    throw new Error(`Texte de méditation invalide : ${fileName}.`);
  }
}

for (const directory of [
  "backend/data/messages_json",
  "backend/data/rituals_json",
]) {
  const requiresRitual = directory.endsWith("rituals_json");
  for (const fileName of filesWithExtension(directory, ".json")) {
    const entries = readJson(path.join(directory, fileName));
    const days = new Set();

    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error(`Contenu quotidien invalide : ${fileName}.`);
    }
    for (const entry of entries) {
      const validDay = Number.isInteger(entry?.day) && entry.day >= 1 && entry.day <= 31;
      const validMessage = typeof entry?.message === "string" && entry.message.trim();
      const validRitual =
        !requiresRitual || (typeof entry?.ritual === "string" && entry.ritual.trim());
      if (!validDay || !validMessage || !validRitual || days.has(entry.day)) {
        throw new Error(`Entrée quotidienne invalide : ${fileName}, jour ${entry?.day}.`);
      }
      days.add(entry.day);
    }
  }
}

for (const fileName of filesWithExtension("backend/data/rituals_json", ".json")) {
  const source = fs.readFileSync(path.join(projectDirectory, "backend/data/rituals_json", fileName));
  const bundled = fs.readFileSync(path.join(projectDirectory, "assets/rituals", fileName));
  if (!source.equals(bundled)) {
    throw new Error(`Le rituel embarqué ${fileName} doit être synchronisé avec le contenu serveur.`);
  }
}

console.log(`Contenus et médias valides pour la version ${packageConfig.version}.`);

function filesWithExtension(relativeDirectory, extension) {
  return fs
    .readdirSync(path.join(projectDirectory, relativeDirectory))
    .filter((fileName) => fileName.endsWith(extension))
    .sort();
}

function assertNoExactDuplicates(relativeDirectory, fileNames) {
  const hashes = new Map();

  for (const fileName of fileNames) {
    const filePath = path.join(projectDirectory, relativeDirectory, fileName);
    const digest = createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
    const duplicate = hashes.get(digest);
    if (duplicate) {
      throw new Error(`Fichiers identiques détectés : ${duplicate} et ${fileName}.`);
    }
    hashes.set(digest, fileName);
  }
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectDirectory, relativePath), "utf8"));
}
