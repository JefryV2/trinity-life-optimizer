import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type GestureResponderEvent,
  type ScrollViewInstance,
  type TextInputProps,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { Reveal } from '@/components/ui/reveal';
import {
  applyOnboardingDraft,
  readOnboardingDraft,
  saveOnboardingDraft,
  type OnboardingDraft,
  type OnboardingFocus,
} from '@/features/onboarding/onboarding-draft';
import { CompletionRings, OnboardingRings } from '@/features/onboarding/onboarding-rings';
import { useAuth } from '@/providers/auth-provider';
import { fonts, space } from '@/theme';

const LIME = '#C6F24E';
const AMBER = '#FFB020';
const BLUE = '#6F9BFF';
const BLACK = '#0A0A0A';

type Palette = { bg: string; ink: string };
type Phase = 'steps' | 'done';
type Step = 1 | 2 | 3;

const SCREEN: Record<OnboardingFocus, Palette> = {
  health: { bg: LIME, ink: '#17220A' },
  wealth: { bg: AMBER, ink: '#2C1A00' },
  relations: { bg: BLUE, ink: '#0B1745' },
};

const GENDERS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];

const FOCUS: Array<{
  value: OnboardingFocus;
  label: string;
  caption: string;
  number: string;
}> = [
  { value: 'health', label: 'Health', caption: 'Sleep, movement, food and mind', number: '01' },
  { value: 'wealth', label: 'Wealth', caption: 'Spending, saving and investing', number: '02' },
  { value: 'relations', label: 'People', caption: 'The people who matter', number: '03' },
];

const alpha = (hex: string, opacity: number) => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const value = Math.round(Math.max(0, Math.min(1, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${clean}${value}`;
};

const colorFor = (step: Step, _focus: OnboardingFocus): Palette =>
  step === 1 ? SCREEN.health : step === 2 ? SCREEN.wealth : SCREEN.relations;

const numberOrNull = (value: string) => {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const Field = ({
  label,
  ink,
  accent,
  ...rest
}: TextInputProps & { label: string; ink: string; accent: string }) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: 18 }}>
      <AppText
        style={{
          color: alpha(ink, 0.65),
          fontFamily: fonts.semibold,
          fontSize: 11,
          letterSpacing: 1.3,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </AppText>
      <TextInput
        {...rest}
        onFocus={(event) => {
          setFocused(true);
          rest.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          rest.onBlur?.(event);
        }}
        placeholderTextColor={alpha(ink, 0.4)}
        style={{
          minHeight: 46,
          borderBottomWidth: 2,
          borderBottomColor: focused ? accent : alpha(ink, 0.3),
          color: ink,
          fontFamily: fonts.medium,
          fontSize: 22,
          paddingTop: 7,
          paddingBottom: 9,
          paddingHorizontal: 0,
        }}
      />
    </View>
  );
};

const BackPill = ({
  ink,
  onPress,
}: {
  ink: string;
  onPress: (event: GestureResponderEvent) => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Back"
    onPress={onPress}
    style={({ pressed }) => ({
      width: 92,
      height: 62,
      borderRadius: 31,
      backgroundColor: alpha(ink, 0.12),
      borderBottomWidth: 4,
      borderBottomColor: alpha(ink, 0.18),
      alignItems: 'center',
      justifyContent: 'center',
      opacity: pressed ? 0.75 : 1,
      transform: [{ translateY: pressed ? 2 : 0 }],
    })}
  >
    <AppText style={{ color: ink, fontFamily: fonts.black, fontSize: 17 }}>Back</AppText>
  </Pressable>
);

const ProgressTrack = ({ active, ink }: { active: boolean; ink: string }) => {
  const value = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    value.value = withTiming(active ? 1 : 0, {
      duration: 380,
      easing: Easing.out(Easing.cubic),
    });
  }, [active, value]);

  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: value.value }],
  }));

  return (
    <View
      style={{
        flex: 1,
        height: 12,
        borderRadius: 6,
        backgroundColor: alpha(ink, 0.17),
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={[
          {
            width: '100%',
            height: '100%',
            borderRadius: 6,
            backgroundColor: ink,
            transformOrigin: 'left',
          },
          fill,
        ]}
      />
    </View>
  );
};

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const { session, markOnboarded, markOnboardingSeen } = useAuth();
  const setupOnly = Boolean(session);

  const [step, setStep] = useState<Step>(session ? 2 : 1);
  const [phase, setPhase] = useState<Phase>('steps');
  const [palette, setPalette] = useState<Palette>(setupOnly ? SCREEN.wealth : SCREEN.health);
  const [firstName, setFirstName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<string | null>(null);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [focus, setFocus] = useState<OnboardingFocus>('health');
  const [goal, setGoal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [wiping, setWiping] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const reduced = useReducedMotion();
  const doneOpacity = useSharedValue(0);
  const [bgNext, setBgNext] = useState(setupOnly ? SCREEN.wealth.bg : SCREEN.health.bg);
  const bgMix = useSharedValue(0);

  const ageNumber = numberOrNull(age) ?? 0;
  const detailsValid =
    firstName.trim().length > 0 && ageNumber >= 13 && ageNumber <= 100 && gender !== null;
  const canContinue = step === 2 ? detailsValid : true;

  const progress: [number, number, number] =
    step === 1
      ? [0.78, 0.62, 0.5]
      : step === 2
        ? [firstName.trim() ? 1 : 0.1, ageNumber > 0 ? 1 : 0.1, gender ? 1 : 0.1]
        : [1, 1, 1];

  useEffect(() => {
    // A signed-in account without a completed profile has already seen the
    // intro; this route is their profile setup.
    if (session && phase === 'steps' && step === 1) setStep(2);
  }, [phase, session, step]);

  useEffect(() => {
    let mounted = true;
    void readOnboardingDraft().then((draft) => {
      if (!mounted || !draft) return;
      setFirstName(draft.firstName);
      setAge(String(draft.age));
      setGender(draft.gender);
      setHeightCm(draft.heightCm ? String(draft.heightCm) : '');
      setWeightKg(draft.weightKg ? String(draft.weightKg) : '');
      setFocus(draft.focus);
      setGoal(draft.goal);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  useEffect(() => {
    if (phase !== 'done') {
      doneOpacity.value = 0;
      return;
    }
    doneOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [doneOpacity, phase]);

  const commitColor = useCallback((next: Palette) => {
    setPalette(next);
    setWiping(false);
  }, []);

  const changeColor = (next: Palette) => {
    if (next.bg === palette.bg) {
      setPalette(next);
      return;
    }
    if (wiping) return;

    if (reduced) {
      setPalette(next);
      setBgNext(next.bg);
      bgMix.value = 1;
      return;
    }

    setWiping(true);
    // Hide the old overlay first, then let the new colour fade in on the next
    // frame. This avoids a one-frame flash when the overlay colour changes.
    bgMix.value = 0;
    requestAnimationFrame(() => {
      setBgNext(next.bg);
      bgMix.value = withTiming(
        1,
        { duration: 240, easing: Easing.out(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(commitColor)(next);
        },
      );
    });
  };

  const go = (next: Step) => {
    setError(null);
    setStep(next);
    changeColor(colorFor(next, focus));
  };

  const buildDraft = (): OnboardingDraft => ({
    version: 1,
    firstName: firstName.trim(),
    age: ageNumber,
    gender,
    heightCm: numberOrNull(heightCm),
    weightKg: numberOrNull(weightKg),
    focus,
    goal: goal.trim(),
    completedAt: new Date().toISOString(),
  });

  const finish = async () => {
    if (!detailsValid) {
      setError('Add your name, age and gender to continue.');
      setStep(2);
      return;
    }

    const draft = buildDraft();
    const userId = session?.user?.id;

    if (userId) {
      setSaving(true);
      setError(null);
      try {
        await applyOnboardingDraft(userId, draft);
        await markOnboarded(true);
        router.replace('/(tabs)' as never);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not save your answers.');
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await saveOnboardingDraft(draft);
      await markOnboardingSeen();
      setSaving(false);
      setPhase('done');
    } catch {
      setError('Could not keep your answers on this phone. Try again.');
      setSaving(false);
    }
  };

  const next = (event: GestureResponderEvent) => {
    if (setupOnly && step === 2) {
      if (!detailsValid) {
        setError('Add your name, age and gender to continue.');
        return;
      }
      void finish();
      return;
    }
    if (step < 3) {
      if (step === 2 && !detailsValid) {
        setError('Add your name, age and gender to continue.');
        return;
      }
      go((step + 1) as Step);
      return;
    }
    void finish();
  };

  const chooseFocus = (value: OnboardingFocus) => {
    setFocus(value);
  };

  const replay = () => {
    setPhase('steps');
    setStep(1);
    setPalette(SCREEN.health);
    setError(null);
    setBgNext(SCREEN.health.bg);
    bgMix.value = 0;
  };

  const bgFade = useAnimatedStyle(() => ({ opacity: bgMix.value }));

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, overflow: 'hidden' }}>
      <StatusBar style={phase === 'done' ? 'light' : 'dark'} />
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: bgNext,
          },
          bgFade,
        ]}
      />

      <View style={{ flex: 1, paddingTop: insets.top }}>
        <OnboardingRings step={step} progress={progress} ink={palette.ink} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={{ flex: 1 }}>
            <View style={{ paddingHorizontal: 22, paddingTop: 20, zIndex: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AppText
                  style={{
                    color: palette.ink,
                    fontFamily: fonts.black,
                    fontSize: 30,
                    letterSpacing: -0.8,
                  }}
                >
                  Auxo.
                </AppText>
                {setupOnly ? null : (
                  <AppText
                    style={{
                      color: alpha(palette.ink, 0.8),
                      fontFamily: fonts.semibold,
                      fontSize: 13,
                      letterSpacing: 0.4,
                    }}
                  >
                    {`Step ${step} of 3`}
                  </AppText>
                )}
              </View>
              {setupOnly ? null : (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                  {[1, 2, 3].map((index) => (
                    <ProgressTrack key={index} active={index <= step} ink={palette.ink} />
                  ))}
                </View>
              )}
            </View>

            <ScrollView
              ref={scrollRef}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                flexGrow: 1,
                paddingHorizontal: 22,
                paddingTop: step === 1 ? 30 : 22,
                paddingBottom: 18,
              }}
            >
              {step === 1 ? (
                <View>
                  <Reveal fromOpacity={1} index={0}>
                    <AppText
                      style={{
                        color: palette.ink,
                        fontFamily: fonts.black,
                        fontSize: 60,
                        lineHeight: 60,
                        letterSpacing: -2.8,
                      }}
                    >
                      Welcome
                    </AppText>
                    <AppText
                      style={{
                        color: alpha(palette.ink, 0.65),
                        fontFamily: fonts.medium,
                        fontSize: 15,
                        marginTop: 6,
                      }}
                    >
                      Three pillars, one reading.
                    </AppText>
                  </Reveal>
                  <Reveal fromOpacity={1} index={1} delay={60}>
                    <AppText
                      style={{
                        color: palette.ink,
                        fontFamily: fonts.medium,
                        fontSize: 18,
                        lineHeight: 27,
                        marginTop: 22,
                      }}
                    >
                      Auxo brings sleep, money and the people around you into one reading — three
                      rings that tell you where you stand today, and what would move it most.
                    </AppText>
                  </Reveal>
                  {FOCUS.map((option, index) => (
                    <Reveal fromOpacity={1} key={option.value} index={index + 2} delay={80}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 }}>
                        <AppText
                          style={{
                            width: 52,
                            color: palette.ink,
                            fontFamily: fonts.black,
                            fontSize: 32,
                            lineHeight: 32,
                            letterSpacing: -1.4,
                          }}
                        >
                          {option.number}
                        </AppText>
                        <View style={{ flex: 1 }}>
                          <AppText style={{ color: palette.ink, fontFamily: fonts.bold, fontSize: 17 }}>
                            {option.label}
                          </AppText>
                          <AppText
                            style={{
                              color: alpha(palette.ink, 0.65),
                              fontFamily: fonts.regular,
                              fontSize: 14,
                            }}
                          >
                            {option.caption}
                          </AppText>
                        </View>
                      </View>
                    </Reveal>
                  ))}
                  <Reveal fromOpacity={1} index={5} delay={160}>
                    <AppText
                      style={{
                        color: alpha(palette.ink, 0.65),
                        fontFamily: fonts.regular,
                        fontSize: 13,
                        lineHeight: 19,
                        marginTop: 18,
                      }}
                    >
                      Takes about a minute. Your entries stay private to your account.
                    </AppText>
                  </Reveal>
                </View>
              ) : null}

              {step === 2 ? (
                <View>
                  <Reveal fromOpacity={1} index={0}>
                    <AppText
                      style={{
                        color: palette.ink,
                        fontFamily: fonts.black,
                        fontSize: 46,
                        lineHeight: 47,
                        letterSpacing: -2,
                      }}
                    >
                      {setupOnly ? 'Finish your profile' : 'Your details'}
                    </AppText>
                    <AppText
                      style={{
                        color: alpha(palette.ink, 0.65),
                        fontFamily: fonts.medium,
                        fontSize: 15,
                        marginTop: 6,
                      }}
                    >
                      Name, age and gender.
                    </AppText>
                  </Reveal>
                  <View style={{ height: 22 }} />
                  <Reveal fromOpacity={1} index={1} delay={60}>
                    <Field
                      label="First name"
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="e.g. Alex"
                      autoCapitalize="words"
                      autoComplete="given-name"
                      ink={palette.ink}
                      accent={palette.ink}
                    />
                  </Reveal>
                  <Reveal fromOpacity={1} index={2} delay={100}>
                    <Field
                      label="Age"
                      value={age}
                      onChangeText={setAge}
                      placeholder="e.g. 28"
                      keyboardType="number-pad"
                      maxLength={3}
                      ink={palette.ink}
                      accent={palette.ink}
                    />
                  </Reveal>
                  <Reveal fromOpacity={1} index={3} delay={140}>
                    <View style={{ marginBottom: 18 }}>
                      <AppText
                        style={{
                          color: alpha(palette.ink, 0.65),
                          fontFamily: fonts.semibold,
                          fontSize: 11,
                          letterSpacing: 1.3,
                          textTransform: 'uppercase',
                          marginBottom: 8,
                        }}
                      >
                        Gender
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        {GENDERS.map((option) => {
                          const selected = gender === option.value;
                          return (
                            <Pressable
                              key={option.value}
                              accessibilityRole="radio"
                              accessibilityState={{ selected }}
                              onPress={() => setGender(option.value)}
                              style={({ pressed }) => ({
                                height: 48,
                                paddingHorizontal: 22,
                                borderRadius: 24,
                                borderWidth: 2,
                                borderBottomWidth: 4,
                                borderColor: selected ? palette.ink : alpha(palette.ink, 0.25),
                                backgroundColor: selected ? palette.ink : alpha(palette.ink, 0.08),
                                justifyContent: 'center',
                                opacity: pressed ? 0.75 : 1,
                              })}
                            >
                              <AppText
                                style={{
                                  color: selected ? palette.bg : palette.ink,
                                  fontFamily: fonts.semibold,
                                  fontSize: 16,
                                }}
                              >
                                {option.label}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </Reveal>
                  <Reveal fromOpacity={1} index={4} delay={180}>
                    <View style={{ flexDirection: 'row', gap: 20 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Height (cm, optional)"
                          value={heightCm}
                          onChangeText={setHeightCm}
                          placeholder="170"
                          keyboardType="decimal-pad"
                          maxLength={5}
                          ink={palette.ink}
                          accent={palette.ink}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Weight (kg, optional)"
                          value={weightKg}
                          onChangeText={setWeightKg}
                          placeholder="65"
                          keyboardType="decimal-pad"
                          maxLength={5}
                          ink={palette.ink}
                          accent={palette.ink}
                        />
                      </View>
                    </View>
                  </Reveal>
                  <Reveal fromOpacity={1} index={5} delay={220}>
                    <AppText
                      style={{
                        color: alpha(palette.ink, 0.65),
                        fontFamily: fonts.regular,
                        fontSize: 13,
                        lineHeight: 19,
                      }}
                    >
                      Height and weight sharpen your calorie and protein targets. You can add them
                      later in Profile.
                    </AppText>
                  </Reveal>
                </View>
              ) : null}

              {step === 3 ? (
                <View>
                  <Reveal fromOpacity={1} index={0}>
                    <AppText
                      style={{
                        color: palette.ink,
                        fontFamily: fonts.black,
                        fontSize: 46,
                        lineHeight: 47,
                        letterSpacing: -2,
                      }}
                    >
                      Your focus
                    </AppText>
                    <AppText
                      style={{
                        color: alpha(palette.ink, 0.65),
                        fontFamily: fonts.medium,
                        fontSize: 15,
                        marginTop: 6,
                      }}
                    >
                      Choose where to start.
                    </AppText>
                  </Reveal>
                  <View style={{ height: 24 }} />
                  {FOCUS.map((option, index) => {
                    const selected = focus === option.value;
                    return (
                      <Reveal fromOpacity={1} key={option.value} index={index + 1} delay={70}>
                        <Pressable
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          onPress={() => chooseFocus(option.value)}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 14,
                            minHeight: 72,
                            paddingHorizontal: 16,
                            paddingVertical: 12,
                            borderRadius: 22,
                            borderWidth: 2,
                            borderBottomWidth: 5,
                            borderColor: selected ? palette.ink : alpha(palette.ink, 0.22),
                            backgroundColor: selected ? palette.ink : alpha(palette.ink, 0.07),
                            marginBottom: 12,
                            opacity: pressed ? 0.82 : 1,
                          })}
                        >
                          <AppText
                            style={{
                              width: 52,
                              color: selected ? palette.bg : palette.ink,
                              fontFamily: fonts.black,
                              fontSize: 32,
                              lineHeight: 32,
                              letterSpacing: -1.4,
                            }}
                          >
                            {option.number}
                          </AppText>
                          <View style={{ flex: 1 }}>
                            <AppText
                              style={{
                                color: selected ? palette.bg : palette.ink,
                                fontFamily: fonts.semibold,
                                fontSize: 17,
                              }}
                            >
                              {option.label}
                            </AppText>
                            <AppText
                              style={{
                                color: selected
                                  ? alpha(palette.bg, 0.72)
                                  : alpha(palette.ink, 0.65),
                                fontFamily: fonts.regular,
                                fontSize: 14,
                              }}
                            >
                              {option.caption}
                            </AppText>
                          </View>
                          <View
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 14,
                              backgroundColor: selected ? palette.bg : 'transparent',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transform: [{ scale: selected ? 1 : 0 }],
                            }}
                          >
                            <Icon name="check" size={15} color={palette.ink} />
                          </View>
                        </Pressable>
                      </Reveal>
                    );
                  })}
                  <Reveal fromOpacity={1} index={4} delay={140}>
                    <AppText
                      style={{
                        color: alpha(palette.ink, 0.65),
                        fontFamily: fonts.semibold,
                        fontSize: 11,
                        letterSpacing: 1.3,
                        textTransform: 'uppercase',
                        marginTop: 8,
                        marginBottom: 4,
                      }}
                    >
                      A goal, in your own words (optional)
                    </AppText>
                    <TextInput
                      value={goal}
                      onChangeText={setGoal}
                      placeholder="e.g. Sleep seven hours and save 200 a month"
                      placeholderTextColor={alpha(palette.ink, 0.4)}
                      multiline
                      maxLength={200}
                      style={{
                        minHeight: 66,
                        color: palette.ink,
                        fontFamily: fonts.medium,
                        fontSize: 18,
                        borderBottomWidth: 2,
                        borderBottomColor: alpha(palette.ink, 0.3),
                        paddingTop: 8,
                        paddingBottom: 10,
                        textAlignVertical: 'top',
                      }}
                    />
                  </Reveal>
                </View>
              ) : null}
            </ScrollView>

            {error ? (
              <AppText
                style={{
                  color: palette.ink,
                  fontFamily: fonts.medium,
                  fontSize: 13,
                  lineHeight: 18,
                  paddingHorizontal: 22,
                  paddingBottom: 4,
                }}
              >
                {error}
              </AppText>
            ) : null}

            {step === 1 ? (
              <AppText
                style={{
                  color: alpha(palette.ink, 0.7),
                  fontFamily: fonts.regular,
                  fontSize: 12,
                  lineHeight: 17,
                  paddingHorizontal: 22,
                  paddingBottom: 2,
                }}
              >
                We start you on sensible defaults for sleep, movement and money — change any of
                them later in Targets.
              </AppText>
            ) : null}

            <FlowFooter
              ink={palette.ink}
              accent={palette.bg}
              label={step === 1 ? 'Get started' : setupOnly || step === 3 ? 'Finish' : 'Continue'}
              disabled={!canContinue || wiping}
              busy={saving}
              onPress={step === 1 ? () => go(2) : next}
              onBack={
                step > 1 && !setupOnly ? (event) => go((step - 1) as Step) : undefined
              }
              // A signed-in account with no profile is sent straight back here,
              // so leaving is offered on the pre-account intro only. The intro
              // itself is the answer to "do you want this?", so it is never a
              // dead end either: its door is the labelled primary action.
              onSkip={
                setupOnly || step === 1
                  ? undefined
                  : () => {
                      // Skipping is not finishing: nothing is saved, the next
                      // launch starts at sign-in, and the account's own setup
                      // step picks the flow back up from step 2.
                      void markOnboardingSeen().finally(() => router.replace('/sign-in'));
                    }
              }
            />
          </View>
        </KeyboardAvoidingView>
      </View>

      {phase === 'done' ? (
        <Animated.View
          style={[
            {
              opacity: doneOpacity,
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              zIndex: 60,
              backgroundColor: BLACK,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 30,
            },
          ]}
        >
          <CompletionRings size={220} colors={[LIME, AMBER, BLUE]} />
          <AppText
            style={{
              color: '#F4F4F2',
              fontFamily: fonts.black,
              fontSize: 38,
              lineHeight: 41,
              letterSpacing: -1.6,
              textAlign: 'center',
              marginTop: 26,
            }}
          >
            {firstName.trim() ? `You’re all set, ${firstName.trim()}` : 'You’re all set'}
          </AppText>
          <AppText
            style={{
              color: '#A3A3A0',
              fontFamily: fonts.regular,
              fontSize: 15,
              textAlign: 'center',
              marginTop: 8,
              marginBottom: 26,
            }}
          >
            Your three rings are ready.
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/sign-up')}
            style={({ pressed }) => ({
              width: '100%',
              maxWidth: 300,
              height: 62,
              borderRadius: 31,
              backgroundColor: LIME,
              borderBottomWidth: 5,
              borderBottomColor: '#8FAE22',
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ translateY: pressed ? 3 : 0 }],
            })}
          >
            <AppText style={{ color: '#17220A', fontFamily: fonts.black, fontSize: 18 }}>
              Create account
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={replay}
            hitSlop={10}
            style={{ minHeight: 40, justifyContent: 'center', marginTop: 4 }}
          >
            <AppText
              style={{
                color: '#7E7E82',
                fontFamily: fonts.medium,
                fontSize: 13,
                textDecorationLine: 'underline',
              }}
            >
              Replay intro
            </AppText>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * The one forward door on a flow step: a full-width primary action plus an
 * optional "Skip for now" link, pinned outside the scrolling content and above
 * the system navigation bar, so the way out is never scrolled away.
 */
export interface FlowFooterProps {
  /** The single forward action; the label is the promise it keeps. */
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  /** Leaving without finishing is offered only where it can be honoured. */
  onSkip?: () => void;
  skipLabel?: string;
  disabled?: boolean;
  busy?: boolean;
  onBack?: (event: GestureResponderEvent) => void;
  /** The step's own ink, with the surface it is drawn on. */
  ink: string;
  accent: string;
}

export const FlowFooter = ({
  label,
  onPress,
  onSkip,
  skipLabel = 'Skip for now',
  disabled = false,
  busy = false,
  onBack,
  ink,
  accent,
}: FlowFooterProps) => {
  // insets.bottom is the navigation bar on edge-to-edge Android and the home
  // indicator on iOS; the button sits above it, never on top of it.
  const insets = useSafeAreaInsets();
  const blocked = disabled || busy;

  return (
    <View
      style={{
        paddingHorizontal: 22,
        paddingTop: 12,
        paddingBottom: Math.max(insets.bottom + 12, 24),
        zIndex: 2,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {onBack ? <BackPill ink={ink} onPress={onBack} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: blocked }}
          disabled={blocked}
          onPress={onPress}
          style={({ pressed }) => ({
            flex: 1,
            height: 62,
            borderRadius: 31,
            borderBottomWidth: 5,
            borderBottomColor: alpha(ink, 0.78),
            backgroundColor: disabled ? alpha(ink, 0.12) : ink,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed && !blocked ? 0.86 : 1,
            transform: [{ translateY: pressed && !blocked ? 3 : 0 }],
          })}
        >
          {busy ? (
            <ActivityIndicator color={accent} />
          ) : (
            <AppText
              style={{
                color: disabled ? alpha(ink, 0.4) : accent,
                fontFamily: fonts.black,
                fontSize: 18,
                letterSpacing: -0.2,
              }}
            >
              {label}
            </AppText>
          )}
        </Pressable>
      </View>
      {onSkip ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={skipLabel}
          onPress={onSkip}
          hitSlop={10}
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppText
            style={{
              color: alpha(ink, 0.7),
              fontFamily: fonts.medium,
              fontSize: 14,
              textDecorationLine: 'underline',
            }}
          >
            {skipLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
};
