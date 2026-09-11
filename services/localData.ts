import AsyncStorage from "@react-native-async-storage/async-storage";

import { setDailyReminderEnabled } from "./dailyReminder";

export async function clearUserLocalData(): Promise<void> {
  await Promise.all([
    AsyncStorage.multiRemove(["favorites", "ritualHistory"]),
    setDailyReminderEnabled(false),
  ]);
}
