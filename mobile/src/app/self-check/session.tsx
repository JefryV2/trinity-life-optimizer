import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Progress } from '@/components/ui/progress';
import { Screen } from '@/components/ui/screen';
import { CameraCoach } from '@/features/self-check/components/camera-coach';
import { ZoneMap } from '@/features/self-check/components/zone-map';
import { SELF_CHECK_STEPS } from '@/features/self-check/steps';
import type { CameraCoachStatus } from '@/features/self-check/types';
import { space, useTheme } from '@/theme';

const formatTime = (seconds: number): string => {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
};

export default function SelfCheckSessionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ startedAt?: string; camera?: string; periodEnd?: string }>();
  const [stepIndex, setStepIndex] = useState(0);
  const [zoneIndex, setZoneIndex] = useState(0);
  const [remaining, setRemaining] = useState(SELF_CHECK_STEPS[0].seconds);
  const [paused, setPaused] = useState(false);
  const [cameraOn] = useState(params.camera !== '0');
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const [status, setStatus] = useState<CameraCoachStatus | null>(null);
  const [corrections, setCorrections] = useState(0);
  const completed = useRef<string[]>([]);
  const lastHaptic = useRef(0);
  const startedAt = params.startedAt ?? new Date().toISOString();

  const step = SELF_CHECK_STEPS[stepIndex];
  const hasZones = step.zones.length > 0;
  const duration = hasZones ? step.zoneSeconds : step.seconds;
  const cameraActive = cameraOn && step.camera && !cameraUnavailable && appActive;

  const finish = useCallback(() => {
    router.replace({
      pathname: '/self-check/findings',
      params: {
        startedAt,
        camera: cameraOn && !cameraUnavailable && status !== null ? '1' : '0',
        corrections: String(corrections),
        steps: completed.current.join(','),
        periodEnd: params.periodEnd ?? '',
      },
    } as never);
  }, [cameraOn, cameraUnavailable, corrections, params.periodEnd, router, startedAt, status]);

  const advance = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    if (hasZones && zoneIndex < step.zones.length - 1) {
      setZoneIndex((value) => value + 1);
      setRemaining(step.zoneSeconds);
      return;
    }
    if (!completed.current.includes(step.id)) completed.current.push(step.id);
    if (stepIndex < SELF_CHECK_STEPS.length - 1) {
      const next = SELF_CHECK_STEPS[stepIndex + 1];
      setStepIndex((value) => value + 1);
      setZoneIndex(0);
      setRemaining(next.zones.length > 0 ? next.zoneSeconds : next.seconds);
      return;
    }
    finish();
  }, [finish, hasZones, step, stepIndex, zoneIndex]);

  const skipStep = useCallback(() => {
    if (stepIndex < SELF_CHECK_STEPS.length - 1) {
      const next = SELF_CHECK_STEPS[stepIndex + 1];
      setStepIndex((value) => value + 1);
      setZoneIndex(0);
      setRemaining(next.zones.length > 0 ? next.zoneSeconds : next.seconds);
      return;
    }
    finish();
  }, [finish, stepIndex]);

  useEffect(() => {
    if (paused) return;
    if (remaining <= 0) {
      advance();
      return;
    }
    const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [advance, paused, remaining]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
      if (state !== 'active') setPaused(true);
    });
    return () => subscription.remove();
  }, []);

  const handleCorrection = useCallback((message: string) => {
    setCorrections((value) => value + 1);
    const now = Date.now();
    if (now - lastHaptic.current > 2500) {
      lastHaptic.current = now;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => undefined,
      );
      setStatus((current) => (current ? { ...current, message } : current));
    }
  }, []);

  const progress =
    ((stepIndex + (hasZones ? zoneIndex / step.zones.length : 0)) / SELF_CHECK_STEPS.length) * 100;
  const nextLabel =
    stepIndex === SELF_CHECK_STEPS.length - 1 && (!hasZones || zoneIndex === step.zones.length - 1)
      ? 'Log findings'
      : hasZones && zoneIndex < step.zones.length - 1
        ? 'Next area'
        : 'Next step';

  return (
    <Screen
      footer={
        <Panel style={{ gap: space.sm }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <AppText variant="caption" tone="tertiary">
              {paused
                ? 'Paused — take your time'
                : hasZones
                  ? 'Time in this area'
                  : 'Time for this step'}
            </AppText>
            <AppText variant="callout" weight="semibold" style={{ color: colors.primary }}>
              {formatTime(remaining)}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button
              label={paused ? 'Resume' : 'Pause'}
              variant="secondary"
              onPress={() => setPaused((value) => !value)}
            />
            <View style={{ flex: 1 }}>
              <Button label={nextLabel} onPress={advance} />
            </View>
          </View>
        </Panel>
      }
    >
      <PageHeader title="Your check" back="/self-check" rule />

      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="caption" tone="tertiary">
              {`Step ${stepIndex + 1} of ${SELF_CHECK_STEPS.length}`}
            </AppText>
            <AppText variant="caption" tone="tertiary">
              {formatTime(remaining)}
            </AppText>
          </View>
          <Progress value={progress} />
        </View>

        <View style={{ gap: space.xs }}>
          <AppText variant="headline">{step.title}</AppText>
          <AppText variant="callout" tone="secondary">
            {step.subtitle}
          </AppText>
        </View>

        <Panel style={{ gap: space.sm }}>
          <AppText variant="body" tone="secondary">
            {step.instruction}
          </AppText>
          {hasZones ? (
            <AppText variant="footnote" tone="tertiary">
              {`Area ${zoneIndex + 1} of ${step.zones.length} · about ${step.zoneSeconds} seconds each`}
            </AppText>
          ) : null}
        </Panel>

        {cameraActive ? (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Icon name="video" size={16} color={colors.primary} />
              <AppText variant="footnote" tone="primary">
                On-device technique check
              </AppText>
              <AppText variant="footnote" tone="tertiary" style={{ flex: 1, textAlign: 'right' }}>
                no frames stored
              </AppText>
            </View>
            <CameraCoach
              onStatus={setStatus}
              onCorrection={handleCorrection}
              onSkip={() => {
                setCameraUnavailable(true);
                setStatus(null);
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Turn the camera off"
              onPress={() => {
                setCameraUnavailable(true);
                setStatus(null);
              }}
              style={{ alignSelf: 'flex-end', paddingVertical: space.xs }}
            >
              <AppText variant="footnote" tone="tertiary">
                Turn camera off
              </AppText>
            </Pressable>
          </View>
        ) : step.camera && !cameraOn ? (
          <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Icon name="video" size={20} color={colors.textTertiary} />
            <AppText variant="footnote" tone="tertiary" style={{ flex: 1 }}>
              Camera is off. Follow the timer and the area guide.
            </AppText>
          </Panel>
        ) : step.camera && cameraUnavailable ? (
          <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Icon name="check" size={20} color={colors.primary} />
            <AppText variant="footnote" tone="tertiary" style={{ flex: 1 }}>
              Continuing without the camera. The timer and area map still guide the check.
            </AppText>
          </Panel>
        ) : null}

        {hasZones ? (
          <Panel style={{ gap: space.sm }}>
            <ZoneMap side={step.side} zones={step.zones} zoneIndex={zoneIndex} />
          </Panel>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip this step"
          onPress={skipStep}
          style={{ alignSelf: 'center', paddingVertical: space.sm }}
        >
          <AppText variant="footnote" tone="tertiary">
            Skip this step
          </AppText>
        </Pressable>

        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          Stop at any time. If you find something that worries you, book a clinician; do not wait for the
          next monthly check.
        </AppText>
      </View>
    </Screen>
  );
}