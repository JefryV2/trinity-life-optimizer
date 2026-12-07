import { LiquidGlassView, type LiquidGlassShape } from 'react-native-liquid-glassmorphism';
import {
  StyleSheet,
  View,
  type ColorValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { ReactNode } from 'react';

import { radius, useTheme } from '@/theme';

type GlassSurfaceProps = {
  children?: ReactNode;
  /** Match the element’s own radius so the surface follows the touch target. */
  corner?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  shadow?: boolean;
  /** Stretch the clipped body to its parent, as the dock does. */
  fill?: boolean;
  /** Native material tuned for the dock or for a floating menu. */
  preset?: 'floatingTabBar' | 'cardOverMedia';
  /** Frosted `regular` reads as glass; `clear` stays crisp for chrome. */
  variant?: 'regular' | 'clear';
  /** Deeper smoked tint for text-heavy menus. */
  tint?: ColorValue;
  /** Set a backdrop blur; zero keeps the dock pin-sharp. */
  blurRadius?: number;
  /** Android's adaptive veil behind foreground labels. */
  legibilityFloor?: number;
  /** Flat scrim above the backdrop, below the children. */
  dim?: number;
  /** Android: dial the edge-refraction lens strength up (~1.35x). */
  refraction?: boolean;
  /** Android: liquid volume - 0 is a flat pane, 1 the native default. */
  thickness?: number;
  /** Android: index of refraction. 1.5 is window glass. */
  ior?: number;
  /** Android: centre magnification of the backdrop. 1 samples 1:1. */
  magnification?: number;
  /** Android: strength of the mirrored rim echo, 0-1. */
  edgeReflectionStrength?: number;
  /** Optional native silhouette; used for a broader liquid lens. */
  shape?: LiquidGlassShape;
};

/**
 * Native liquid glass used by the app chrome. The OS / AGSL shader supplies
 * the refraction, rim and specular; the tint only deepens the black glass.
 */
export const GlassSurface = ({
  children,
  corner = radius.group,
  style,
  contentStyle,
  shadow = true,
  fill = false,
  preset = 'cardOverMedia',
  variant = 'clear',
  tint,
  blurRadius = 0,
  legibilityFloor = 0.5,
  dim = 0.1,
  refraction = true,
  thickness = 0.9,
  ior = 1.5,
  magnification = 1,
  edgeReflectionStrength = 0.9,
  shape,
}: GlassSurfaceProps) => {
  const { colors } = useTheme();
  return (
    <View
      style={[
        shadow && { ...styles.shadow, shadowColor: colors.background },
        { borderRadius: corner },
        style,
      ]}
    >
      <LiquidGlassView
        preset={preset}
        variant={variant}
        tintColor={tint ?? colors.glassTint}
        borderRadius={corner}
        blurRadius={blurRadius}
        refraction={refraction}
        thickness={thickness}
        ior={ior}
        magnification={magnification}
        edgeReflectionStrength={edgeReflectionStrength}
        shape={shape}
        legibilityFloor={legibilityFloor}
        dim={dim}
        accessibilityMode="auto"
        style={fill && styles.fill}
      >
        <View style={[styles.content, fill && styles.fill, contentStyle]}>{children}</View>
      </LiquidGlassView>
    </View>
  );
};

const styles = StyleSheet.create({
  shadow: {
    shadowOpacity: 0.55,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 18,
  },
  fill: {
    flex: 1,
  },
  content: {
    position: 'relative',
  },
});