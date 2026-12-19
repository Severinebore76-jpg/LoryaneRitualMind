import month1 from "../assets/rituals/01_Janvier_Renaissance.json";
import month2 from "../assets/rituals/02_Fevrier_DouceurAmour.json";
import month3 from "../assets/rituals/03_Mars_Confiance.json";
import month4 from "../assets/rituals/04_Avril_LacherPrise.json";
import month5 from "../assets/rituals/05_Mai_Vitalite.json";
import month6 from "../assets/rituals/06_Juin_Lumiere.json";
import month7 from "../assets/rituals/07_Juillet_Serenite.json";
import month8 from "../assets/rituals/08_Aout_Alignement.json";
import month9 from "../assets/rituals/09_Septembre_Transformation.json";
import month10 from "../assets/rituals/10_Octobre_Introspection.json";
import month11 from "../assets/rituals/11_Novembre_Guerison.json";
import month12 from "../assets/rituals/12_Decembre_Gratitude.json";

import january2027 from "../assets/rituals2027/01_Janvier_Renaissance.json";
import januaryDiscovery2027 from "../assets/rituals2027/Rituel_Decouverte_Janvier_2027.json";

import { ApiError, type Ritual, type TodayRitualResponse } from "./api";

const months = [
  { key: "01_Janvier_Renaissance", rituals: month1 },
  { key: "02_Fevrier_DouceurAmour", rituals: month2 },
  { key: "03_Mars_Confiance", rituals: month3 },
  { key: "04_Avril_LacherPrise", rituals: month4 },
  { key: "05_Mai_Vitalite", rituals: month5 },
  { key: "06_Juin_Lumiere", rituals: month6 },
  { key: "07_Juillet_Serenite", rituals: month7 },
  { key: "08_Aout_Alignement", rituals: month8 },
  { key: "09_Septembre_Transformation", rituals: month9 },
  { key: "10_Octobre_Introspection", rituals: month10 },
  { key: "11_Novembre_Guerison", rituals: month11 },
  { key: "12_Decembre_Gratitude", rituals: month12 },
];

const months2027: Partial<Record<number, Ritual[]>> = {
  1: january2027,
};

export function getRitualForDate(date = new Date()): TodayRitualResponse {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  const entry = months[month - 1];

  const newRitual =
    year === 2027
      ? months2027[month]?.find((item) => item.day === day)
      : undefined;

  const ritual =
    newRitual ?? entry?.rituals.find((item) => item.day === day);

  if (!entry || !ritual) {
    throw new ApiError(
      "Aucun rituel n’est disponible aujourd’hui.",
      404
    );
  }

  return {
    success: true,
    month: entry.key,
    day,
    ritual,
  };
}
const discoveryRituals: Partial<Record<string, Ritual>> = {
  "2027-01": {
    ...januaryDiscovery2027,
    day: 0,
  },
};

export function getDiscoveryRitualForDate(
  date = new Date()
): Ritual | null {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  return discoveryRituals[`${year}-${month}`] ?? null;
}