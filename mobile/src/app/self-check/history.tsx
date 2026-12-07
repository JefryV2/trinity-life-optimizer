import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { EmptyState, LoadingState } from '@/components/ui/states';
import { triageFindings } from '@/features/self-check/catalog';
import { deleteSession, loadSessions } from '@/features/self-check/storage';
import type { SelfCheckSession } from '@/features/self-check/types';
import { radius, space, useTheme } from '@/theme';

export default function SelfCheckHistoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [sessions, setSessions] = useState<SelfCheckSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<SelfCheckSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setSessions(await loadSessions());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const confirmDelete = (session: SelfCheckSession) => {
    setPending(session);
  };

  const remove = async () => {
    if (!pending || deleting) return;
    setDeleting(true);
    try {
      await deleteSession(pending.id);
      await load();
      setPending(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Past checks" back="/self-check" rule />

      <View style={{ gap: space.lg }}>
        <AppText variant="body" tone="secondary">
          Each check is saved on this phone only. Tap one to review the result or share it with a clinician.
        </AppText>

        {loading ? (
          <LoadingState rows={3} />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon="body"
            title="No checks yet"
            message="Your first guided check takes about six minutes. You can pause or skip any step."
            actionLabel="Start a check"
            onAction={() => router.push('/self-check' as never)}
          />
        ) : (
          <View style={{ gap: space.sm }}>
            {sessions.map((session) => {
              const triage = triageFindings(session.findings, session.baseline ?? []);
              const accent =
                triage.level === 'urgent'
                  ? colors.danger
                  : triage.level === 'routine'
                    ? colors.primary
                    : colors.warning;
              return (
                <Pressable
                  key={session.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Check from ${new Date(session.completedAt).toLocaleDateString()}`}
                  onPress={() =>
                    router.push({
                      pathname: '/self-check/summary',
                      params: { id: session.id },
                    } as never)
                  }
                  onLongPress={() => confirmDelete(session)}
                  accessibilityActions={[{ name: 'delete', label: 'Delete this check' }]}
                  onAccessibilityAction={(event) => {
                    if (event.nativeEvent.actionName === 'delete') confirmDelete(session);
                  }}
                  style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
                >
                  <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: radius.pill,
                        backgroundColor: colors.surfaceSunken,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="calendar" size={18} color={accent} />
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <AppText variant="callout" weight="semibold">
                        {new Date(session.completedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </AppText>
                      <AppText variant="footnote" tone="tertiary">
                        {triage.title}
                      </AppText>
                    </View>
                    <Icon name="chevron" size={17} color={colors.textTertiary} />
                  </Panel>
                </Pressable>
              );
            })}
          </View>
        )}

        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          Long-press a check to delete it. Checks are stored in this app's private storage and never
          uploaded. They are not separately encrypted, so your device lock is the protection.
        </AppText>

        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          Sharing with a nurse or clinician from inside the app will be added later. For now, use Share with a
          clinician on a result.
        </AppText>
      </View>

      <ConfirmDialog
        visible={Boolean(pending)}
        title="Delete this check?"
        message="This removes the check and its findings from this phone. It cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={() => void remove()}
        onCancel={() => {
          if (!deleting) setPending(null);
        }}
      />
    </Screen>
  );
}