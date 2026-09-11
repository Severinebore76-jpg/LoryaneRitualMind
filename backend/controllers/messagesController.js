import {
  getMessageByDay,
  getMessageMonthKey,
} from "../services/dataLoader.js";
import { getParisCalendarDate } from "../utils/parisDate.js";

export function getTodayMessage(_req, res) {
  const { day, month } = getParisCalendarDate();
  const monthKey = getMessageMonthKey(month);
  const message = monthKey ? getMessageByDay(monthKey, day) : null;

  if (!message) {
    return res.status(200).json({
      success: true,
      message: "Le calme est la clé de l’alignement.",
      stone: null,
      essential_oil: null,
      symbol: null,
      fallback: true,
    });
  }

  return res.status(200).json({
    success: true,
    day,
    month: monthKey,
    message: message.message,
    stone: message.stone ?? null,
    essential_oil: message.essential_oil ?? null,
    symbol: message.symbol ?? null,
  });
}
