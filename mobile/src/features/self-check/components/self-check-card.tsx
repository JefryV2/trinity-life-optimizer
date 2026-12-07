import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { Panel } from '@/components/ui/panel';
import { radius, space, useTheme } from '@/theme';

import { loadSessions } from '../storage';

const formatLast = (iso: string): string => {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Your first check is waiting';
  return `Last check ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
};

export const SelfCheckCard = () => {
  const { colors } = useTheme();
  const router = useRouter();
  const [subtitle, setSubtitle] = useState('A 6-minute guided check · monthly');

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadSessions()
        .then((sessions) => {
          if (!alive) return;
          setSubtitle(
            sessions[0]
              ? formatLast(sessions[0].completedAt)
              : 'A 6-minute guided check · monthly',
          );
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, []),
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open breast self-check"
      onPress={() => router.push('/self-check' as never)}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: radius.inner,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="body" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="callout" weight="bold">
            Breast check
          </AppText>
          <AppText variant="footnote" tone="tertiary">
            {subtitle}
          </AppText>
        </View>
        <Icon name="chevron" size={18} color={colors.textTertiary} />
      </Panel>
    </Pressable>
  );
};