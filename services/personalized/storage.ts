import AsyncStorage from "@react-native-async-storage/async-storage";
import { readAuthSession } from "../authSession";
import {
  changeJourney,
  emptyJourney,
  type Action,
  type Journey,
} from "./journey.mjs";

const prefix = "loryane.personalized.v1.";
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(job: () => Promise<T>) {
  const pending = queue.then(job);
  queue = pending.catch(() => undefined);
  return pending;
}

export async function currentOwner() {
  const session = await readAuthSession();
  return session ? "account." + session.user._id : "device";
}

async function read(owner: string): Promise<Journey> {
  const text = await AsyncStorage.getItem(prefix + owner);
  if (text === null) return emptyJourney();
  const state = JSON.parse(text) as Journey;
  if (
    state.version !== 1 ||
    !Array.isArray(state.history) ||
    !Array.isArray(state.used)
  )
    throw Error("Ces données locales ne peuvent pas être lues.");
  return state;
}

export const readJourney = (owner: string) => serialize(() => read(owner));

export function saveAction(owner: string, action: Action) {
  return serialize(async () => {
    if (owner !== (await currentOwner()))
      throw Error("Le profil actif a changé.");
    const before = await read(owner);
    const state = changeJourney(before, action);
    if (state !== before)
      await AsyncStorage.setItem(prefix + owner, JSON.stringify(state));
    return state;
  });
}

export function eraseJourney(owner: string) {
  return serialize(() => AsyncStorage.removeItem(prefix + owner));
}
