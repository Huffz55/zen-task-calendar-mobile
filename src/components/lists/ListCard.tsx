import { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { CustomList } from '../../types';
import { ThemeColors } from '../../constants/colors';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { hapticLight, hapticWarning } from '../../hooks/useHaptics';
import { animateLayout } from '../../utils/animations';
import { useTranslation } from '../../i18n';

const HIT_SLOP_HEADER = { top: 6, bottom: 6, left: 4, right: 4 } as const;
const HIT_SLOP_ACTION = { top: 4, bottom: 4, left: 2, right: 2 } as const;
const HIT_SLOP_DELETE = { top: 4, bottom: 4, left: 2, right: 4 } as const;
const HIT_SLOP_CHECKBOX = { top: 14, bottom: 14, left: 14, right: 14 } as const;
const HIT_SLOP_ITEM_DEL = { top: 4, bottom: 4, left: 4, right: 4 } as const;
const HIT_SLOP_ADD = { top: 2, bottom: 2, left: 2, right: 2 } as const;

interface ListCardProps {
  list: CustomList;
  theme: ThemeColors;
  onToggleItem: (listId: string, itemId: string) => void;
  onAddItem: (listId: string, text: string) => void;
  onDeleteItem: (listId: string, itemId: string) => void;
  onDeleteList: (listId: string) => void;
  onRequestDeleteList?: (list: CustomList) => void;
  onMoveFolder?: (list: CustomList) => void;
}

export const ListCard = memo(function ListCard({
  list,
  theme,
  onToggleItem,
  onAddItem,
  onDeleteItem,
  onDeleteList,
  onRequestDeleteList,
  onMoveFolder,
}: ListCardProps) {
  const { t } = useTranslation();
  const [newItemText, setNewItemText] = useState('');
  const [isExpanded, setIsExpanded] = useState(true);

  const totalItems = list.items.length;
  const completedCount = useMemo(
    () => list.items.filter(i => i.completed).length,
    [list.items]
  );
  const progress = totalItems > 0 ? completedCount / totalItems : 0;

  const handleAddItem = useCallback(() => {
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    hapticLight();
    onAddItem(list.id, trimmed);
    setNewItemText('');
  }, [list.id, newItemText, onAddItem]);

  const handleDeletePress = useCallback(() => {
    hapticWarning();
    if (onRequestDeleteList) {
      onRequestDeleteList(list);
      return;
    }
    onDeleteList(list.id);
  }, [list, onDeleteList, onRequestDeleteList]);

  const handleToggleExpand = useCallback(() => {
    hapticLight();
    animateLayout();
    setIsExpanded(prev => !prev);
  }, []);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.titleRow}
          onPress={handleToggleExpand}
          activeOpacity={0.7}
          hitSlop={HIT_SLOP_HEADER}
        >
          <Ionicons
            name={isExpanded ? 'chevron-down' : 'chevron-forward'}
            size={18}
            color={theme.primary}
          />
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={2} ellipsizeMode="tail">
            {list.title}
          </Text>
          <View style={[styles.countBadge, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[styles.countText, { color: theme.textDim }]}>
              {completedCount}/{totalItems}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          {onMoveFolder && (
            <TouchableOpacity
              onPress={() => {
                hapticLight();
                onMoveFolder(list);
              }}
              hitSlop={HIT_SLOP_ACTION}
              style={styles.actionBtn}
              accessibilityRole="button"
              accessibilityLabel={t('lists.a11yMoveFolder')}
            >
              <Ionicons name="folder-outline" size={16} color={theme.textDim} />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => {
              hapticLight();
              router.push({ pathname: '/list/[id]', params: { id: list.id } });
            }}
            hitSlop={HIT_SLOP_ACTION}
            style={styles.actionBtn}
            accessibilityRole="button"
            accessibilityLabel={t('lists.a11yOpenList')}
          >
            <Ionicons name="open-outline" size={17} color={theme.textDim} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleDeletePress}
            hitSlop={HIT_SLOP_DELETE}
            style={styles.actionBtn}
            accessibilityRole="button"
            accessibilityLabel={t('lists.a11yDeleteList')}
          >
            <Ionicons name="trash-outline" size={17} color={theme.textDim} />
          </TouchableOpacity>
        </View>
      </View>

      {list.folder && (
        <View style={[styles.folderTagRow]}>
          <View style={[styles.folderBadge, { backgroundColor: theme.primaryLight }]}>
            <Ionicons name="folder-outline" size={10} color={theme.primary} />
            <Text style={[styles.folderBadgeText, { color: theme.primary }]} numberOfLines={1} ellipsizeMode="tail">
              {list.folder}
            </Text>
          </View>
        </View>
      )}

      {/* Progress Bar */}
      {totalItems > 0 && (
        <View style={[styles.progressBarBg, { backgroundColor: theme.surfaceMuted }]}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${Math.round(progress * 100)}%`,
                backgroundColor: theme.primary,
              },
            ]}
          />
        </View>
      )}

      {/* Items List */}
      {isExpanded && (
        <View style={styles.itemsContainer}>
          {list.items.map(item => (
            <View key={item.id} style={styles.itemRow}>
              <TouchableOpacity
                style={[
                  styles.checkbox,
                  {
                    borderColor: item.completed ? theme.primary : theme.textDim,
                    backgroundColor: item.completed ? theme.primary : 'transparent',
                  },
                ]}
                onPress={() => {
                  hapticLight();
                  onToggleItem(list.id, item.id);
                }}
                activeOpacity={0.7}
                hitSlop={HIT_SLOP_CHECKBOX}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.completed }}
                accessibilityLabel={item.text}
              >
                {item.completed && <Ionicons name="checkmark" size={12} color={theme.onPrimary} />}
              </TouchableOpacity>

              <Text
                style={[
                  styles.itemText,
                  {
                    color: item.completed ? theme.textDim : theme.text,
                    textDecorationLine: item.completed ? 'line-through' : 'none',
                  },
                ]}
              >
                {item.text}
              </Text>

              <TouchableOpacity
                style={styles.itemDeleteBtn}
                onPress={() => {
                  hapticLight();
                  onDeleteItem(list.id, item.id);
                }}
                hitSlop={HIT_SLOP_ITEM_DEL}
                accessibilityRole="button"
                accessibilityLabel={t('lists.a11yDeleteItem', { item: item.text })}
              >
                <Ionicons name="close" size={16} color={theme.textDim} />
              </TouchableOpacity>
            </View>
          ))}

          {/* Inline Add Item Input */}
          <View style={styles.addRow}>
            <TextInput
              style={[
                styles.addInput,
                {
                  backgroundColor: theme.surfaceMuted,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
              placeholder={t('lists.inlineAddItemPlaceholder')}
              placeholderTextColor={theme.textDim}
              value={newItemText}
              onChangeText={setNewItemText}
              returnKeyType="done"
              onSubmitEditing={handleAddItem}
            />
            {newItemText.trim().length > 0 && (
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: theme.primary }]}
                onPress={handleAddItem}
                hitSlop={HIT_SLOP_ADD}
                accessibilityRole="button"
                accessibilityLabel={t('lists.a11yAddListItem')}
              >
                <Ionicons name="arrow-up" size={17} color={theme.onPrimary} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    flexShrink: 0,
  },
  folderTagRow: {
    flexDirection: 'row',
    marginTop: 6,
    marginLeft: 26,
  },
  folderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  folderBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  countText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressBarBg: {
    height: 4,
    borderRadius: 2,
    marginVertical: 12,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  itemsContainer: {
    marginTop: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingVertical: 4,
    gap: 10,
  },
  itemDeleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    flex: 1,
    fontSize: 14,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  addInput: {
    flex: 1,
    minHeight: 40,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
