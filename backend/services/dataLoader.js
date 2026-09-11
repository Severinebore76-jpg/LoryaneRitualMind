import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const RITUALS_DIRECTORY = path.resolve(currentDirectory, "../data/rituals_json");
const MESSAGES_DIRECTORY = path.resolve(currentDirectory, "../data/messages_json");
const MONTH_KEY_PATTERN = /^\d{2}_[A-Za-z0-9_-]+$/;

const ritualMonths = loadDirectory(RITUALS_DIRECTORY, "rituels");
const messageMonths = loadDirectory(MESSAGES_DIRECTORY, "messages");

function loadDirectory(directory, label) {
  const entries = new Map();

  for (const fileName of fs.readdirSync(directory)) {
    if (!fileName.endsWith(".json")) continue;

    const monthKey = fileName.slice(0, -5);
    if (!MONTH_KEY_PATTERN.test(monthKey)) {
      throw new Error(`Nom de fichier ${label} invalide : ${fileName}`);
    }

    const filePath = path.resolve(directory, fileName);
    if (path.dirname(filePath) !== directory) {
      throw new Error(`Chemin ${label} invalide : ${fileName}`);
    }

    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!Array.isArray(data)) {
      throw new Error(`Le fichier ${fileName} doit contenir une liste.`);
    }
    validateEntries(data, fileName, label === "rituels");

    entries.set(monthKey, data);
  }

  return entries;
}

function validateEntries(entries, fileName, requiresRitual) {
  const days = new Set();

  for (const entry of entries) {
    const validDay = Number.isInteger(entry?.day) && entry.day >= 1 && entry.day <= 31;
    const validMessage = typeof entry?.message === "string" && entry.message.trim();
    const validRitual =
      !requiresRitual || (typeof entry?.ritual === "string" && entry.ritual.trim());

    if (!validDay || !validMessage || !validRitual || days.has(entry.day)) {
      throw new Error(`Contenu éditorial invalide dans ${fileName}.`);
    }
    days.add(entry.day);
  }
}

function findMonthKey(collection, monthNumber) {
  const prefix = `${String(monthNumber).padStart(2, "0")}_`;
  return [...collection.keys()].find((key) => key.startsWith(prefix)) ?? null;
}

function getEntryByDay(collection, monthKey, day) {
  if (!MONTH_KEY_PATTERN.test(monthKey) || !Number.isInteger(day) || day < 1 || day > 31) {
    return null;
  }

  const monthData = collection.get(monthKey);
  if (!monthData) return null;

  return monthData.find((entry) => Number(entry.day) === day) ?? null;
}

export function getRitualByDay(monthKey, day) {
  return getEntryByDay(ritualMonths, monthKey, day);
}

export function getMessageByDay(monthKey, day) {
  return getEntryByDay(messageMonths, monthKey, day);
}

export function getRitualMonthKey(monthNumber) {
  return findMonthKey(ritualMonths, monthNumber);
}

export function getMessageMonthKey(monthNumber) {
  return findMonthKey(messageMonths, monthNumber);
}
