import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { DetailHeader } from '@/components/ui/detail-header';
import { Icon } from '@/components/ui/icon';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { DiningFoodSheet } from '@/features/dining/components/food-add-sheet';
import { DINING_MEALS, mealForDining } from '@/features/dining/meal';
import { discardPhoto } from '@/features/dining/photos';
import {
  cancelDiningReminder,
  diningReminderMinutes,
  scheduleDiningReminder,
} from '@/features/dining/reminder';
import { saveDiningPending } from '@/features/dining/storage';
import {
  analyseMealPhoto,
  MealVisionError,
  mealVisionConfigured,
  type MealVisionItem,
} from '@/features/health/meal-vision';
import { formatNumber } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';

const one = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default function DiningBeforeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);

  const mealParam = one(params.meal);
  const meal = DINING_MEALS.some((option) => option.value === mealParam)
    ? (mealParam as string)
    : mealForDining();
  const nudge = one(params.nudge) !== '0';

  const [photo, setPhoto] = useState<string | null>(null);
  const [items, setItems] = useState<MealVisionItem[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);

  useEffect(() => {
    return () => discardPhoto(photo);
  }, [photo]);

  const take = async () => {
    if (!camera.current || analyzing) return;
    setError(null);
    setItems([]);
    setPhoto(null);
    setAnalyzing(true);
    try {
      const shot = await camera.current.takePictureAsync({ quality: 0.6, exif: false });
      if (!shot?.uri) throw new Error('Could not take the photo.');
      setPhoto(shot.uri);
      const result = await analyseMealPhoto(shot.uri);
      setItems(result.items);
      if (result.items.length === 0) {
        setError('Nothing was identified. Add the plate items yourself, or start without a read.');
      }
    } catch (caught) {
      if (caught instanceof MealVisionError) {
        setError(caught.message);
      } else {
        setError(
          caught instanceof Error
            ? caught.message
            : 'Could not read that plate. Add the items yourself.',
        );
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const retake = () => {
    discardPhoto(photo);
    setPhoto(null);
    setItems([]);
    setError(null);
  };

  const begin = async (withRead: boolean) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      let reminderAt: string | null = null;
      if (nudge) reminderAt = await scheduleDiningReminder();
      else await cancelDiningReminder();
      await saveDiningPending({
        version: 1,
        startedAt: new Date().toISOString(),
        meal,
        before: withRead ? items : [],
        reminderAt,
      });
      discardPhoto(photo);
      router.replace('/dining/session' as never);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start the dining check.');
      setSaving(false);
    }
  };

  const addItem = (item: MealVisionItem) => {
    setItems((current) => [...current, item]);
    setError(null);
  };

  const manualButton = (
    <Button
      label="Add the plate items myself"
      variant="secondary"
      onPress={() => setSheetVisible(true)}
    />
  );

  if (!permission) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg }}>
        <DetailHeader title="Dining out" fallback="/(tabs)/health" />
        <Panel style={{ gap: space.md }}>
          <AppText variant="headline">Camera access</AppText>
          <AppText variant="callout" tone="secondary">
            The camera reads the plate before you eat. You can also set it up without a photo.
          </AppText>
          <Button label="Enable camera" onPress={() => void requestPermission()} />
        </Panel>
      </Screen>
    );
  }

  if (!permission.granted) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
        <DetailHeader title="Dining out" fallback="/(tabs)/health" />
        <Panel style={{ gap: space.md }}>
          <AppText variant="headline">Camera is off</AppText>
          <AppText variant="callout" tone="secondary">
            You can still build the plate yourself, then photograph or estimate what is left.
          </AppText>
          {permission.canAskAgain ? (
            <Button label="Ask for camera access" onPress={() => void requestPermission()} />
          ) : (
            <Button
              label="Open system settings"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          )}
        </Panel>
        {manualButton}
        {items.length > 0 ? (
          <Panel style={{ gap: space.sm }}>
            <AppText variant="caption" tone="tertiary">
              ON THE PLATE
            </AppText>
            {items.map((item) => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: space.md,
                }}
              >
                <AppText variant="callout" style={{ flex: 1 }}>
                  {item.name}
                </AppText>
                <AppText variant="footnote" tone="tertiary">
                  about {formatNumber(item.grams)} g
                </AppText>
              </View>
            ))}
          </Panel>
        ) : null}
        {items.length > 0 ? (
          <Button label="Start eating" loading={saving} onPress={() => void begin(true)} />
        ) : null}
        <Button
          label="Start without a plate read"
          variant="secondary"
          loading={saving}
          onPress={() => void begin(false)}
        />
        <DiningFoodSheet
          visible={sheetVisible}
          onClose={() => setSheetVisible(false)}
          onAdd={addItem}
        />
      </Screen>
    );
  }

  return (
    <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
      <DetailHeader title="Dining out" fallback="/(tabs)/health" />

      <View style={{ gap: space.xs }}>
        <AppText variant="caption" tone="primary">
          STEP 1 OF 2 · BEFORE
        </AppText>
        <AppText variant="title">{photo ? 'Check the plate.' : 'Frame the plate.'}</AppText>
        <AppText variant="callout" tone="secondary">
          {photo
            ? 'This is the starting point. Add anything the camera missed before you eat.'
            : 'Set the phone so the whole plate is in view. Keep faces and other people out of frame.'}
        </AppText>
      </View>

      {photo ? (
        <>
          <View style={{ borderRadius: radius.group, overflow: 'hidden' }}>
            <Image source={{ uri: photo }} style={{ width: '100%', height: 230 }} />
          </View>

          {analyzing ? (
            <Panel style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
              <ActivityIndicator color={colors.primary} />
              <AppText variant="footnote" tone="secondary">
                {mealVisionConfigured
                  ? 'Reading the starting plate.'
                  : 'Photo reading is not connected here. Add the plate yourself.'}
              </AppText>
            </Panel>
          ) : (
            <>
              {error ? (
                <Panel style={{ gap: space.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
                    <Icon name="info" size={18} color={colors.primary} />
                    <AppText variant="callout" style={{ flex: 1 }}>
                      {error}
                    </AppText>
                  </View>
                  <AppText variant="footnote" tone="tertiary">
                    Estimates only. You will check the amount eaten before anything is saved.
                  </AppText>
                </Panel>
              ) : null}

              {items.length > 0 ? (
                <Panel style={{ gap: space.sm }}>
                  <AppText variant="caption" tone="tertiary">
                    ON THE PLATE
                  </AppText>
                  {items.map((item) => (
                    <View
                      key={item.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: space.md,
                      }}
                    >
                      <AppText variant="callout" style={{ flex: 1 }}>
                        {item.name}
                      </AppText>
                      <AppText variant="footnote" tone="tertiary">
                        about {formatNumber(item.grams)} g
                      </AppText>
                    </View>
                  ))}
                </Panel>
              ) : null}

              {items.length > 0 ? (
                <Button
                  label="Start eating"
                  loading={saving}
                  onPress={() => void begin(true)}
                />
              ) : (
                <Button
                  label="Add the plate items"
                  loading={saving}
                  onPress={() => setSheetVisible(true)}
                />
              )}

              {items.length > 0 ? manualButton : null}

              {items.length === 0 ? (
                <Button
                  label="Start without a plate read"
                  variant="secondary"
                  loading={saving}
                  onPress={() => void begin(false)}
                />
              ) : null}

              <Button label="Retake photo" variant="secondary" onPress={retake} />
            </>
          )}
        </>
      ) : (
        <>
          <View
            style={{
              height: 380,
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
                BEFORE
              </AppText>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take before plate photo"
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

          <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
            Include a hand, fork, or drink for scale. One plate at a time works best.
          </AppText>

          {error ? (
            <AppText variant="footnote" tone="danger" selectable>
              {error}
            </AppText>
          ) : null}

          <Button
            label="Start without a photo"
            variant="secondary"
            onPress={() => void begin(false)}
          />
        </>
      )}

      <Panel style={{ gap: space.xs }}>
        <AppText variant="footnote" tone="tertiary">
          {nudge
            ? `I will nudge you in ${diningReminderMinutes} minutes to finish this check.`
            : 'No nudge set. Come back to this session when you are done.'}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          The before photo is used for the estimate, then deleted from the camera cache.
        </AppText>
      </Panel>

      <DiningFoodSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        onAdd={addItem}
      />
    </Screen>
  );
}
