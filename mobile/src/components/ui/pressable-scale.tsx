import type { ReactNode } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { motion } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** How far the control sinks while held. */
  scaleTo?: number;
  /** How much it dims while held; set to 1 to keep the surface opaque. */
  opacityTo?: number;
  /** Dimming that stays on while the control is disabled. */
  disabledOpacity?: number;
}

/**
 * The shared touch response. Every primary control uses the same short spring
 * so a button, a segment and a back affordance feel like one product.
 */
export const PressableScale = ({
  children,
  style,
  scaleTo = motion.press.scale,
  opacityTo = motion.press.opacity,
  disabledOpacity = 1,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: PressableScaleProps) => {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  const animate = (to: number) => {
    progress.value = reduced ? to : withSpring(to, motion.spring.press);
  };

  const feedback = useAnimatedStyle(() => ({
    opacity: (disabled ? disabledOpacity : 1) * (1 - (1 - opacityTo) * progress.value),
    transform: [{ scale: 1 - (1 - scaleTo) * progress.value }],
  }));

  const handlePressIn = (event: GestureResponderEvent) => {
    animate(1);
    onPressIn?.(event);
  };
  const handlePressOut = (event: GestureResponderEvent) => {
    animate(0);
    onPressOut?.(event);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, feedback]}
    >
      {children}
    </AnimatedPressable>
  );
};