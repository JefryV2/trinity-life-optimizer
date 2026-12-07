import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chips } from '@/components/ui/chips';
import { Icon } from '@/components/ui/icon';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { radius, space, useTheme } from '@/theme';

import type { FindingCategory } from '../catalog';
import type { Change, Distance, Finding, Side, Size } from '../types';

const SIDES: Array<{ value: Side; label: string }> = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

const DISTANCES: Array<{ value: Distance; label: string }> = [
  { value: 'near', label: 'Near nipple' },
  { value: 'mid', label: 'Middle' },
  { value: 'far', label: 'Outer edge' },
];

const SIZES: Array<{ value: Size; label: string }> = [
  { value: 'pea', label: 'Pea' },
  { value: 'grape', label: 'Grape' },
  { value: 'walnut', label: 'Walnut' },
  { value: 'larger', label: 'Larger' },
  { value: 'unsure', label: 'Not sure' },
];

const CHANGES: Array<{ value: Change; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'same', label: 'Same' },
  { value: 'smaller', label: 'Smaller' },
  { value: 'larger', label: 'Larger' },
  { value: 'unsure', label: 'Not sure' },
];

const CLOCKS = Array.from({ length: 12 }, (_value, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));

export const FindingSheet = ({
  visible,
  category,
  finding,
  onClose,
  onSave,
}: {
  visible: boolean;
  category: FindingCategory | null;
  finding: Finding;
  onClose: () => void;
  onSave: (finding: Finding) => void;
}) => {
  const { colors } = useTheme();
  const [local, setLocal] = useState<Finding>(finding);

  useEffect(() => {
    if (visible) setLocal(finding);
  }, [finding, visible]);

  if (!category) return null;
  const abnormal = local.value !== 'none';

  return (
    <Sheet
      visible={visible}
      title={category.title}
      subtitle={category.prompt}
      onClose={onClose}
      footer={<Button label="Save finding" onPress={() => onSave(local)} />}
    >
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          {category.options.map((option) => {
            const selected = local.value === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setLocal((current) => ({ ...current, value: option.value }))}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  minHeight: 52,
                  paddingVertical: space.sm,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.separator,
                }}
              >
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="callout" tone={selected ? 'primary' : 'default'}>
                    {option.label}
                  </AppText>
                  <AppText variant="footnote" tone="tertiary">
                    {option.hint}
                  </AppText>
                </View>
                {selected ? <Icon name="check" size={18} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>

        {abnormal ? (
          <View style={{ gap: space.lg }}>
            <Chips
              label="Side"
              options={SIDES}
              value={local.side}
              onChange={(value) => setLocal((current) => ({ ...current, side: value }))}
            />
            <Chips
              label="Clock position (12 is up)"
              options={CLOCKS}
              value={local.clock ? String(local.clock) : null}
              onChange={(value) =>
                setLocal((current) => ({ ...current, clock: Number(value) }))
              }
            />
            <Chips
              label="Distance from nipple"
              options={DISTANCES}
              value={local.distance}
              onChange={(value) => setLocal((current) => ({ ...current, distance: value }))}
            />
            {category.size ? (
              <Chips
                label="Size"
                options={SIZES}
                value={local.size}
                onChange={(value) => setLocal((current) => ({ ...current, size: value }))}
              />
            ) : null}
            <Chips
              label="Compared with last time"
              options={CHANGES}
              value={local.change}
              onChange={(value) => setLocal((current) => ({ ...current, change: value }))}
            />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                minHeight: 44,
                borderTopWidth: 1,
                borderTopColor: colors.separator,
                paddingTop: space.md,
              }}
            >
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="callout">A clinician has checked this</AppText>
                <AppText variant="footnote" tone="tertiary">
                  If not, the app will still ask you to get it checked.
                </AppText>
              </View>
              <Switch
                value={local.evaluated === true}
                onValueChange={(value) =>
                  setLocal((current) => ({ ...current, evaluated: value }))
                }
                accessibilityLabel="A clinician has checked this finding"
              />
            </View>
            <TextField
              label="Anything else (optional)"
              value={local.notes}
              onChangeText={(value) => setLocal((current) => ({ ...current, notes: value }))}
              placeholder="For example: only when I press, or worse before my period"
              multiline
              maxLength={240}
            />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}