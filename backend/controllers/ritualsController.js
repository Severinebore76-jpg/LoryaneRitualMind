import {
  getRitualByDay,
  getRitualMonthKey,
} from "../services/dataLoader.js";
import { getParisCalendarDate } from "../utils/parisDate.js";

export function getTodayRitual(_req, res) {
  const { day, month } = getParisCalendarDate();
  const monthKey = getRitualMonthKey(month);
  const ritual = monthKey ? getRitualByDay(monthKey, day) : null;

  if (!ritual) {
    return res.status(404).json({
      success: false,
      message: "Aucun rituel n’est disponible aujourd’hui.",
    });
  }

  return res.status(200).json({
    success: true,
    month: monthKey,
    day,
    ritual,
  });
}
