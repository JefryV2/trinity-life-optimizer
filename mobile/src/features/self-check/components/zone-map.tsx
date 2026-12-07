import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { space, useTheme } from '@/theme';

import type { Side } from '../types';

const LEFT_POINTS = [
  { x: 98, y: 66 },
  { x: 92, y: 112 },
  { x: 128, y: 72 },
  { x: 126, y: 116 },
  { x: 70, y: 88 },
];

export const ZoneMap = ({
  side,
  zones,
  zoneIndex,
}: {
  side: Side | null;
  zones: string[];
  zoneIndex: number;
}) => {
  const { colors } = useTheme();
  const activeSide = side ?? 'left';
  const points = LEFT_POINTS.map((point) =>
    activeSide === 'left' ? point : { x: 320 - point.x, y: point.y },
  );
  const current = zones[zoneIndex] ?? null;

  return (
    <View style={{ gap: space.sm, alignItems: 'center' }}>
      <Svg width="100%" height={170} viewBox="0 0 320 190">
        <Path
          d="M112 18 C88 24 72 44 68 70 L60 120 C58 146 74 166 96 174 L224 174 C246 166 262 146 260 120 L252 70 C248 44 232 24 208 18 C188 28 132 28 112 18 Z"
          fill={colors.surfaceSunken}
          stroke={colors.border}
          strokeWidth={1}
        />
        <Ellipse
          cx={112}
          cy={96}
          rx={40}
          ry={48}
          fill="none"
          stroke={colors.border}
          strokeWidth={1}
        />
        <Ellipse
          cx={208}
          cy={96}
          rx={40}
          ry={48}
          fill="none"
          stroke={colors.border}
          strokeWidth={1}
        />
        {points.map((point, index) => {
          const active = index === zoneIndex;
          return (
            <Circle
              key={index}
              cx={point.x}
              cy={point.y}
              r={active ? 14 : 7}
              fill={active ? colors.primary : colors.surfaceAlt}
              fillOpacity={active ? 0.22 : 1}
              stroke={active ? colors.primary : colors.border}
              strokeWidth={active ? 2 : 1}
            />
          );
        })}
        {points.map((point, index) => {
          const active = index === zoneIndex;
          return (
            <Circle
              key={`dot-${index}`}
              cx={point.x}
              cy={point.y}
              r={active ? 4 : 3}
              fill={active ? colors.primary : colors.textTertiary}
            />
          );
        })}
      </Svg>
      {current ? (
        <AppText variant="footnote" tone="primary">
          {`Now: ${current}`}
        </AppText>
      ) : null}
    </View>
  );
};