import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import PrimaryButton from "../components/ui/buttons/PrimaryButton";
import publishedCatalogue from "../content/personalized/index.cjs";
import { usePremiumAccess } from "../contexts/PremiumAccessContext";
import {
  emptyJourney,
  progress,
  type Action,
  type Cycle,
  type Journey,
  type Ritual,
} from "../services/personalized/journey.mjs";
import { parisDayKey } from "../services/personalized/cycleRules.mjs";
import {
  currentOwner,
  eraseJourney,
  readJourney,
  saveAction,
} from "../services/personalized/storage";
import {
  requestCycleReminder,
  syncCycleReminder,
} from "../services/personalized/reminder";

const catalogue: { ids: string[]; load(id: string): Cycle } =
  publishedCatalogue;
const formats: Record<string, string> = {
  ÉCRITURE: "À l’écrit",
  MOUVEMENT: "Par le mouvement",
  SILENCE: "En silence",
  OBSERVATION: "Par le regard",
  SENSATIONS: "À partir des sensations",
  MOTS: "Avec tes mots",
  "AUDIO GUIDÉ": "Narration à lire",
};

function RitualView({ ritual }: { ritual: Ritual }) {
  const minutes: Record<number, number[]> = {
    3: [1, 1, 1],
    5: [1, 3, 1],
    8: [2, 4, 2],
    12: [3, 5, 4],
  };
  const sections = [
    [ritual.anchor, ...ritual.instructions.slice(0, 2)],
    [ritual.exercise, ritual.instructions[2], ritual.depth],
    ritual.instructions.slice(3),
  ];
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {ritual.title}
      </Text>
      <Text style={styles.meta}>
        {[
          ritual.topic !== ritual.title && ritual.topic,
          formats[ritual.format],
          ritual.minutes + " min",
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {sections.map((lines, index) => (
        <View key={index} style={styles.section}>
          <Text style={styles.subtitle}>
            {["Pour commencer", "Ton geste", "Pour terminer"][index]} ·{" "}
            {minutes[ritual.minutes]?.[index]} min
          </Text>
          {lines.filter(Boolean).map((line, k) => (
            <Text key={k} style={styles.text}>
              {line}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Link({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={styles.link}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

function confirmRemoval(title: string, action: () => void) {
  Alert.alert(
    title,
    "Cette suppression concerne les données enregistrées sur cet appareil.",
    [
      { text: "Annuler", style: "cancel" },
      { text: "Effacer", style: "destructive", onPress: action },
    ],
  );
}

function JourneyScreen({ owner }: { owner: string }) {
  const [state, setState] = useState<Journey | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const alive = useRef(true);
  const lock = useRef(false);
  const readSequence = useRef(0);
  const refresh = useCallback(async () => {
    const sequence = ++readSequence.current;
    try {
      const next = await readJourney(owner);
      if (alive.current && sequence === readSequence.current) {
        setState(next);
        setNow(new Date());
        setError("");
      }
    } catch {
      if (alive.current && sequence === readSequence.current)
        setError("Impossible de lire ton cycle sur cet appareil.");
    }
  }, [owner]);
  useFocusEffect(
    useCallback(() => {
      alive.current = true;
      setBusy(lock.current);
      void refresh();
      const timer = setInterval(() => setNow(new Date()), 30000);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void refresh();
      });
      return () => {
        alive.current = false;
        readSequence.current++;
        clearInterval(timer);
        sub.remove();
      };
    }, [refresh]),
  );

  async function apply(action: Action | "erase") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    readSequence.current++;
    try {
      if (
        action !== "erase" &&
        action.type === "reminders" &&
        action.enabled &&
        !(await requestCycleReminder())
      )
        throw Error(
          "Autorise les notifications dans les réglages du téléphone pour recevoir ce rappel.",
        );
      let next: Journey;
      if (action === "erase") {
        await eraseJourney(owner);
        next = emptyJourney();
      } else next = await saveAction(owner, action);
      if (alive.current) {
        setState(next);
        setNow(new Date());
        if (action !== "erase" && action.type === "answer" && !next.active)
          setOpen(next.history[0]?.id ?? null);
        if (action === "erase" || action.type === "start") setOpen(null);
      }
      if (owner === (await currentOwner()))
        await syncCycleReminder(next).catch(() => {
          if (alive.current)
            setError(
              "Tes données sont enregistrées. Le rappel n’a pas pu être mis à jour.",
            );
        });
    } catch (e) {
      if (alive.current)
        setError(
          e instanceof Error
            ? e.message
            : "Le changement n’a pas pu être enregistré.",
        );
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const status = state && progress(state, now);
  const active = state?.active;
  const nextId = state && catalogue.ids.find((id) => !state.used.includes(id));
  const cooling =
    !!nextId && !!state?.nextStartAfter && parisDayKey(now) <= state.nextStartAfter;
  const question = active?.cycle.questions.find(
    (q) =>
      q.day === status?.day &&
      !active.answers.some((a) => a.questionId === q.id),
  );
  const selectedId = open ?? (!active ? state?.history[0]?.id : null);
  const saved = state?.history.find((r) => r.id === selectedId);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {error ? (
        <View accessibilityLiveRegion="polite">
          <Text style={styles.text}>{error}</Text>
          <Link label="Réessayer" onPress={() => void refresh()} />
        </View>
      ) : null}
      {!state && !error && <ActivityIndicator />}
      {state && (
        <>
          {active && status?.status === "active" && question && (
            <View style={styles.card}>
              <Text style={styles.meta}>
                {active.cycle.title} · Jour {status.day} sur 5 · Question{" "}
                {4 - (status.remainingQuestions ?? 3)} sur 3
              </Text>
              <Text accessibilityRole="header" style={styles.heading}>
                {question.text}
              </Text>
              {question.options.map((o) => (
                <Pressable
                  accessibilityRole="button"
                  key={o.id}
                  disabled={busy}
                  style={styles.choice}
                  onPress={() =>
                    void apply({
                      type: "answer",
                      cycleId: active.cycle.id,
                      questionId: question.id,
                      choiceId: o.id,
                    })
                  }
                >
                  <Text style={styles.text}>{o.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {active && status?.status === "waiting" && (
            <View style={styles.card}>
              <Text style={styles.heading}>À demain</Text>
              <Text style={styles.text}>
                Tes trois réponses du jour {status.day} sont enregistrées. Les
                prochaines questions s’ouvriront demain, à l’heure de Paris.
              </Text>
            </View>
          )}
          {active && status?.status === "not_started" && (
            <Text style={styles.text}>
              Ton cycle commence le {active.startedOn}.
            </Text>
          )}
          {(!active || status?.status === "interrupted") && (
            <View style={styles.card}>
              <Text style={styles.heading}>
                {status?.status === "interrupted"
                  ? "Repartir sur un nouveau cycle"
                  : cooling
                    ? "Ton cycle est terminé"
                    : nextId
                      ? "Mon cycle personnel"
                      : "Tous les cycles ont été parcourus"}
              </Text>
              <Text style={styles.text}>
                {cooling
                  ? "Tu pourras commencer un autre cycle demain."
                  : !nextId
                    ? "Tu retrouveras ici les prochains cycles lorsqu’ils seront disponibles."
                    : status?.status === "interrupted"
                      ? "Une journée est passée. Tu peux commencer un autre thème quand tu le souhaites."
                      : "Trois questions par jour pendant cinq jours. Tes réponses restent sur cet appareil. Au cinquième jour, ton rituel se compose et tu peux le relire ici."}
              </Text>
              {!cooling && nextId && (
                <PrimaryButton
                  label={"Commencer · " + catalogue.load(nextId).title}
                  disabled={busy}
                  onPress={() =>
                    void apply({ type: "start", cycle: catalogue.load(nextId) })
                  }
                />
              )}
            </View>
          )}
          {saved && <RitualView ritual={saved.ritual} />}
          {state.history.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>Mes rituels conservés</Text>
              {state.history.map((r) => (
                <View key={r.id}>
                  <Link
                    label={
                      r.ritual.title +
                      " · " +
                      r.date.split("-").reverse().join("/")
                    }
                    onPress={() => setOpen(r.id)}
                  />
                  {r.id === selectedId && (
                    <Link
                      label="Effacer ce rituel"
                      disabled={busy}
                      onPress={() =>
                        confirmRemoval(
                          "Effacer ce rituel ?",
                          () => void apply({ type: "forget", id: r.id }),
                        )
                      }
                    />
                  )}
                </View>
              ))}
            </View>
          )}
          {Platform.OS !== "web" && (
            <Link
              label={
                state.reminders
                  ? "Désactiver le rappel du cycle"
                  : "Recevoir un rappel à 9 h (Paris)"
              }
              disabled={busy}
              onPress={() =>
                void apply({ type: "reminders", enabled: !state.reminders })
              }
            />
          )}
          {(active || state.used.length > 0 || state.reminders) && (
            <Link
              label="Effacer mes données de rituels personnalisés"
              disabled={busy}
              onPress={() =>
                confirmRemoval(
                  "Effacer mes cycles et mes rituels ?",
                  () => void apply("erase"),
                )
              }
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

export default function PersonalizedScreen() {
  const { isPremium, accessOwner } = usePremiumAccess();
  if (!isPremium || !accessOwner) return <ActivityIndicator />;
  return <JourneyScreen key={accessOwner} owner={accessOwner} />;
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14, backgroundColor: "#fbf7f3", flexGrow: 1 },
  card: {
    backgroundColor: "#fffdfb",
    borderColor: "#e1d1cb",
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  heading: { color: "#573948", fontSize: 23, fontWeight: "600" },
  subtitle: { fontSize: 17, color: "#673f4d", fontWeight: "600" },
  text: { fontSize: 16, lineHeight: 24, color: "#392e31" },
  meta: { fontSize: 14, color: "#675960" },
  section: { gap: 8 },
  choice: {
    borderColor: "#cfb8b3",
    borderWidth: 1,
    borderRadius: 9,
    padding: 12,
  },
  link: { paddingVertical: 10, minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 16, color: "#6c3e50", textDecorationLine: "underline" },
});
