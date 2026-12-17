import { useIsFocused } from "@react-navigation/native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect, useRef } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { getLoryaneTheme } from "../../../constants/theme";
import { PauseIcon } from "../../icons/PauseIcon";
import { PlayIcon } from "../../icons/PlayIcon";
import { StopIcon } from "../../icons/StopIcon";

const theme = getLoryaneTheme("light");

type AudioSync = {
  playing: boolean;
  positionSeconds: number;
  revision: number;
};

type Props = {
  source: number;
  isTest?: boolean;
  sync?: AudioSync;
};

export default function RitualAudioPlayer({
  source,
  isTest = false,
  sync,
}: Props) {
  const player = useAudioPlayer(source);
  const audioStatus = useAudioPlayerStatus(player);
  const isFocused = useIsFocused();

  const controlled = sync !== undefined;
  const shouldPlay = sync?.playing ?? false;
  const positionSeconds = sync?.positionSeconds ?? 0;
  const revision = sync?.revision ?? 0;
  const isLoaded = audioStatus.isLoaded;

  const positionRef = useRef(positionSeconds);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const warnedRef = useRef(false);

  useEffect(() => {
    positionRef.current = positionSeconds;
  }, [positionSeconds]);

  // Lecture synchronisée avec le minuteur.
  useEffect(() => {
    if (!controlled) return;

    let cancelled = false;

    try {
      player.pause();
    } catch {
      // Le lecteur peut être indisponible.
    }

    if (isFocused && isLoaded) {
      queueRef.current = queueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (cancelled) return;

          const duration = player.duration;
          const requestedPosition = Math.max(
            0,
            positionRef.current
          );

          const targetPosition =
            duration > 0
              ? Math.min(requestedPosition, duration)
              : requestedPosition;

          await player.seekTo(targetPosition);

          if (cancelled) return;

          if (
            shouldPlay &&
            (duration <= 0 || targetPosition < duration)
          ) {
            player.play();
          }
        })
        .catch(() => {
          if (!cancelled && !warnedRef.current) {
            warnedRef.current = true;

            Alert.alert(
              "Audio indisponible",
              "Tu peux poursuivre ton rituel en silence."
            );
          }
        });
    }

    return () => {
      cancelled = true;

      try {
        player.pause();
      } catch {
        // Le lecteur peut déjà être libéré.
      }
    };
  }, [
    controlled,
    isFocused,
    isLoaded,
    player,
    shouldPlay,
    revision,
  ]);

  // Compatibilité avec le lecteur autonome.
  useEffect(() => {
    if (!controlled && !isFocused) {
      try {
        player.pause();
        void player.seekTo(0).catch(() => undefined);
      } catch {
        // Le lecteur peut déjà être indisponible.
      }
    }
  }, [controlled, isFocused, player]);

  const playPause = async () => {
    try {
      if (audioStatus.playing) {
        player.pause();
      } else {
        if (audioStatus.didJustFinish) {
          await player.seekTo(0);
        }

        player.play();
      }
    } catch {
      Alert.alert(
        "Audio indisponible",
        "Impossible de lire cet audio pour le moment."
      );
    }
  };

  const stopAudio = async () => {
    try {
      player.pause();
      await player.seekTo(0);
    } catch {
      Alert.alert(
        "Audio indisponible",
        "Impossible d’arrêter la lecture."
      );
    }
  };

  // Le minuteur possède ses propres commandes.
  // Aucun lecteur supplémentaire n'est affiché.
  if (controlled) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {isTest ? "Audio de test" : "Version audio"}
      </Text>

      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            audioStatus.playing
              ? "Mettre en pause"
              : "Lire le rituel"
          }
          disabled={!isLoaded}
          style={[
            styles.button,
            !isLoaded && styles.disabled,
          ]}
          onPress={playPause}
        >
          {audioStatus.playing ? (
            <PauseIcon size={26} />
          ) : (
            <PlayIcon size={26} />
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Arrêter la lecture"
          disabled={!isLoaded}
          style={[
            styles.button,
            !isLoaded && styles.disabled,
          ]}
          onPress={stopAudio}
        >
          <StopIcon size={26} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
    backgroundColor: "#f4e7e3",
    borderColor: theme.accent,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    marginVertical: 16,
  },
  title: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 16,
  },
  controls: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
  },
  button: {
    width: 62,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: theme.primary,
    backgroundColor: "#fff5f0",
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
});