import AsyncStorage from "@react-native-async-storage/async-storage";

import { currentOwner, eraseJourney } from "./personalized/storage";
import { syncCycleReminder } from "./personalized/reminder";
import { setDailyReminderEnabled } from "./dailyReminder";

export async function clearUserLocalData(accountId?: string): Promise<void> {
  const owner = accountId ? "account." + accountId : await currentOwner();
  await Promise.all([
    eraseJourney(owner),
    syncCycleReminder(),
    AsyncStorage.multiRemove(["favorites", "ritualHistory"]),
    setDailyReminderEnabled(false),
  ]);
}
