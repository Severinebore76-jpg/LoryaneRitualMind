import { useIsFocused } from "@react-navigation/native";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { getLoryaneTheme } from "../../../constants/theme";
import RitualAudioPlayer from "./RitualAudioPlayer";

const theme = getLoryaneTheme("light");

const RADIUS = 103;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const EXTENSION_MS = 30_000;

export type RitualStep = {
  title: string;
  text: string;
  durationSeconds: number;
};

type Props = {
  durationMinutes: number;
  symbol?: string | null;
  steps?: RitualStep[];
  audioSource?: number;
  isTestAudio?: boolean;
  onComplete?: () => void;
};

type Clock = {
  durations: number[];
  originalDurations: number[];
  elapsed: number;
  startedAt: number | null;
  audioRevision: number;
};

function totalDuration(durations: number[]) {
  return durations.reduce((sum, duration) => sum + duration, 0);
}

function getElapsed(clock: Clock, now: number) {
  return Math.min(
    totalDuration(clock.durations),
    clock.elapsed +
    (clock.startedAt === null
      ? 0
      : Math.max(0, now - clock.startedAt))
  );
}

function getStepIndex(durations: number[], elapsed: number) {
  let boundary = 0;

  for (let index = 0; index < durations.length; index += 1) {
    boundary += durations[index];

    if (elapsed < boundary) {
      return index;
    }
  }

  return durations.length - 1;
}

export default function RitualTimer({
  durationMinutes,
  symbol,
  steps,
  audioSource,
  isTestAudio = false,
  onComplete,
}: Props) {
  const isFocused = useIsFocused();

  const stepList: RitualStep[] = steps?.length
    ? steps
    : [
      {
        title: "",
        text: "",
        durationSeconds: durationMinutes * 60,
      },
    ];

  const [clock, setClock] = useState<Clock>(() => {
    const durations = stepList.map((step) =>
      Math.max(1000, step.durationSeconds * 1000)
    );

    return {
      durations,
      originalDurations: [...durations],
      elapsed: 0,
      startedAt: null,
      audioRevision: 0,
    };
  });

  const [now, setNow] = useState(Date.now);
  const [hideTime, setHideTime] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);

  const completionSent = useRef(false);

  const totalMs = totalDuration(clock.durations);
  const elapsedMs = getElapsed(clock, now);
  const remainingMs = Math.max(0, totalMs - elapsedMs);

  const running = clock.startedAt !== null;
  const finished = remainingMs === 0;
  const progress = elapsedMs / totalMs;

  const stepIndex = getStepIndex(clock.durations, elapsedMs);

  // SYNCHRONISATION AUDIO

  const stepStartMs = totalDuration(
    clock.durations.slice(0, stepIndex)
  );

  const audioStartMs = totalDuration(
    clock.originalDurations.slice(0, stepIndex)
  );

  const elapsedInStepMs = Math.max(
    0,
    elapsedMs - stepStartMs
  );

  const originalStepMs =
    clock.originalDurations[stepIndex];

  const audioPositionSeconds =
    (
      audioStartMs +
      Math.min(elapsedInStepMs, originalStepMs)
    ) / 1000;

  const audioPlaying =
    audioEnabled &&
    isFocused &&
    running &&
    !finished &&
    elapsedInStepMs < originalStepMs;

  // ACTUALISATION DU MINUTEUR

  useEffect(() => {
    if (clock.startedAt === null) return;

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 100);

    return () => clearInterval(interval);
  }, [clock.startedAt]);

  useEffect(() => {
    if (isFocused) return;

    const time = Date.now();

    setClock((previous) => ({
      ...previous,
      elapsed: getElapsed(previous, time),
      startedAt: null,
    }));
  }, [isFocused]);

  // FIN DU RITUEL

  useEffect(() => {
    if (!finished || !isFocused || completionSent.current) return;

    completionSent.current = true;

    setClock((previous) => ({
      ...previous,
      elapsed: totalDuration(previous.durations),
      startedAt: null,
    }));

    onComplete?.();
  }, [finished, isFocused, onComplete]);

  // DÉMARRER / PAUSE / REPRENDRE

  const toggleTimer = () => {
    const time = Date.now();

    if (finished) {
      completionSent.current = false;
    }

    setNow(time);

    setClock((previous) => {
      const elapsed = getElapsed(previous, time);
      const total = totalDuration(previous.durations);

      if (previous.startedAt !== null) {
        return {
          ...previous,
          elapsed,
          startedAt: null,
        };
      }

      return {
        ...previous,
        elapsed: elapsed >= total ? 0 : elapsed,
        startedAt: time,
        audioRevision: previous.audioRevision + 1,
      };
    });
  };

  // NAVIGATION ENTRE LES ÉTAPES

  const changeStep = (direction: -1 | 1) => {
    const time = Date.now();

    setNow(time);

    setClock((previous) => {
      const elapsed = getElapsed(previous, time);
      const index = getStepIndex(previous.durations, elapsed);
      const nextIndex = index + direction;

      if (nextIndex < 0) return previous;

      const nextElapsed = totalDuration(
        previous.durations.slice(0, nextIndex)
      );

      return {
        ...previous,
        elapsed: nextElapsed,
        startedAt:
          previous.startedAt === null ||
            nextIndex >= previous.durations.length
            ? null
            : time,
        audioRevision: previous.audioRevision + 1,
      };
    });
  };

  // PROLONGER L'ÉTAPE DE 30 SECONDES

  const extendStep = () => {
    const time = Date.now();

    setNow(time);

    setClock((previous) => {
      const elapsed = getElapsed(previous, time);

      if (elapsed >= totalDuration(previous.durations)) {
        return previous;
      }

      const index = getStepIndex(
        previous.durations,
        elapsed
      );

      const durations = [...previous.durations];

      durations[index] += EXTENSION_MS;

      return {
        ...previous,
        durations,
      };
    });
  };

  const toggleAudio = () => {
    setNow(Date.now());
    setAudioEnabled((previous) => !previous);
  };

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  const formattedTime =
    `${String(minutes).padStart(2, "0")}:` +
    `${String(seconds).padStart(2, "0")}`;

  return (
    <View style={styles.container}>

      {/* AUDIO SYNCHRONISÉ, SANS LECTEUR VISIBLE */}

      {audioSource !== undefined && (
        <RitualAudioPlayer
          key={audioSource}
          source={audioSource}
          isTest={isTestAudio}
          sync={{
            playing: audioPlaying,
            positionSeconds: audioPositionSeconds,
            revision: clock.audioRevision,
          }}
        />
      )}

      {/* MINUTEUR CIRCULAIRE */}

      <View style={styles.timer}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 240 240"
        >
          <Circle
            cx={120}
            cy={120}
            r={113}
            fill="#F3EAE5"
            stroke="#F8F3EF"
            strokeWidth={12}
          />

          <Circle
            cx={120}
            cy={120}
            r={RADIUS}
            fill="none"
            stroke="#CAB4B3"
            strokeWidth={2}
          />

          {!hideTime && progress > 0 && (
            <Circle
              cx={120}
              cy={120}
              r={RADIUS}
              stroke={theme.primary}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={[
                CIRCUMFERENCE,
                CIRCUMFERENCE,
              ]}
              strokeDashoffset={
                CIRCUMFERENCE * (1 - progress)
              }
              transform="rotate(-90 120 120)"
              fill="none"
            />
          )}
        </Svg>

        <View style={styles.timerCenter}>
          {symbol && (
            <Text style={styles.symbol}>{symbol}</Text>
          )}

          {!hideTime && (
            <Text style={styles.time}>
              {formattedTime}
            </Text>
          )}

          <Text style={styles.timerSubtitle}>
            {finished
              ? "Temps écoulé"
              : "Un instant pour toi"}
          </Text>
        </View>
      </View>

      {/* PROGRESSION */}

      {stepList.length > 1 && (
        <>
          <View style={styles.progressRow}>
            {stepList.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.progressSegment,
                  index <= stepIndex &&
                  styles.progressSegmentActive,
                ]}
              />
            ))}
          </View>

          <Text style={styles.stepCount}>
            Étape {stepIndex + 1} sur {stepList.length}
          </Text>
        </>
      )}

      {/* COMMANDES */}

      <View style={styles.controls}>
        {stepList.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Étape précédente"
            disabled={stepIndex === 0 || finished}
            onPress={() => changeStep(-1)}
            style={[
              styles.arrowButton,
              (stepIndex === 0 || finished) &&
              styles.disabled,
            ]}
          >
            <Text style={styles.arrow}>«</Text>
          </Pressable>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            running && !finished
              ? "Mettre en pause"
              : finished
                ? "Recommencer"
                : "Démarrer ou reprendre"
          }
          onPress={toggleTimer}
          style={styles.playButton}
        >
          {running && !finished ? (
            <Pause
              size={28}
              color={theme.textOnPrimary}
              fill={theme.textOnPrimary}
            />
          ) : (
            <Play
              size={28}
              color={theme.textOnPrimary}
              fill={theme.textOnPrimary}
            />
          )}
        </Pressable>

        {stepList.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Étape suivante"
            disabled={finished}
            onPress={() => changeStep(1)}
            style={[
              styles.arrowButton,
              finished && styles.disabled,
            ]}
          >
            <Text style={styles.arrow}>»</Text>
          </Pressable>
        )}
      </View>

      {/* OPTIONS */}

      <View style={styles.options}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setHideTime((value) => !value)}
        >
          <Text style={styles.optionText}>
            {hideTime
              ? "Afficher le temps"
              : "Masquer le temps"}
          </Text>
        </Pressable>

        <Text style={styles.optionText}>•</Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Prolonger de trente secondes"
          onPress={extendStep}
          disabled={finished}
        >
          <Text
            style={[
              styles.optionText,
              finished && styles.disabled,
            ]}
          >
            Prolonger
          </Text>
        </Pressable>
      </View>

      {/* ACTIVATION / DÉSACTIVATION DU SON */}

      {audioSource !== undefined && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            audioEnabled
              ? "Couper le son"
              : "Activer le son"
          }
          onPress={toggleAudio}
          style={styles.audioOption}
          disabled={finished}
        >
          <Text style={styles.optionText}>
            {audioEnabled
              ? "Couper le son"
              : "Activer le son"}
          </Text>
        </Pressable>
      )}

      {/* PRATIQUE GUIDÉE COMPLÈTE */}

      <View style={styles.practice}>
        {stepList.map((step, index) => {
          if (!step.title && !step.text) return null;

          const duration = Math.round(
            clock.durations[index] / 1000
          );

          const stepMinutes = Math.floor(duration / 60);
          const stepSeconds = duration % 60;

          const durationLabel = [
            stepMinutes > 0
              ? `${stepMinutes} minute${stepMinutes > 1 ? "s" : ""}`
              : "",
            stepSeconds > 0
              ? `${stepSeconds} seconde${stepSeconds > 1 ? "s" : ""}`
              : "",
          ].filter(Boolean).join(" ");

          return (
            <View
              key={index}
              style={styles.practiceStep}
            >
              <Text style={styles.stepTitle}>
                {step.title}
              </Text>

              {!hideTime && (
                <Text style={styles.stepDuration}>
                  {durationLabel}
                </Text>
              )}

              <Text style={styles.stepText}>
                {step.text}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 16,
  },

  timer: {
    width: "100%",
    maxWidth: 250,
    aspectRatio: 1,
    position: "relative",
  },

  timerCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },

  symbol: {
    color: theme.primary,
    fontSize: 36,
  },

  time: {
    color: theme.primary,
    fontSize: 48,
    fontWeight: "300",
    fontVariant: ["tabular-nums"],
  },

  timerSubtitle: {
    color: theme.accent,
    fontSize: 14,
    marginTop: 6,
  },

  progressRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    width: "60%",
    marginTop: 24,
  },

  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#CAB4B3",
  },

  progressSegmentActive: {
    backgroundColor: theme.primary,
  },

  stepCount: {
    color: theme.accent,
    fontSize: 14,
    marginTop: 10,
  },

  practice: {
    width: "100%",
    marginTop: 32,
    gap: 24,
  },

  practiceStep: {
    width: "100%",
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#CAB4B3",
  },

  stepTitle: {
    color: theme.primary,
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 4,
  },

  stepDuration: {
    color: theme.accent,
    fontSize: 14,
    fontStyle: "italic",
    marginBottom: 12,
  },

  stepText: {
    width: "100%",
    color: theme.text,
    fontSize: 16,
    lineHeight: 24,
  },

  controls: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 28,
    marginTop: 30,
  },

  arrowButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },

  arrow: {
    color: theme.primary,
    fontSize: 30,
    fontWeight: "500",
  },

  playButton: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  options: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12,
  },

  audioOption: {
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },

  optionText: {
    color: theme.accent,
    fontSize: 13,
  },

  disabled: {
    opacity: 0.4,
  },
});