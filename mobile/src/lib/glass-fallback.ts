import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { usePowerState } from 'react-native-device-info';

/**
 * Blur is the expensive part of the glass, so the OS gets to ask us to skip
 * it. iOS exposes Reduce Transparency, and both platforms expose a low-power
 * state while battery saver is on. In either case the surface becomes a
 * near-solid dark panel with the same rim, border and shadow.
 */
export const useGlassFallback = () => {
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const powerState = usePowerState();

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let mounted = true;

    void AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (mounted) setReduceTransparency(enabled);
      })
      .catch(() => {
        // Not every iOS build reports the setting; opaque glass still works.
      });

    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      setReduceTransparency,
    );

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceTransparency || Boolean(powerState.lowPowerMode);
};
