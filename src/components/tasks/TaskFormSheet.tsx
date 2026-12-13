import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BuiltinTaskTag, RecurrenceType, Subtask, TaskTag } from '../../types';
import { ThemeColors, withAlpha } from '../../constants/colors';
import { CUSTOM_TAG_COLORS, TAGS, resolveTagConfig } from '../../constants/tags';
import {
  hapticLight,
  hapticSelection,
  hapticSuccess,
  hapticWarning,
} from '../../hooks/useHaptics';
import { playBambooTap, playWaterDrop } from '../../services/audio/audioService';
import { defaultNotificationService } from '../../services/notifications/notificationService';
import { useTasksContext, useToastActions } from '../../context/AppContext';
import { formatMinutesCompact, useTranslation } from '../../i18n';
import { CloseButton } from '../common/CloseButton';
import {
  BottomSheetScrollView,
  useBottomSheetClose,
} from '../common/SwipeableBottomSheet';
import { TimePickerPanel } from '../common/TimePickerModal';

type SectionKey = 'tag' | 'time' | 'subtasks' | 'repeat' | 'reminder';

export interface TaskFormInitialValues {
  title?: string;
  notes?: string;
  tag?: TaskTag;
  recurrence?: RecurrenceType;
  estimatedMinutes?: number;
  isPinned?: boolean;
  reminderTime?: string;
  subtasks?: Subtask[];
}

export interface TaskFormSubmitPayload {
  title: string;
  notes: string;
  tag?: TaskTag;
  recurrence: RecurrenceType;
  estimatedMinutes?: number;
  isPinned: boolean;
  reminderTime?: string;
  subtasks: Subtask[];
}

interface TaskFormSheetProps {
  mode: 'create' | 'edit';
  theme: ThemeColors;
  sheetTitle: string;
  sheetSubtitle: string;
  titlePlaceholder: string;
  submitLabel: string;
  closeAccessibilityLabel: string;
  autoFocusTitle: boolean;
  initialValues?: TaskFormInitialValues;
  onFallbackClose: () => void;
  onSubmit: (payload: TaskFormSubmitPayload) => void;
}

/**
 * Unified 3-zone task sheet form shared by AddTaskModal and EditTaskModal:
 * - Zone 1 (Fixed Top): Header + primary title input
 * - Zone 2 (Scrollable Middle): Compact notes + collapsible option pills with value badges + single active panel
 * - Zone 3 (Sticky Footer): Primary CTA pinned above keyboard / safe area
 */
export function TaskFormSheet({
  mode,
  theme,
  sheetTitle,
  sheetSubtitle,
  titlePlaceholder,
  submitLabel,
  closeAccessibilityLabel,
  autoFocusTitle,
  initialValues,
  onFallbackClose,
  onSubmit,
}: TaskFormSheetProps) {
  const { customTags, addCustomTag } = useTasksContext();
  const { showToast } = useToastActions();
  const { t, language } = useTranslation();
  const sheetClose = useBottomSheetClose();

  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [notes, setNotes] = useState(initialValues?.notes ?? '');
  const [tag, setTag] = useState<TaskTag | undefined>(initialValues?.tag);
  const [recurrence, setRecurrence] = useState<RecurrenceType>(
    initialValues?.recurrence ?? 'none'
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | undefined>(
    initialValues?.estimatedMinutes
  );
  const [isPinned, setIsPinned] = useState(Boolean(initialValues?.isPinned));
  const [reminderTime, setReminderTime] = useState<string | undefined>(
    initialValues?.reminderTime
  );
  const [subtasks, setSubtasks] = useState<Subtask[]>(() =>
    initialValues?.subtasks ? initialValues.subtasks.map(s => ({ ...s })) : []
  );

  const [activeSection, setActiveSection] = useState<SectionKey | null>(null);
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(CUSTOM_TAG_COLORS[0].color);
  const [newSubtaskInput, setNewSubtaskInput] = useState('');
  const [focusedField, setFocusedField] = useState<'title' | 'notes' | null>(null);

  const isSubmittingRef = useRef(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const scrollInputIntoView = () => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const ensureReminderPermission = async (requestIfMissing: boolean) => {
    if (!defaultNotificationService.isSupported) return;
    const alreadyGranted = await defaultNotificationService.hasPermission();
    if (alreadyGranted) return;
    const granted = requestIfMissing
      ? await defaultNotificationService.requestPermissions()
      : false;
    if (!granted) {
      hapticWarning();
      showToast({
        type: 'warning',
        message: t('settings.toasts.notificationPermissionDenied'),
      });
    }
  };

  const toggleSection = (section: SectionKey) => {
    Keyboard.dismiss();
    hapticSelection();
    if (section !== 'tag') {
      setIsCreatingTag(false);
    }
    setActiveSection(prev => (prev === section ? null : section));
  };

  const handleReminderPillPress = () => {
    Keyboard.dismiss();
    hapticSelection();
    setIsCreatingTag(false);
    const isEnabling = activeSection !== 'reminder' && !reminderTime;
    setActiveSection(prev => {
      const next = prev === 'reminder' ? null : 'reminder';
      if (next === 'reminder') {
        setReminderTime(cur => cur ?? '09:00');
      }
      return next;
    });
    if (isEnabling) {
      void ensureReminderPermission(true);
    }
  };

  const handleAddSubtask = () => {
    const trimmed = newSubtaskInput.trim();
    if (!trimmed) return;
    if (mode === 'create') {
      playBambooTap();
    }
    hapticLight();
    setSubtasks(prev => [
      ...prev,
      {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: trimmed,
        isCompleted: false,
      },
    ]);
    setNewSubtaskInput('');
  };

  const handleToggleSubtask = (id: string) => {
    hapticSelection();
    setSubtasks(prev =>
      prev.map(s => (s.id === id ? { ...s, isCompleted: !s.isCompleted } : s))
    );
  };

  const handleRemoveSubtask = (id: string) => {
    hapticLight();
    setSubtasks(prev => prev.filter(s => s.id !== id));
  };

  const handleCreateCustomTag = () => {
    const createdId = addCustomTag(newTagName, newTagColor);
    if (createdId) {
      hapticSuccess();
      setTag(createdId);
      setNewTagName('');
      setIsCreatingTag(false);
    }
  };

  const handleSave = () => {
    const trimmedTitle = title.trim();
    if (isSubmittingRef.current || !trimmedTitle) return;
    isSubmittingRef.current = true;
    const savedReminderTime = reminderTime;
    if (mode === 'create') {
      playWaterDrop();
    }
    hapticSuccess();
    onSubmit({
      title: trimmedTitle,
      notes: notes.trim(),
      tag,
      recurrence,
      estimatedMinutes,
      isPinned,
      reminderTime: savedReminderTime,
      subtasks,
    });
    if (savedReminderTime) {
      void ensureReminderPermission(false);
    }
    (sheetClose ?? onFallbackClose)();
  };

  const tagKeys = useMemo<TaskTag[]>(
    () => [
      ...(Object.keys(TAGS) as BuiltinTaskTag[]),
      ...customTags.map(ct => ct.id),
    ],
    [customTags]
  );

  const recurrenceOptions = useMemo<{ id: RecurrenceType; label: string }[]>(
    () => [
      { id: 'none', label: t('tasks.recurrence.none') },
      { id: 'daily', label: t('tasks.recurrence.daily') },
      { id: 'weekdays', label: t('tasks.recurrence.weekdays') },
      { id: 'weekly', label: t('tasks.recurrence.weekly') },
      { id: 'biweekly', label: t('tasks.recurrence.biweekly') },
      { id: 'monthly', label: t('tasks.recurrence.monthly') },
    ],
    [t]
  );

  const durationOptions = useMemo<{ label: string; value: number | undefined }[]>(
    () => [
      { label: t('common.none'), value: undefined },
      { label: formatMinutesCompact(15, language), value: 15 },
      { label: formatMinutesCompact(30, language), value: 30 },
      { label: formatMinutesCompact(45, language), value: 45 },
      { label: formatMinutesCompact(60, language), value: 60 },
      { label: formatMinutesCompact(120, language), value: 120 },
    ],
    [language, t]
  );

  const selectedTagConfig = tag
    ? resolveTagConfig(tag, customTags, language)
    : null;
  const completedSubtaskCount = subtasks.filter(s => s.isCompleted).length;
  const stepsPillLabel =
    subtasks.length === 0
      ? t('tasks.pillSteps')
      : mode === 'edit' || completedSubtaskCount > 0
      ? t('tasks.pillStepsProgress', {
          completed: completedSubtaskCount,
          total: subtasks.length,
        })
      : t('tasks.pillStepsCount', { count: subtasks.length });

  const resolvedSubtitle =
    mode === 'edit'
      ? recurrence !== 'none'
        ? t('tasks.recurringLabel', {
            recurrence: t(`tasks.recurrence.${recurrence}`),
          })
        : t('tasks.singleTaskLabel')
      : sheetSubtitle;

  const canSubmit = title.trim().length > 0;

  return (
    <>
      {/* Zone 1: Fixed Top (Header + Task Title) */}
      <View style={styles.fixedTop}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={[styles.sheetTitle, { color: theme.text }]} numberOfLines={1}>
              {sheetTitle}
            </Text>
            <Text style={[styles.dateSubtitle, { color: theme.textDim }]} numberOfLines={1}>
              {resolvedSubtitle}
            </Text>
          </View>
          <CloseButton theme={theme} accessibilityLabel={closeAccessibilityLabel} />
        </View>

        <TextInput
          style={[
            styles.titleInput,
            {
              backgroundColor: theme.surfaceMuted,
              color: theme.text,
              borderColor: focusedField === 'title' ? theme.primary : theme.border,
            },
          ]}
          placeholder={titlePlaceholder}
          placeholderTextColor={theme.textDim}
          value={title}
          onChangeText={setTitle}
          autoFocus={autoFocusTitle}
          onFocus={() => {
            setFocusedField('title');
            setActiveSection(null);
            setIsCreatingTag(false);
          }}
          onBlur={() => setFocusedField(cur => (cur === 'title' ? null : cur))}
          returnKeyType="done"
          onSubmitEditing={handleSave}
        />
      </View>

      {/* Zone 2: Scrollable Middle (Notes + Compact Option Pills + Single Collapsible Panel) */}
      <BottomSheetScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <TextInput
          style={[
            styles.notesInput,
            {
              backgroundColor: theme.surfaceMuted,
              color: theme.text,
              borderColor: focusedField === 'notes' ? theme.primary : theme.border,
            },
          ]}
          placeholder={t('tasks.notesPlaceholder')}
          placeholderTextColor={theme.textDim}
          value={notes}
          onChangeText={setNotes}
          onFocus={() => {
            setFocusedField('notes');
            setActiveSection(null);
            setIsCreatingTag(false);
          }}
          onBlur={() => setFocusedField(cur => (cur === 'notes' ? null : cur))}
          multiline
          maxLength={2000}
          textAlignVertical="top"
        />

        {/* Compact Option Pills with Summary Badges */}
        <View style={styles.optionPillsBar}>
          {/* Tag Pill */}
          <TouchableOpacity
            style={[
              styles.optionPill,
              {
                backgroundColor: selectedTagConfig
                  ? theme.isDark
                    ? selectedTagConfig.bgDark
                    : selectedTagConfig.bgLight
                  : activeSection === 'tag'
                  ? theme.primaryLight
                  : theme.surfaceMuted,
                borderColor: selectedTagConfig
                  ? selectedTagConfig.color
                  : activeSection === 'tag'
                  ? theme.primary
                  : theme.border,
              },
            ]}
            onPress={() => toggleSection('tag')}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityState={{
              selected: Boolean(tag),
              expanded: activeSection === 'tag',
            }}
          >
            {selectedTagConfig ? (
              <View
                style={[styles.pillTagDot, { backgroundColor: selectedTagConfig.color }]}
              />
            ) : (
              <Ionicons
                name="pricetag-outline"
                size={13}
                color={activeSection === 'tag' ? theme.primary : theme.textDim}
              />
            )}
            <Text
              style={[
                styles.optionPillText,
                {
                  color: selectedTagConfig
                    ? selectedTagConfig.color
                    : activeSection === 'tag'
                    ? theme.primary
                    : theme.textDim,
                },
              ]}
              numberOfLines={1}
            >
              {selectedTagConfig ? selectedTagConfig.label : t('tasks.pillTag')}
            </Text>
          </TouchableOpacity>

          {/* Time Pill */}
          <TouchableOpacity
            style={[
              styles.optionPill,
              {
                backgroundColor:
                  activeSection === 'time' || estimatedMinutes
                    ? theme.primaryLight
                    : theme.surfaceMuted,
                borderColor:
                  activeSection === 'time' || estimatedMinutes
                    ? theme.primary
                    : theme.border,
              },
            ]}
            onPress={() => toggleSection('time')}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityState={{
              selected: Boolean(estimatedMinutes),
              expanded: activeSection === 'time',
            }}
          >
            <Ionicons
              name="timer-outline"
              size={13}
              color={
                activeSection === 'time' || estimatedMinutes
                  ? theme.primary
                  : theme.textDim
              }
            />
            <Text
              style={[
                styles.optionPillText,
                {
                  color:
                    activeSection === 'time' || estimatedMinutes
                      ? theme.primary
                      : theme.textDim,
                },
              ]}
              numberOfLines={1}
            >
              {estimatedMinutes
                ? formatMinutesCompact(estimatedMinutes, language)
                : t('tasks.pillTime')}
            </Text>
          </TouchableOpacity>

          {/* Priority Pill (Direct Toggle) */}
          <TouchableOpacity
            style={[
              styles.optionPill,
              {
                backgroundColor: isPinned
                  ? withAlpha(theme.warning, theme.isDark ? 0.2 : 0.14)
                  : theme.surfaceMuted,
                borderColor: isPinned ? theme.warning : theme.border,
              },
            ]}
            onPress={() => {
              Keyboard.dismiss();
              hapticSelection();
              setIsPinned(prev => !prev);
            }}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityState={{ selected: isPinned }}
          >
            <Ionicons
              name={isPinned ? 'star' : 'star-outline'}
              size={13}
              color={isPinned ? theme.warning : theme.textDim}
            />
            <Text
              style={[
                styles.optionPillText,
                { color: isPinned ? theme.warning : theme.textDim },
              ]}
              numberOfLines={1}
            >
              {t('tasks.pillPriority')}
            </Text>
          </TouchableOpacity>

          {/* Repeat Pill */}
          <TouchableOpacity
            style={[
              styles.optionPill,
              {
                backgroundColor:
                  activeSection === 'repeat' || recurrence !== 'none'
                    ? theme.primaryLight
                    : theme.surfaceMuted,
                borderColor:
                  activeSection === 'repeat' || recurrence !== 'none'
                    ? theme.primary
                    : theme.border,
              },
            ]}
            onPress={() => toggleSection('repeat')}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityState={{
              selected: recurrence !== 'none',
              expanded: activeSection === 'repeat',
            }}
          >
            <Ionicons
              name="repeat-outline"
              size={13}
              color={
                activeSection === 'repeat' || recurrence !== 'none'
                  ? theme.primary
                  : theme.textDim
              }
            />
            <Text
              style={[
                styles.optionPillText,
                {
                  color:
                    activeSection === 'repeat' || recurrence !== 'none'
                      ? theme.primary
                      : theme.textDim,
                },
              ]}
              numberOfLines={1}
            >
              {recurrence !== 'none'
                ? t(`tasks.recurrence.${recurrence}`)
                : t('tasks.pillRepeat')}
            </Text>
          </TouchableOpacity>

          {/* Reminder Pill */}
          <TouchableOpacity
            style={[
              styles.optionPill,
              {
                backgroundColor:
                  activeSection === 'reminder' || reminderTime
                    ? theme.primaryLight
                    : theme.surfaceMuted,
                borderColor:
                  activeSection === 'reminder' || reminderTime
                    ? theme.primary
                    : theme.border,
              },
            ]}
            onPress={handleReminderPillPress}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityLabel={t('tasks.a11yReminderTime')}
            accessibilityState={{
              selected: Boolean(reminderTime),
              expanded: activeSection === 'reminder',
            }}
          >
            <Ionicons
              name={reminderTime ? 'notifications' : 'notifications-outline'}
              size={13}
              color={
                activeSection === 'reminder' || reminderTime
                  ? theme.primary
                  : theme.textDim
              }
            />
            <Text
              style={[
                styles.optionPillText,
                styles.tabularText,
                {
                  color:
                    activeSection === 'reminder' || reminderTime
                      ? theme.primary
                      : theme.textDim,
                },
              ]}
              numberOfLines={1}
            >
              {reminderTime ?? t('tasks.pillReminder')}
            </Text>
          </TouchableOpacity>

          {/* Steps Pill */}
          <TouchableOpacity
            style={[
              styles.optionPill,
              {
                backgroundColor:
                  activeSection === 'subtasks' || subtasks.length > 0
                    ? theme.primaryLight
                    : theme.surfaceMuted,
                borderColor:
                  activeSection === 'subtasks' || subtasks.length > 0
                    ? theme.primary
                    : theme.border,
              },
            ]}
            onPress={() => toggleSection('subtasks')}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityState={{
              selected: subtasks.length > 0,
              expanded: activeSection === 'subtasks',
            }}
          >
            <Ionicons
              name="list-outline"
              size={13}
              color={
                activeSection === 'subtasks' || subtasks.length > 0
                  ? theme.primary
                  : theme.textDim
              }
            />
            <Text
              style={[
                styles.optionPillText,
                styles.tabularText,
                {
                  color:
                    activeSection === 'subtasks' || subtasks.length > 0
                      ? theme.primary
                      : theme.textDim,
                },
              ]}
              numberOfLines={1}
            >
              {stepsPillLabel}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Collapsible Section Content (Only one open at a time, starts collapsed) */}
        {activeSection !== null && (
          <View
            style={[
              styles.expandedSectionWrap,
              { borderTopColor: theme.border },
            ]}
          >
            {activeSection === 'tag' && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                  {t('tasks.sectionChooseTag')}
                </Text>
                <View style={styles.chipsRow}>
                  {tag !== undefined && (
                    <TouchableOpacity
                      style={[
                        styles.chip,
                        {
                          backgroundColor: theme.surfaceMuted,
                          borderColor: theme.border,
                        },
                      ]}
                      onPress={() => {
                        hapticSelection();
                        setTag(undefined);
                      }}
                    >
                      <Text style={[styles.chipText, { color: theme.textMuted }]}>
                        {t('tasks.noTag')}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {tagKeys.map(tKey => {
                    const conf = resolveTagConfig(tKey, customTags, language);
                    const isSelected = tag === tKey;
                    return (
                      <TouchableOpacity
                        key={tKey}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: isSelected
                              ? conf.color
                              : theme.isDark
                              ? conf.bgDark
                              : conf.bgLight,
                            borderColor: isSelected ? conf.color : 'transparent',
                          },
                        ]}
                        onPress={() => {
                          hapticSelection();
                          setTag(isSelected ? undefined : tKey);
                        }}
                      >
                        <Ionicons
                          name={conf.icon}
                          size={12}
                          color={isSelected ? '#ffffff' : conf.color}
                          style={styles.chipIcon}
                        />
                        <Text
                          style={[
                            styles.chipText,
                            { color: isSelected ? '#ffffff' : conf.color },
                          ]}
                        >
                          {conf.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        backgroundColor: isCreatingTag
                          ? theme.primaryLight
                          : theme.surfaceMuted,
                        borderColor: isCreatingTag ? theme.primary : theme.border,
                      },
                    ]}
                    onPress={() => {
                      hapticLight();
                      setIsCreatingTag(prev => !prev);
                    }}
                  >
                    <Text style={[styles.chipText, { color: theme.primary }]}>
                      {t('tasks.addCustomTag')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {isCreatingTag && (
                  <View style={styles.customTagBuilder}>
                    <View style={styles.subtaskInputRow}>
                      <TextInput
                        style={[
                          styles.subtaskTextInput,
                          {
                            backgroundColor: theme.surfaceMuted,
                            borderColor: theme.border,
                            color: theme.text,
                          },
                        ]}
                        placeholder={t('tasks.tagNamePlaceholder')}
                        placeholderTextColor={theme.textDim}
                        value={newTagName}
                        onChangeText={setNewTagName}
                        onFocus={scrollInputIntoView}
                        maxLength={24}
                        returnKeyType="done"
                        onSubmitEditing={handleCreateCustomTag}
                      />
                      <TouchableOpacity
                        style={[
                          styles.addSubtaskBtn,
                          {
                            backgroundColor: newTagName.trim()
                              ? newTagColor
                              : theme.surfaceMuted,
                          },
                        ]}
                        onPress={handleCreateCustomTag}
                        disabled={!newTagName.trim()}
                      >
                        <Ionicons
                          name="checkmark"
                          size={18}
                          color={newTagName.trim() ? '#ffffff' : theme.textDim}
                        />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.colorDotsRow}>
                      {CUSTOM_TAG_COLORS.map(c => (
                        <TouchableOpacity
                          key={c.color}
                          style={[
                            styles.colorDot,
                            { backgroundColor: c.color },
                            newTagColor === c.color && {
                              borderWidth: 2.5,
                              borderColor: theme.text,
                            },
                          ]}
                          onPress={() => {
                            hapticSelection();
                            setNewTagColor(c.color);
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: newTagColor === c.color }}
                          accessibilityLabel={t('tasks.a11ySelectTagColor', {
                            color: t(`tasks.tagColors.${c.name}`),
                          })}
                        />
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}

            {activeSection === 'repeat' && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                  {t('tasks.sectionRecurrence')}
                </Text>
                <View style={styles.chipsRow}>
                  {recurrenceOptions.map(opt => {
                    const isSelected = recurrence === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: isSelected
                              ? theme.primary
                              : theme.surfaceMuted,
                            borderColor: isSelected ? theme.primary : theme.border,
                          },
                        ]}
                        onPress={() => {
                          hapticSelection();
                          setRecurrence(opt.id);
                        }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: isSelected ? theme.onPrimary : theme.textMuted },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {activeSection === 'time' && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                  {t('tasks.sectionEstimatedTime')}
                </Text>
                <View style={styles.chipsRow}>
                  {durationOptions.map(opt => {
                    const isSelected = estimatedMinutes === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: isSelected
                              ? theme.primary
                              : theme.surfaceMuted,
                            borderColor: isSelected ? theme.primary : theme.border,
                          },
                        ]}
                        onPress={() => {
                          hapticSelection();
                          setEstimatedMinutes(opt.value);
                        }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: isSelected ? theme.onPrimary : theme.textMuted },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {activeSection === 'reminder' && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                  {t('tasks.sectionReminder')}
                </Text>
                <TimePickerPanel
                  value={reminderTime ?? '09:00'}
                  theme={theme}
                  compact
                  onChange={setReminderTime}
                  onClear={() => {
                    setReminderTime(undefined);
                    setActiveSection(null);
                  }}
                />
              </View>
            )}

            {activeSection === 'subtasks' && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                  {t('tasks.sectionSubtasks', { count: subtasks.length })}
                </Text>
                <View style={styles.subtaskInputRow}>
                  <TextInput
                    style={[
                      styles.subtaskTextInput,
                      {
                        backgroundColor: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      },
                    ]}
                    placeholder={t('tasks.subtaskPlaceholder')}
                    placeholderTextColor={theme.textDim}
                    value={newSubtaskInput}
                    onChangeText={setNewSubtaskInput}
                    onFocus={scrollInputIntoView}
                    onSubmitEditing={handleAddSubtask}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    style={[
                      styles.addSubtaskBtn,
                      {
                        backgroundColor: newSubtaskInput.trim()
                          ? theme.primary
                          : theme.surfaceMuted,
                      },
                    ]}
                    onPress={handleAddSubtask}
                    disabled={!newSubtaskInput.trim()}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.add')}
                  >
                    <Ionicons
                      name="add"
                      size={20}
                      color={
                        newSubtaskInput.trim() ? theme.onPrimary : theme.textDim
                      }
                    />
                  </TouchableOpacity>
                </View>

                {subtasks.length > 0 && (
                  <View style={styles.subtaskChipsList}>
                    {subtasks.map(s => (
                      <View
                        key={s.id}
                        style={[
                          styles.subtaskChip,
                          {
                            backgroundColor: theme.surfaceMuted,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        {mode === 'edit' ? (
                          <TouchableOpacity
                            style={[
                              styles.subtaskCheckbox,
                              {
                                borderColor: s.isCompleted
                                  ? theme.primary
                                  : theme.textDim,
                                backgroundColor: s.isCompleted
                                  ? theme.primary
                                  : 'transparent',
                              },
                            ]}
                            onPress={() => handleToggleSubtask(s.id)}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: s.isCompleted }}
                            accessibilityLabel={t('tasks.a11yToggleSubtask', {
                              title: s.title,
                            })}
                          >
                            {s.isCompleted && (
                              <Ionicons
                                name="checkmark"
                                size={11}
                                color={theme.onPrimary}
                              />
                            )}
                          </TouchableOpacity>
                        ) : (
                          <View
                            style={[
                              styles.subtaskBullet,
                              { backgroundColor: theme.textDim },
                            ]}
                          />
                        )}
                        <Text
                          style={[
                            styles.subtaskChipText,
                            {
                              color: s.isCompleted ? theme.textDim : theme.text,
                              textDecorationLine: s.isCompleted
                                ? 'line-through'
                                : 'none',
                            },
                          ]}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {s.title}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleRemoveSubtask(s.id)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('tasks.a11yRemoveSubtask', {
                            title: s.title,
                          })}
                        >
                          <Ionicons
                            name="close-circle"
                            size={17}
                            color={theme.textDim}
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </BottomSheetScrollView>

      {/* Zone 3: Fixed Sticky Footer (Always visible above keyboard or safe area) */}
      <View style={[styles.stickyFooter, { borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[
            styles.submitBtn,
            {
              backgroundColor: canSubmit ? theme.primary : theme.surfaceMuted,
              opacity: canSubmit ? 1 : 0.65,
            },
          ]}
          onPress={handleSave}
          disabled={!canSubmit}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
        >
          <Text
            style={[
              styles.submitText,
              { color: canSubmit ? theme.onPrimary : theme.textDim },
            ]}
          >
            {submitLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fixedTop: {
    flexShrink: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTextWrap: {
    flex: 1,
    marginRight: 8,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  dateSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  titleInput: {
    fontSize: 16,
    fontWeight: '500',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  scrollContent: {
    paddingBottom: 8,
  },
  notesInput: {
    fontSize: 13,
    lineHeight: 19,
    minHeight: 44,
    maxHeight: 96,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  optionPillsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  optionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: '100%',
  },
  optionPillText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  pillTagDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  expandedSectionWrap: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionBlock: {
    marginBottom: 4,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
    fontVariant: ['tabular-nums'],
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  chipIcon: {
    marginRight: 4,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  subtaskInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  subtaskTextInput: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 13,
  },
  addSubtaskBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtaskChipsList: {
    gap: 6,
    marginTop: 2,
  },
  subtaskChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  subtaskCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtaskBullet: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  subtaskChipText: {
    fontSize: 13,
    flex: 1,
  },
  customTagBuilder: {
    marginTop: 10,
  },
  colorDotsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  stickyFooter: {
    flexShrink: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    paddingBottom: 2,
    marginTop: 6,
  },
  submitBtn: {
    minHeight: 48,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
