import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chips } from '@/components/ui/chips';
import { DetailHeader } from '@/components/ui/detail-header';
import { Icon } from '@/components/ui/icon';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { toast } from '@/components/ui/toast';
import { DiningFoodSheet } from '@/features/dining/components/food-add-sheet';
import {
  adjustEaten,
  applyEatenShare,
  comparePlates,
  lineFromFood,
  mealNameFor,
  totalsForLines,
  type DiningLine,
} from '@/features/dining/compare';
import { DINING_MEALS } from '@/features/dining/meal';
import { discardPhoto } from '@/features/dining/photos';
import { cancelDiningReminder } from '@/features/dining/reminder';
import {
  clearDiningPending,
  loadDiningPending,
  type DiningPending,
} from '@/features/dining/storage';
import {
  analyseMealPhoto,
  MealVisionError,
  mealVisionConfigured,
  type MealVisionItem,
} from '@/features/health/meal-vision';
import { useHealth } from '@/features/health/use-health';
import { formatNumber } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';

const SHARES = [
  { value: '0', label: 'None' },
  { value: '25', label: '25%' },
  { value: '50', label: 'Half' },
  { value: '75', label: '75%' },
  { value: '100', label: 'All' },
];

const round1 = (value: number) => Math.round(value * 10) / 10;

const beforeOnly = (pending: DiningPending): DiningLine[] =>
  comparePlates(pending.before, []).map((line) => ({
    ...line,
    afterGrams: null,
    eatenGrams: 0,
  }));

export default function DiningAfterScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { addFood } = useHealth();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);

  const [pending, setPending] = useState<DiningPending | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<'camera' | 'review'>('camera');
  const [photo, setPhoto] = useState<string | null>(null);
  const [lines, setLines] = useState<DiningLine[]>([]);
  const [afterRead, setAfterRead] = useState(false);
  const [needsShare, setNeedsShare] = useState(false);
  const [share, setShare] = useState<number | null>(null);
  const [meal, setMeal] = useState('dinner');
  const [name, setName] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => discardPhoto(photo);
  }, [photo]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadDiningPending()
        .then((stored) => {
          if (!active) return;
          setPending(stored);
          if (stored) setMeal(stored.meal);
          setLoaded(true);
        })
        .catch(() => {
          if (active) setLoaded(true);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    if (!pending || pending.before.length > 0) return;
    setPhase('review');
    setError('Add what you ate below.');
  }, [pending]);

  const reviewWithoutRead = (message: string) => {
    if (!pending) return;
    const base = beforeOnly(pending);
    setLines(base);
    setAfterRead(false);
    setNeedsShare(base.length > 0);
    setShare(null);
    setPhase('review');
    setError(message);
  };

  const take = async () => {
    if (!camera.current || analyzing || !pending) return;
    setError(null);
    setPhoto(null);
    setLines([]);
    setAfterRead(false);
    setNeedsShare(false);
    setShare(null);
    setAnalyzing(true);
    try {
      const shot = await camera.current.takePictureAsync({ quality: 0.6, exif: false });
      if (!shot?.uri) throw new Error('Could not take the photo.');
      setPhoto(shot.uri);
      const result = await analyseMealPhoto(shot.uri);
      const compared = comparePlates(pending.before, result.items);
      setLines(compared);
      setAfterRead(true);
      setNeedsShare(false);
      setShare(null);
      setPhase('review');
      if (pending.before.length === 0) {
        setError('There was no before-plate read, so I cannot compare. Add what you ate below.');
      } else if (result.items.length === 0) {
        setError('Nothing was left on the plate, so the whole portion is counted. Adjust if that is wrong.');
      }
    } catch (caught) {
      const message =
        caught instanceof MealVisionError
          ? caught.message
          : caught instanceof Error
            ? caught.message
            : 'I could not read the after plate. Set how much you ate.';
      reviewWithoutRead(message);
    } finally {
      setAnalyzing(false);
    }
  };

  const chooseShare = (value: string) => {
    const fraction = Number(value) / 100;
    if (!Number.isFinite(fraction)) return;
    setShare(fraction);
    setLines((current) => applyEatenShare(current, fraction));
  };

  const adjust = (id: string, delta: number) => {
    setLines((current) =>
      current.map((line) =>
        line.id === id ? adjustEaten(line, line.eatenGrams + delta) : line,
      ),
    );
  };

  const addItem = (item: MealVisionItem) => {
    const line = lineFromFood(item);
    setLines((current) => [
      ...current,
      needsShare && share !== null
        ? applyEatenShare([line], share)[0]
        : line,
    ]);
    setError(null);
  };

  const retake = () => {
    discardPhoto(photo);
    setPhoto(null);
    setLines([]);
    setAfterRead(false);
    setNeedsShare(false);
    setShare(null);
    setPhase('camera');
    setError(null);
  };

  const save = async () => {
    if (!pending || saving) return;
    const eaten = lines.filter((line) => line.eatenGrams > 0);
    if (eaten.length === 0) {
      setError('Set at least one item you ate before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const totals = totalsForLines(eaten);
      await addFood.mutateAsync({
        name: name.trim() || mealNameFor(eaten),
        meal,
        calories: Math.round(totals.calories),
        protein: round1(totals.protein),
        carbs: round1(totals.carbs),
        fat: round1(totals.fat),
        fiber: round1(totals.fiber),
        sugar: round1(totals.sugar),
        sodium: Math.round(totals.sodium),
        occurredAt: pending.startedAt,
        notes:
          afterRead && pending.before.length > 0
            ? 'Dining out estimate. Compared the plate before and after.'
            : 'Dining out estimate. Set the amount eaten after the meal.',
        components: eaten.map((line) => ({
          name: line.name,
          grams: line.eatenGrams,
          per100: line.per100,
        })),
      });
      await cancelDiningReminder();
      await clearDiningPending();
      discardPhoto(photo);
      toast.show('Dining meal added');
      router.replace('/(tabs)/health' as never);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save this meal.');
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg }}>
        <DetailHeader title="Dining out" fallback="/(tabs)/health" />
        <AppText variant="callout" tone="secondary">
          Loading this check…
        </AppText>
      </Screen>
    );
  }

  if (!pending) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
        <DetailHeader title="Dining out" fallback="/(tabs)/health" />
        <Panel style={{ gap: space.md }}>
          <AppText variant="headline">No dining check open</AppText>
          <AppText variant="callout" tone="secondary">
            Start with the plate before you eat, then come back here for the after photo.
          </AppText>
        </Panel>
        <Button label="Start a dining check" onPress={() => router.replace('/dining' as never)} />
      </Screen>
    );
  }

  const totals = totalsForLines(lines.filter((line) => line.eatenGrams > 0));
  const canSave =
    lines.some((line) => line.eatenGrams > 0) && !saving && (!needsShare || share !== null);

  if (phase === 'camera') {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
        <DetailHeader title="Dining out" fallback="/(tabs)/health" />

        <View style={{ gap: space.xs }}>
          <AppText variant="caption" tone="primary">
            STEP 2 OF 2 · AFTER
          </AppText>
          <AppText variant="title">{photo ? 'Reading the plate.' : 'What is left?'}</AppText>
          <AppText variant="callout" tone="secondary">
            {photo
              ? 'Comparing the plate with the start of the meal.'
              : 'Frame the same plate or table. An empty plate is useful too. Keep faces out of frame.'}
          </AppText>
        </View>

        {photo ? (
          <>
            <View style={{ borderRadius: radius.group, overflow: 'hidden' }}>
              <Image source={{ uri: photo }} style={{ width: '100%', height: 300 }} />
            </View>
            {analyzing ? (
              <Panel style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
                <ActivityIndicator color={colors.primary} />
                <AppText variant="footnote" tone="secondary">
                  {mealVisionConfigured
                    ? 'Comparing what is left with the starting plate.'
                    : 'Photo reading is not connected here. Set what you ate yourself.'}
                </AppText>
              </Panel>
            ) : null}
            {!analyzing ? (
              <Button
                label="Set what I ate without a photo"
                variant="secondary"
                onPress={() => reviewWithoutRead('Add what you ate below.')}
              />
            ) : null}
          </>
        ) : (
          <>
            {permission?.granted ? (
              <>
                <View
                  style={{
                    height: 360,
                    borderRadius: radius.group,
                    overflow: 'hidden',
                    backgroundColor: colors.surfaceAlt,
                  }}
                >
                  <CameraView ref={camera} pointerEvents="none" style={{ flex: 1 }} facing="back" />
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 18,
                      right: 18,
                      top: 22,
                      bottom: 22,
                      borderRadius: radius.inner,
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: 'rgba(255,255,255,0.45)',
                    }}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: space.md,
                      left: space.md,
                      borderRadius: radius.pill,
                      backgroundColor: 'rgba(0,0,0,0.55)',
                      paddingHorizontal: space.sm,
                      paddingVertical: 3,
                    }}
                  >
                    <AppText variant="caption" tone="primary">
                      AFTER
                    </AppText>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take after plate photo"
                  onPress={() => void take()}
                  disabled={analyzing}
                  style={({ pressed }) => ({
                    alignSelf: 'center',
                    width: 78,
                    height: 78,
                    borderRadius: radius.pill,
                    borderWidth: 2,
                    borderColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 62,
                      height: 62,
                      borderRadius: radius.pill,
                      backgroundColor: colors.primary,
                    }}
                  />
                </Pressable>
              </>
            ) : (
              <Panel style={{ gap: space.md }}>
                <AppText variant="headline">Camera is off</AppText>
                <AppText variant="callout" tone="secondary">
                  You can enable it, or set what you ate without a photo.
                </AppText>
                {permission?.canAskAgain ? (
                  <Button label="Enable camera" onPress={() => void requestPermission()} />
                ) : (
                  <Button
                    label="Open system settings"
                    variant="secondary"
                    onPress={() => void Linking.openSettings()}
                  />
                )}
              </Panel>
            )}

            <Button
              label="Set what I ate without a photo"
              variant="secondary"
              onPress={() => reviewWithoutRead('Add what you ate below.')}
            />
          </>
        )}

        {error ? (
          <AppText variant="footnote" tone="danger">
            {error}
          </AppText>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
      <DetailHeader title="Dining out" fallback="/(tabs)/health" />

      <View style={{ gap: space.xs }}>
        <AppText variant="caption" tone="primary">
          {afterRead ? 'CHECK THE DIFFERENCE' : 'SET WHAT YOU ATE'}
        </AppText>
        <AppText variant="title">What you ate.</AppText>
        <AppText variant="callout" tone="secondary">
          {afterRead
            ? 'I compared the before and after plates. Adjust anything that looks off.'
            : pending.before.length > 0
              ? 'No after-plate read. Use a share of the plate, or add what you ate.'
              : 'No after-plate read. Add what you ate below.'}
        </AppText>
      </View>

      {error ? (
        <Panel style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
            <Icon name="info" size={18} color={colors.primary} />
            <AppText variant="callout" style={{ flex: 1 }}>
              {error}
            </AppText>
          </View>
        </Panel>
      ) : null}

      {needsShare && lines.length > 0 ? (
        <Panel style={{ gap: space.sm }}>
          <AppText variant="callout">How much of the plate did you eat?</AppText>
          <Chips
            options={SHARES}
            value={share === null ? '' : String(Math.round(share * 100))}
            onChange={chooseShare}
          />
        </Panel>
      ) : null}

      {lines.length === 0 ? (
        <Panel style={{ gap: space.sm }}>
          <AppText variant="callout">Nothing on the plate to compare</AppText>
          <AppText variant="footnote" tone="tertiary">
            Add what you ate below. A rough portion is enough; you can adjust the grams.
          </AppText>
        </Panel>
      ) : (
        <View style={{ gap: space.sm }}>
          {lines.map((line) => (
            <Panel key={line.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="callout">{line.name}</AppText>
                  <AppText variant="footnote" tone="tertiary">
                    {line.manual
                      ? `${formatNumber(line.beforeGrams)} g portion`
                      : line.afterGrams !== null
                        ? `${formatNumber(line.beforeGrams)} g before · ${formatNumber(line.afterGrams)} g left`
                        : `About ${formatNumber(line.beforeGrams)} g on the plate`}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${line.name}`}
                  hitSlop={6}
                  onPress={() => setLines((current) => current.filter((item) => item.id !== line.id))}
                  style={({ pressed }) => ({
                    width: 36,
                    height: 36,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.55 : 1,
                  })}
                >
                  <Icon name="close" size={18} color={colors.textFaint} />
                </Pressable>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: space.md,
                }}
              >
                <Stepper
                  label="Less"
                  icon="minus"
                  onPress={() => adjust(line.id, -10)}
                />
                <View style={{ alignItems: 'center', gap: 1 }}>
                  <AppText variant="numericSm" tone="primary">
                    {formatNumber(line.eatenGrams)} g
                  </AppText>
                  <AppText variant="caption" tone="tertiary">
                    eaten
                  </AppText>
                </View>
                <Stepper
                  label="More"
                  icon="plus"
                  onPress={() => adjust(line.id, 10)}
                />
              </View>
            </Panel>
          ))}
        </View>
      )}

      <Button
        label={afterRead ? 'Add something the camera missed' : 'Add what you ate'}
        variant="secondary"
        onPress={() => setSheetVisible(true)}
      />

      <View style={{ gap: space.sm }}>
        <TextField
          label="Meal name"
          value={name}
          onChangeText={setName}
          placeholder={mealNameFor(lines)}
          maxLength={100}
        />
        <AppText variant="caption" tone="tertiary">
          MEAL
        </AppText>
        <Chips options={DINING_MEALS} value={meal} onChange={setMeal} />
      </View>

      <Panel style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <AppText variant="callout">Estimated total</AppText>
          <AppText variant="headline">{formatNumber(totals.calories)} kcal</AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' }}>
          <AppText variant="footnote" tone="secondary">
            Protein {round1(totals.protein)} g
          </AppText>
          <AppText variant="footnote" tone="secondary">
            Carbs {round1(totals.carbs)} g
          </AppText>
          <AppText variant="footnote" tone="secondary">
            Fat {round1(totals.fat)} g
          </AppText>
        </View>
        <AppText variant="caption" tone="tertiary">
          This is an estimate, not a measurement. Sauces, oil, and shared plates are easy to
          miss.
        </AppText>
      </Panel>

      <Button label="Add to today" loading={saving} disabled={!canSave} onPress={() => void save()} />
      {!canSave && !saving ? (
        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          Set at least one item you ate before saving.
        </AppText>
      ) : null}
      {pending.before.length > 0 ? (
        <Button label="Retake after photo" variant="secondary" onPress={retake} />
      ) : null}

      <DiningFoodSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        onAdd={addItem}
      />
    </Screen>
  );
}

const Stepper = ({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: 'minus' | 'plus';
  onPress: () => void;
}) => {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.55 : 1,
      })}
    >
      <Icon name={icon} size={20} color={colors.text} />
    </Pressable>
  );
};
