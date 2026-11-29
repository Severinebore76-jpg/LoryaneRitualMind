import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

const REMINDER_ENABLED_KEY = "loryane.dailyReminder.enabled";
const LEGACY_REMINDER_MIGRATED_KEY = "loryane.dailyReminder.migratedFrom1.0.7";

export function configureNotificationPresentation(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function isDailyReminderEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(REMINDER_ENABLED_KEY)) === "true";
}

export async function migrateLegacyAutomaticReminder(): Promise<void> {
  if ((await AsyncStorage.getItem(LEGACY_REMINDER_MIGRATED_KEY)) === "true") return;

  // La 1.0.7 programmait un rappel sans choix préalable et sans conserver son identifiant.
  await Notifications.cancelAllScheduledNotificationsAsync();
  await AsyncStorage.multiSet([
    [REMINDER_ENABLED_KEY, "false"],
    [LEGACY_REMINDER_MIGRATED_KEY, "true"],
  ]);
}

async function cancelDailyReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter(item => item.content.data?.loryaneDailyReminder === true)
    .map(item => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

export async function setDailyReminderEnabled(enabled: boolean): Promise<boolean> {
  if (!enabled) {
    await cancelDailyReminders();
    await AsyncStorage.setItem(REMINDER_ENABLED_KEY, "false");
    return false;
  }

  const currentPermission = await Notifications.getPermissionsAsync();
  const permission =
    currentPermission.status === "granted"
      ? currentPermission
      : await Notifications.requestPermissionsAsync();

  if (permission.status !== "granted") {
    await AsyncStorage.setItem(REMINDER_ENABLED_KEY, "false");
    return false;
  }

  await cancelDailyReminders();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Ton message du jour est prêt ✨",
      body: "Prends un moment pour toi aujourd’hui.",
      data: { loryaneDailyReminder: true },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 9,
      minute: 0,
    },
  });
  await AsyncStorage.setItem(REMINDER_ENABLED_KEY, "true");
  return true;
}
