import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { LiquidGlassView } from 'react-native-liquid-glassmorphism';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  DeviceEventEmitter,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { toast } from '@/components/ui/toast';
import { useHealth } from '@/features/health/use-health';
import { usePlan } from '@/features/plan/use-plan';
import { useRelations } from '@/features/relations/use-relations';
import {
  parseVoiceCommand,
  voiceCommandSummary,
  type VoiceLogCommand,
  type VoicePerson,
} from '@/features/voice/voice-command';
import { registerVoiceAssistant } from '@/features/voice/voice-assistant-control';
import {
  preloadNaturalVoice,
  warmVoicePlayback,
  speakVoice,
  stopVoice,
} from '@/features/voice/voice-tts';
import { radius, space, type, useTheme } from '@/theme';

type Phase = 'idle' | 'listening' | 'thinking' | 'confirm' | 'speaking' | 'saved' | 'denied' | 'error';

const LIME = 'rgb(198, 242, 78)';
const BLUE = 'rgb(111, 155, 255)';
const AMBER = 'rgb(255, 176, 32)';
const RED = 'rgb(255, 107, 90)';

const channelLabel = (channel: string) => {
  if (channel === 'text') return 'Messages';
  if (channel === 'video') return 'Video';
  if (channel === 'in_person') return 'In person';
  return 'Call';
};

const durationLabel = (minutes: number) => {
  if (minutes >= 60) {
    const hours = minutes / 60;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
  }
  return `${minutes} minutes`;
};

/** Spoken copy without shorthand that a TTS engine would misread. */
const spokenSummary = (command: VoiceLogCommand) => {
  switch (command.kind) {
    case 'interaction':
      return `${channelLabel(command.channel)} with ${command.personName}, ${durationLabel(command.durationMinutes)}, mood ${command.mood} out of 10.`;
    case 'sleep':
      return `Sleep, ${command.hours} hours, quality ${command.quality} out of 10.`;
    case 'mood':
      return `Mood ${command.mood} out of 10, stress ${command.stress} out of 10, energy ${command.energy} out of 10.`;
    case 'water':
      return `Water, plus ${command.ml} millilitres.`;
    case 'food':
      return `${command.meal[0].toUpperCase()}${command.meal.slice(1)}, ${command.name}, about ${command.calories} calories.`;
    case 'unknown':
      return command.reason;
  }
};

const IDLE_BARS = [0.55, 0.78, 0.95, 0.7, 0.58, 0.86, 0.52];

const Waveform = ({ active, tone }: { active: boolean; tone: string }) => {
  const bars = useRef(
    Array.from({ length: 7 }, () => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    const animations: Animated.CompositeAnimation[] = [];
    bars.forEach((value, index) => {
      value.stopAnimation();
      value.setValue(0);
      if (!active) return;
      const duration = 360 + index * 42;
      const loop = Animated.loop(
        Animated.sequence([
          Animated.delay(index * 54),
          Animated.timing(value, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.delay(90),
        ]),
      );
      loop.start();
      animations.push(loop);
    });
    return () => {
      animations.forEach((animation) => animation.stop());
      bars.forEach((value) => value.stopAnimation());
    };
  }, [active, tone, bars]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 60,
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
      }}
    >
      {bars.map((value, index) => (
        <Animated.View
          key={index}
          style={{
            width: 5,
            height: 18,
            borderRadius: radius.segment,
            backgroundColor: tone,
            opacity: active ? 0.98 : 0.7,
            transform: [
              {
                scaleY: active
                  ? value.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.5, 1.9],
                    })
                  : IDLE_BARS[index],
              },
            ],
          }}
        />
      ))}
    </View>
  );
};

const DetailLine = ({ label, value }: { label: string; value: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
    <AppText variant="footnote" tone="tertiary" style={{ width: 62 }}>
      {label}
    </AppText>
    <AppText variant="footnote" style={{ flex: 1 }}>
      {value}
    </AppText>
  </View>
);

const ConfirmCard = ({
  command,
  people,
  width,
  saving,
  onLog,
  onRetry,
  onChoose,
}: {
  command: VoiceLogCommand;
  people: VoicePerson[];
  width: number;
  saving: boolean;
  onLog: () => void;
  onRetry: () => void;
  onChoose: (person: VoicePerson) => void;
}) => {
  const { colors } = useTheme();
  const missingPerson = command.kind === 'interaction' && !command.personId;
  const canLog = command.kind !== 'unknown' && !missingPerson;

  return (
    <View
      pointerEvents="box-none"
      style={{
        width,
        marginBottom: space.sm,
        borderRadius: radius.group,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.16)',
        backgroundColor: colors.surface,
        padding: space.lg,
        gap: space.sm,
        shadowColor: 'black',
        shadowOpacity: 0.45,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
        elevation: 16,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name="sparkles" size={16} color={colors.primary} />
        <AppText variant="caption" style={{ color: colors.primary }}>
          {command.kind === 'unknown' ? 'Not sure yet' : 'Check this'}
        </AppText>
      </View>

      <AppText variant="callout" style={{ lineHeight: 21 }}>
        {voiceCommandSummary(command)}
      </AppText>

      {command.kind === 'interaction' ? (
        <View style={{ gap: 2 }}>
          <DetailLine label="Person" value={command.personName} />
          <DetailLine label="Type" value={channelLabel(command.channel)} />
          <DetailLine label="Mood" value={`${command.mood}/10`} />
          {missingPerson ? (
            <View style={{ gap: space.xs, marginTop: space.xs }}>
              <AppText variant="footnote" tone="secondary">
                Who did you mean?
              </AppText>
              {people.length > 0 ? (
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}
                >
                  {people.map((person) => (
                    <Pressable
                      key={person.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: command.personId === person.id }}
                      onPress={() => onChoose(person)}
                      style={({ pressed }) => ({
                        paddingHorizontal: space.md,
                        paddingVertical: 5,
                        borderRadius: radius.pill,
                        backgroundColor: colors.primarySoft,
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <AppText variant="footnote" tone="primary">
                        {person.name}
                      </AppText>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : (
                <AppText variant="footnote" tone="tertiary">
                  Add someone in People first, then ask again.
                </AppText>
              )}
            </View>
          ) : null}
        </View>
      ) : null}

      {command.kind === 'sleep' ? (
        <View style={{ gap: 2 }}>
          <DetailLine label="Hours" value={`${command.hours}h`} />
          <DetailLine label="Quality" value={`${command.quality}/10`} />
        </View>
      ) : null}

      {command.kind === 'mood' ? (
        <View style={{ gap: 2 }}>
          <DetailLine label="Mood" value={`${command.mood}/10`} />
          <DetailLine label="Stress" value={`${command.stress}/10`} />
          <DetailLine label="Energy" value={`${command.energy}/10`} />
        </View>
      ) : null}

      {command.kind === 'water' ? (
        <DetailLine label="Amount" value={`+${command.ml} ml`} />
      ) : null}

      {command.kind === 'food' ? (
        <View style={{ gap: 2 }}>
          <DetailLine label="Meal" value={command.meal[0].toUpperCase() + command.meal.slice(1)} />
          <DetailLine label="Estimate" value={`~${command.calories} kcal`} />
          <AppText variant="footnote" tone="tertiary">
            A rough estimate, not a label. You can correct it in Food after logging.
          </AppText>
        </View>
      ) : null}

      {command.kind === 'unknown' ? (
        <AppText variant="footnote" tone="secondary">
          {command.reason}
        </AppText>
      ) : null}

      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => ({
            minHeight: 42,
            flex: 1,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <AppText variant="footnote" tone="secondary" weight="semibold">
            {command.kind === 'unknown' ? 'Try again' : 'Not quite'}
          </AppText>
        </Pressable>
        {canLog ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving || missingPerson }}
            disabled={saving || missingPerson}
            onPress={onLog}
            style={({ pressed }) => ({
              minHeight: 42,
              flex: 1.3,
              borderRadius: radius.pill,
              backgroundColor: saving || missingPerson ? colors.surfaceSunken : colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <AppText
              variant="footnote"
              weight="bold"
              style={{ color: saving || missingPerson ? colors.textTertiary : colors.onPrimary }}
            >
              {saving ? 'Saving…' : missingPerson ? 'Choose a person' : 'Log it'}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

/**
 * A floating voice pill, not a page.
 *
 * It owns the whole voice session: the trigger (dock mic or hardware shortcut)
 * calls `openVoiceAssistant`; the pill opens over the current screen, listens,
 * then speaks the confirmation while showing the same words on screen.
 */
export const VoiceAssistant = () => {
  const { colors } = useTheme();
  const router = useRouter();
  const plan = usePlan();
  const planRef = useRef(plan);
  planRef.current = plan;
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const health = useHealth();
  const relations = useRelations();

  const people = useMemo<VoicePerson[]>(
    () =>
      (relations.data?.relationships ?? []).map((person) => ({
        id: person.id,
        name: person.name,
        relationType: person.relation_type,
        importance: person.importance,
      })),
    [relations.data?.relationships],
  );

  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [transcript, setTranscript] = useState('');
  const [response, setResponse] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<VoiceLogCommand | null>(null);
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);

  const entrance = useRef(new Animated.Value(0)).current;
  const visibleRef = useRef(false);
  const phaseRef = useRef<Phase>('idle');
  const finalRef = useRef(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const afterCloseRef = useRef<(() => void) | null>(null);

  phaseRef.current = phase;

  const clearAutoStart = () => {
    if (autoTimer.current) {
      clearTimeout(autoTimer.current);
      autoTimer.current = null;
    }
  };

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const dismissRef = useRef<() => void>(() => {});

  const dismiss = () => {
    if (!visibleRef.current) return;
    visibleRef.current = false;
    clearAutoStart();
    clearCloseTimer();
    finalRef.current = true;
    ExpoSpeechRecognitionModule.abort();
    stopVoice();
    setVisible(false);
    setTyping(false);
    setPending(null);
    setSaving(false);
    savingRef.current = false;
    const afterClose = afterCloseRef.current;
    afterCloseRef.current = null;
    Animated.timing(entrance, {
      toValue: 0,
      duration: 150,
      easing: Easing.in(Easing.quad),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !visibleRef.current && mountedRef.current) {
        setRendered(false);
        setPhase('idle');
        setTranscript('');
        setResponse('');
        setMessage('');
        afterClose?.();
      }
    });
  };

  const startListening = async () => {
    if (!visibleRef.current) return;
    clearAutoStart();
    clearCloseTimer();
    stopVoice();
    finalRef.current = false;
    setPending(null);
    setTyping(false);
    setTranscript('');
    setResponse('');
    setMessage('');
    setPhase('idle');

    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!visibleRef.current) return;
      if (!permission.granted) {
        setPhase('denied');
        setMessage('Microphone access is off. Tap here to open Settings.');
        return;
      }

      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setPhase('error');
        setMessage('Speech recognition is not available on this device. Choose Type instead.');
        return;
      }

      if (finalRef.current || !visibleRef.current) return;

      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        addsPunctuation: false,
        maxAlternatives: 1,
      });
      setPhase('listening');
    } catch (error) {
      setPhase('error');
      setMessage(error instanceof Error ? error.message : 'Could not start listening.');
    }
  };

  const finish = (text: string, speechText: string, afterClose?: () => void) => {
    clearCloseTimer();
    afterCloseRef.current = afterClose ?? null;
    setPhase('speaking');
    setResponse(text);
    setMessage('');
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    let settled = false;
    const settle = () => {
      if (settled || !visibleRef.current) return;
      settled = true;
      setPhase('saved');
      clearCloseTimer();
      closeTimer.current = setTimeout(() => {
        if (visibleRef.current) dismiss();
      }, 1250);
    };

    void speakVoice(speechText, {
      onDone: settle,
      onError: settle,
    });
    // A platform voice that never reports completion must not trap the pill.
    closeTimer.current = setTimeout(() => {
      if (visibleRef.current && !settled) {
        settled = true;
        setPhase('saved');
        dismiss();
      }
    }, 9000);
  };

  const commit = async (command: VoiceLogCommand) => {
    if (savingRef.current || command.kind === 'unknown') return;
    if (command.kind === 'interaction' && !command.personId) return;

    savingRef.current = true;
    setSaving(true);
    try {
      let text = 'Logged.';
      let undo: (() => void) | undefined;

      if (command.kind === 'interaction') {
        const id = await relations.logInteraction.mutateAsync({
          relationshipId: command.personId!,
          channel: command.channel,
          duration: command.durationMinutes,
          mood: command.mood,
        });
        undo = () => relations.deleteInteraction.mutate(id);
        text = `Logged: ${voiceCommandSummary(command)}`;
      } else if (command.kind === 'sleep') {
        const id = await health.addSleep.mutateAsync({
          hours: command.hours,
          quality: command.quality,
        });
        undo = () => health.deleteRecord.mutate({ table: 'sleep_records', id });
        text = `Logged: ${voiceCommandSummary(command)}`;
      } else if (command.kind === 'mood') {
        const id = await health.addMental.mutateAsync({
          mood: command.mood,
          stress: command.stress,
          energy: command.energy,
          anxiety: command.anxiety,
        });
        undo = () => health.deleteRecord.mutate({ table: 'mental_health_logs', id });
        text = `Logged: ${voiceCommandSummary(command)}`;
      } else if (command.kind === 'water') {
        await health.addWater.mutateAsync(command.ml);
        undo = () => health.addWater.mutate(-command.ml);
        text = `Logged: ${voiceCommandSummary(command)}`;
      } else if (command.kind === 'food') {
        const id = await health.addFood.mutateAsync({
          name: command.name,
          meal: command.meal,
          calories: command.calories,
          protein: command.protein,
          carbs: command.carbs,
          fat: command.fat,
          notes: 'Added by voice estimate',
        });
        undo = () => health.deleteRecord.mutate({ table: 'food_entries', id });
        text = `Logged: ${voiceCommandSummary(command)}`;
      }

      finish(
        text,
        `Logged. ${spokenSummary(command)}`,
        () => toast.show(text, undo ? { label: 'Undo', onPress: undo } : undefined),
      );
    } catch (error) {
      setPhase('error');
      setMessage(error instanceof Error ? error.message : 'Could not save that yet.');
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  };

  const handleFinal = (text: string) => {
    if (!visibleRef.current || finalRef.current || !text.trim()) return;
    Keyboard.dismiss();
    clearAutoStart();
    finalRef.current = true;
    setTranscript(text);
    setPhase('thinking');
    const command = parseVoiceCommand(text, { people });
    setPending(command);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    const auto =
      command.kind !== 'unknown' &&
      command.kind !== 'food' &&
      command.confidence >= 0.78 &&
      (command.kind !== 'interaction' || Boolean(command.personId));

    if (auto) {
      void commit(command);
    } else {
      setPhase('confirm');
    }
  };

  const show = () => {
    if (visibleRef.current) return;
    // Voice is the paid AI layer. Send free users to the plan page before the
    // sheet mounts, so no model download or microphone prompt starts. While the
    // tier is still loading, refuse rather than leaking a free session.
    if (!planRef.current.ready) {
      toast.show('One moment — checking your plan.');
      return;
    }
    if (!planRef.current.premium) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.push('/plans?feature=voice' as never);
      return;
    }
    visibleRef.current = true;
    setRendered(true);
    setVisible(true);
    setPhase('idle');
    setTranscript('');
    setResponse('');
    setMessage('');
    setPending(null);
    setTyping(false);
    setSaving(false);
    savingRef.current = false;
    finalRef.current = false;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    entrance.stopAnimation();
    entrance.setValue(0);
    Animated.spring(entrance, {
      toValue: 1,
      speed: 20,
      bounciness: 7,
      useNativeDriver: false,
    }).start();
    warmVoicePlayback();
    // Kokoro is the default voice. Opening the sheet warms it in the background
    // (and resumes any interrupted one-time download); this reply can still use
    // Chirp if the model is not ready yet.
    void preloadNaturalVoice();
    autoTimer.current = setTimeout(() => {
      autoTimer.current = null;
      void startListening();
    }, 360);
  };

  const showRef = useRef(show);
  showRef.current = show;
  dismissRef.current = dismiss;

  useEffect(() => {
    mountedRef.current = true;
    const unregister = registerVoiceAssistant(() => showRef.current());
    const shortcut = DeviceEventEmitter.addListener('auxo:voice-shortcut', () => {
      showRef.current();
    });
    return () => {
      mountedRef.current = false;
      shortcut.remove();
      unregister();
      clearAutoStart();
      clearCloseTimer();
      ExpoSpeechRecognitionModule.abort();
      stopVoice();
    };
    // Registration is deliberately once; the ref always points at the latest closure.
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!visibleRef.current) return false;
      dismissRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  useSpeechRecognitionEvent('result', (event) => {
    if (!visibleRef.current) return;
    const text = event.results[0]?.transcript ?? '';
    if (text && !finalRef.current) setTranscript(text);
    if (event.isFinal && text.trim()) handleFinal(text);
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!visibleRef.current || finalRef.current || event.error === 'aborted') return;
    if (event.error === 'no-speech' || event.error === 'speech-timeout') {
      setPhase('idle');
      setMessage('Didn’t catch that. Tap to retry.');
      return;
    }
    if (event.error === 'not-allowed') {
      setPhase('denied');
      setMessage('Microphone access is off. Tap here to open Settings.');
      return;
    }
    setPhase('error');
    setMessage(event.message || 'Speech recognition stopped unexpectedly.');
  });

  useSpeechRecognitionEvent('end', () => {
    if (!visibleRef.current || finalRef.current) return;
    setPhase((current) => (current === 'listening' ? 'idle' : current));
    setMessage((current) => current || 'Tap to speak.');
  });

  const openTyping = () => {
    clearAutoStart();
    clearCloseTimer();
    if (phase === 'listening' || phase === 'thinking') ExpoSpeechRecognitionModule.abort();
    stopVoice();
    setPending(null);
    setTyping(true);
    setPhase('idle');
    setMessage('');
    setResponse('');
  };

  const submitTyped = () => {
    if (!typed.trim()) return;
    const text = typed.trim();
    ExpoSpeechRecognitionModule.abort();
    setTyped('');
    setTyping(false);
    finalRef.current = false;
    handleFinal(text);
  };

  const retry = () => {
    if (phase === 'denied') {
      void Linking.openSettings();
      return;
    }
    void startListening();
  };

  const choosePerson = (person: VoicePerson) => {
    setPending((current) =>
      current?.kind === 'interaction'
        ? { ...current, personId: person.id, personName: person.name, confidence: 0.9 }
        : current,
    );
  };

  const width = Math.min(338, screenWidth - 28);
  // The capsule is deliberately small: the words live above it, not inside it.
  const pillWidth = Math.min(208, screenWidth * 0.58);
  const inputWidth = Math.min(300, screenWidth - 48);
  const bottom = Math.max(insets.bottom + 80, 92);

  const tone =
    phase === 'listening'
      ? LIME
      : phase === 'speaking'
        ? BLUE
        : phase === 'confirm'
          ? AMBER
          : phase === 'error' || phase === 'denied'
            ? RED
            : LIME;

  const active = phase === 'listening' || phase === 'speaking';

  const caption =
    phase === 'listening'
      ? 'Listening'
      : phase === 'thinking'
        ? 'One moment'
        : phase === 'confirm'
          ? 'Check this'
          : phase === 'speaking'
            ? 'Auxo'
            : phase === 'saved'
              ? 'Logged'
              : phase === 'denied'
                ? 'Mic is off'
                : phase === 'error'
                  ? 'Not saved'
                  : 'Talk to Auxo';

  const body =
    phase === 'listening'
      ? transcript || 'Go ahead — I’m listening.'
      : phase === 'thinking'
        ? 'Turning that into a log.'
        : phase === 'confirm'
          ? pending
            ? voiceCommandSummary(pending)
            : 'Check the card before I log it.'
          : phase === 'speaking' || phase === 'saved'
            ? response
            : phase === 'denied' || phase === 'error'
              ? message
              : message ||
                (phase === 'idle' ? 'Tap to speak.' : 'Tap to try again.');

  const canType =
    phase === 'idle' ||
    phase === 'listening' ||
    phase === 'error' ||
    phase === 'denied' ||
    (phase === 'confirm' && !pending);

  const speakingLabel = phase === 'speaking' || phase === 'saved';
  const labelCaption =
    phase === 'listening' || phase === 'confirm' ? '' : speakingLabel ? 'Auxo' : caption;
  const labelTone = speakingLabel
    ? BLUE
    : phase === 'error' || phase === 'denied'
      ? RED
      : phase === 'thinking'
        ? BLUE
        : colors.textSecondary;
  const labelText = phase === 'listening' ? 'Listening…' : body;
  const showTypeLink = canType && (phase === 'error' || phase === 'denied');

  const onPillPress = () => {
    if (phase === 'listening') {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    if (phase === 'speaking' || phase === 'saved') {
      dismiss();
      return;
    }
    if (phase === 'denied') {
      void Linking.openSettings();
      return;
    }
    if (phase === 'idle' || phase === 'error') void startListening();
  };

  if (!rendered) return null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 500,
      }}
    >
      {visible ? (
        <Pressable
          accessible={false}
          onPress={dismiss}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}

      <Animated.View
        pointerEvents={visible ? 'box-none' : 'none'}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom,
          alignItems: 'center',
          opacity: entrance,
          transform: [
            { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            { scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
          ],
        }}
      >
        {pending && (phase === 'confirm' || phase === 'error') ? (
          <ConfirmCard
            command={pending}
            people={people}
            width={width}
            saving={saving}
            onLog={() => void commit(pending)}
            onRetry={retry}
            onChoose={choosePerson}
          />
        ) : null}

        {typing ? (
          <View
            style={{
              width: inputWidth,
              marginBottom: space.sm,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
              backgroundColor: colors.surface,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.16)',
              paddingLeft: space.lg,
              paddingRight: 5,
              height: 52,
              shadowColor: 'black',
              shadowOpacity: 0.3,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 8 },
              elevation: 12,
            }}
          >
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder="Type a log…"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="send"
              onSubmitEditing={submitTyped}
              autoFocus
              style={[
                type.callout,
                { flex: 1, color: colors.text, paddingVertical: 0 },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send typed log"
              disabled={!typed.trim()}
              onPress={submitTyped}
              style={({ pressed }) => ({
                width: 42,
                height: 42,
                borderRadius: radius.pill,
                backgroundColor: typed.trim() ? colors.primary : colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Icon
                name="send"
                size={18}
                color={typed.trim() ? colors.onPrimary : colors.textTertiary}
              />
            </Pressable>
          </View>
        ) : null}

        {!typing && !(pending && (phase === 'confirm' || phase === 'error')) ? (
          <>
            {showTypeLink ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Type a log instead"
                hitSlop={10}
                onPress={openTyping}
                style={({ pressed }) => ({
                  marginBottom: 7,
                  paddingHorizontal: space.md,
                  paddingVertical: 3,
                  opacity: pressed ? 0.55 : 0.82,
                })}
              >
                <AppText
                  variant="caption"
                  style={{ color: colors.textSecondary, textTransform: 'none' }}
                >
                  Type instead
                </AppText>
              </Pressable>
            ) : null}

            <View
              style={{
                maxWidth: Math.min(width - 24, 300),
                marginBottom: 9,
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 2,
                paddingHorizontal: 14,
                paddingVertical: 6,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.09)',
                backgroundColor: 'rgba(5, 6, 8, 0.72)',
              }}
            >
              {labelCaption ? (
                <AppText
                  variant="caption"
                  numberOfLines={1}
                  style={{
                    color: labelTone,
                    textAlign: 'center',
                    textShadowColor: 'rgba(0, 0, 0, 0.9)',
                    textShadowRadius: 8,
                  }}
                >
                  {labelCaption}
                </AppText>
              ) : null}
              <AppText
                variant={speakingLabel ? 'callout' : 'footnote'}
                weight={speakingLabel ? 'bold' : 'medium'}
                numberOfLines={2}
                style={{
                  color: phase === 'listening' ? colors.textSecondary : colors.text,
                  textAlign: 'center',
                  lineHeight: speakingLabel ? 22 : 19,
                  textShadowColor: 'rgba(0, 0, 0, 0.72)',
                  textShadowRadius: 8,
                }}
              >
                {labelText}
              </AppText>
            </View>

            <View
              style={{
                borderRadius: radius.pill,
                shadowColor: tone,
                shadowOpacity: active ? 0.34 : 0.18,
                shadowRadius: active ? 22 : 14,
                shadowOffset: { width: 0, height: 7 },
                elevation: 16,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={labelCaption ? `${labelCaption}. ${labelText}` : labelText}
                accessibilityHint="Tap to speak"
                onPress={onPillPress}
                style={{
                  width: pillWidth,
                  height: 56,
                  borderRadius: radius.pill,
                  overflow: 'hidden',
                  backgroundColor: 'transparent',
                }}
              >
                <LiquidGlassView
                  pointerEvents="none"
                  preset="compactControl"
                  variant="clear"
                  tintColor="rgba(6, 7, 9, 0.34)"
                  borderRadius={radius.pill}
                  intensity={70}
                  blurRadius={14}
                  thickness={1.4}
                  interactive={false}
                  legibilityFloor={0.1}
                  edgeReflectionStrength={0.9}
                  grain={0}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Waveform active={active} tone={tone} />
                </LiquidGlassView>
              </Pressable>
            </View>
          </>
        ) : null}
      </Animated.View>
    </KeyboardAvoidingView>
  );
};
