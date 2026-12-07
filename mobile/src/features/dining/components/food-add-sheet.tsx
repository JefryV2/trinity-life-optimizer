import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Sheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import type { MealVisionItem } from '@/features/health/meal-vision';
import { useFoodSearch } from '@/features/health/use-food-search';
import { radius, space, useTheme } from '@/theme';

export const DiningFoodSheet = ({
  visible,
  onClose,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (item: MealVisionItem) => void;
}) => {
  const { colors } = useTheme();
  const search = useFoodSearch();
  const [query, setQuery] = useState('');

  const close = () => {
    setQuery('');
    search.reset();
    onClose();
  };

  const run = () => {
    if (query.trim().length >= 2) search.mutate(query.trim());
  };

  return (
    <Sheet
      visible={visible}
      title="Add what you ate"
      subtitle="Search the food database. Adjust the portion next."
      onClose={close}
    >
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Food"
            value={query}
            onChangeText={setQuery}
            placeholder="rice, chicken, salad…"
            onSubmitEditing={run}
            returnKeyType="search"
            autoFocus
          />
        </View>
        <Button label="Search" size="small" loading={search.isPending} onPress={run} />
      </View>

      {search.isError ? (
        <AppText variant="footnote" tone="danger">
          {search.error.message}
        </AppText>
      ) : null}

      {search.data?.length === 0 ? (
        <AppText variant="footnote" tone="secondary">
          No matches. Try a simpler name.
        </AppText>
      ) : null}

      <View>
        {(search.data ?? []).map((result, index) => (
          <Pressable
            key={`${result.name}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={`Add ${result.name}`}
            onPress={() => {
              onAdd({
                id: `dining-food-${Date.now()}-${index}`,
                name: result.brand ? `${result.name} (${result.brand})` : result.name,
                grams: 100,
                per100: {
                  calories: result.calories,
                  protein: result.protein,
                  carbs: result.carbs,
                  fat: result.fat,
                  fiber: result.fiber,
                  sugar: result.sugar,
                  sodium: result.sodium,
                  micros: result.micros,
                },
              });
              close();
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              minHeight: 62,
              paddingVertical: space.md,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.separator,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="callout" numberOfLines={2}>
                {result.name}
              </AppText>
              <AppText variant="caption" tone="tertiary">
                {result.brand ? `${result.brand} · ` : ''}
                {result.serving}
              </AppText>
            </View>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: radius.pill,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="plus" size={18} color={colors.onPrimary} />
            </View>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
};
