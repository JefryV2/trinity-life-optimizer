import { useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { radius, space, useTheme } from '@/theme';

import { HAND_COACH_HTML } from '../hand-coach-html';
import type { CameraCoachStatus, CoachMessage } from '../types';

const READY_TIMEOUT_MS = 30_000;

/**
 * The raw camera feed stays inside the WebView. React Native only receives
 * hand-shape signals, never pixels, and nothing is written to disk.
 */
export const CameraCoach = ({
  onStatus,
  onCorrection,
  onSkip,
}: {
  onStatus: (status: CameraCoachStatus) => void;
  onCorrection: (message: string) => void;
  onSkip: () => void;
}) => {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const asked = useRef(false);
  const lastCorrection = useRef('');
  const lastAnnounce = useRef({ message: '', at: 0 });

  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void requestPermission().catch(() => undefined);
  }, [permission, requestPermission]);

  useEffect(() => {
    if (ready || error) return;
    const timer = setTimeout(() => {
      setError('The technique check did not start. You can continue with the timer.');
    }, READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [error, ready]);

  const handleMessage = (event: { nativeEvent: { data: string } }) => {
    let message: CoachMessage;
    try {
      message = JSON.parse(event.nativeEvent.data) as CoachMessage;
    } catch {
      return;
    }
    if (message.type === 'ready') {
      setReady(true);
      return;
    }
    if (message.type === 'error') {
      setError(message.message);
      return;
    }
    if (message.type === 'status') {
      setReady(true);
      onStatus(message.status);
      if (message.status.message !== lastCorrection.current) {
        lastCorrection.current = message.status.message;
        const now = Date.now();
        if (now - lastAnnounce.current.at > 4000 && message.status.message !== lastAnnounce.current.message) {
          lastAnnounce.current = { message: message.status.message, at: now };
          AccessibilityInfo.announceForAccessibility(message.status.message);
        }
        if (
          message.status.fist ||
          message.status.palm ||
          message.status.spread ||
          message.status.still ||
          !message.status.present
        ) {
          onCorrection(message.status.message);
        }
      }
    }
  };

  if (error) {
    return (
      <Panel style={{ gap: space.md, alignItems: 'center', paddingVertical: space.xl }}>
        <AppText variant="headline">Camera check unavailable</AppText>
        <AppText variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>
          {error}
        </AppText>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {permission?.granted ? (
            <Button
              label="Try again"
              size="small"
              onPress={() => {
                setError(null);
                setReady(false);
                setAttempt((value) => value + 1);
              }}
            />
          ) : null}
          <Button label="Continue guided" variant="secondary" size="small" onPress={onSkip} />
          {permission && !permission.granted ? (
            <Button
              label="Open settings"
              variant="ghost"
              size="small"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </View>
      </Panel>
    );
  }

  if (!permission) {
    return (
      <Panel style={{ height: 220, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </Panel>
    );
  }

  if (!permission.granted) {
    return (
      <Panel style={{ gap: space.md, alignItems: 'center', paddingVertical: space.xl }}>
        <AppText variant="headline">Camera permission needed</AppText>
        <AppText variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>
          The camera is optional. Allow it to check your hand technique, or continue with the timer.
        </AppText>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {permission.canAskAgain ? (
            <Button
              label="Allow camera"
              size="small"
              onPress={() => void requestPermission().catch(() => undefined)}
            />
          ) : (
            <Button label="Open settings" size="small" onPress={() => void Linking.openSettings()} />
          )}
          <Button label="Continue guided" variant="secondary" size="small" onPress={onSkip} />
        </View>
      </Panel>
    );
  }

  return (
    <View
      style={{
        height: 240,
        borderRadius: radius.group,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <WebView
        key={attempt}
        source={{ html: HAND_COACH_HTML, baseUrl: 'https://localhost' }}
        onMessage={handleMessage}
        onError={() => setError('The camera view could not load. Continue with the timer.')}
        onHttpError={() => setError('The camera view could not load. Continue with the timer.')}
        style={{ flex: 1, backgroundColor: colors.background }}
        containerStyle={{ flex: 1, backgroundColor: colors.background }}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        mediaCapturePermissionGrantType="grant"
        androidLayerType="hardware"
        setSupportMultipleWindows={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        applicationNameForUserAgent="Auxo/1.0"
        userAgent="Auxo/1.0 (personal health app)"
      />
      {!ready ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: space.lg,
            alignItems: 'center',
            gap: space.sm,
          }}
        >
          <ActivityIndicator color={colors.primary} />
          <AppText variant="footnote" tone="secondary">
            Starting on-device camera…
          </AppText>
        </View>
      ) : null}
    </View>
  );
};