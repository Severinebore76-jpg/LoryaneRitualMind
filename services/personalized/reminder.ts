import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { progress, type Journey } from "./journey.mjs";
const id = "loryane.personalized.next";
let queue: Promise<unknown> = Promise.resolve();

export async function requestCycleReminder() {
  if (Platform.OS === "web") return false;
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("rituels-personnels", {
      name: "Rituels personnels",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const existing = await Notifications.getPermissionsAsync();
  return (
    existing.granted || (await Notifications.requestPermissionsAsync()).granted
  );
}

export function syncCycleReminder(state?: Journey) {
  const task = queue.then(async () => {
    if (Platform.OS === "web") return;
    await Notifications.cancelScheduledNotificationAsync(id);
    const now = new Date();
    const p = state && progress(state, now);
    if (
      !state?.reminders ||
      !state.active ||
      !p ||
      p.status !== "waiting" ||
      p.day >= 5
    )
      return;
    // 09:00 on the next Paris calendar day, including a DST transition.
    const date = new Date(state.active.startedOn + "T09:00:00Z");
    date.setUTCDate(date.getUTCDate() + p.day);
    const hour = Number(
      new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        hour: "2-digit",
        hourCycle: "h23",
      })
        .format(date)
        .slice(0, 2),
    );
    date.setUTCHours(9 - (hour - 9));
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title: "Ton cycle Loryane",
        body: "Tes trois questions du jour sont prêtes.",
        data: { personalizedCycle: true },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        channelId: "rituels-personnels",
      },
    });
  });
  queue = task.catch(() => undefined);
  return task;
}
