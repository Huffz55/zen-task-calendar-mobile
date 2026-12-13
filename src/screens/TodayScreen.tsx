import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  type ListRenderItemInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppToast, CustomTag, DailyTask, RecurrenceType, TaskTag, Subtask } from '../types';
import { ThemeColors, withAlpha } from '../constants/colors';
import { Header } from '../components/common/Header';
import { DayStrip } from '../components/calendar/DayStrip';
import { TaskCard } from '../components/tasks/TaskCard';
import { AddTaskModal } from '../components/tasks/AddTaskModal';
import { DeleteTaskModal } from '../components/tasks/DeleteTaskModal';
import { EditTaskModal } from '../components/tasks/EditTaskModal';
import { TaskFilterBar } from '../components/tasks/TaskFilterBar';
import { EveningReviewModal } from '../components/common/EveningReviewModal';
import { format } from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { hapticLight, hapticSuccess } from '../hooks/useHaptics';
import { playWaterDrop } from '../services/audio/audioService';
import { animateLayout } from '../utils/animations';
import { computeListBottomPadding } from '../utils/bottomSheetLayout';
import { normalizeSearchText } from '../utils/localeText';
import { useSwipeTabNavigation } from '../hooks/useSwipeTabNavigation';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useTranslation } from '../i18n';

interface TodayScreenProps {
  theme: ThemeColors;
  tasks: DailyTask[];
  customTags?: CustomTag[];
  selectedDate: Date;
  todayStr?: string;
  onSelectDate: (date: Date) => void;
  getTaskCountForDate: (dateStr: string) => number;
  onToggleTask: (taskId: string) => void;
  onAddTask: (
    title: string,
    dateStr: string,
    recurrence: RecurrenceType,
    tag?: TaskTag,
    subtasks?: Subtask[],
    estimatedMinutes?: number,
    isPinned?: boolean,
    notes?: string,
    reminderTime?: string
  ) => void;
  onEditTask: (
    taskId: string,
    newTitle: string,
    newTag?: TaskTag,
    subtasks?: Subtask[],
    estimatedMinutes?: number,
    isPinned?: boolean,
    notes?: string,
    reminderTime?: string | null,
    recurrence?: RecurrenceType
  ) => void;
  onTogglePin?: (taskId: string) => void;
  onDeferTask?: (taskId: string, currentDateStr: string) => void;
  onDeleteSingle: (taskId: string) => void;
  onDeleteInstance: (taskId: string, dateStr: string) => void;
  onDeleteFuture: (taskId: string, dateStr: string) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onStartFocus?: (task: { id: string; title: string }) => void;
  onShowToast?: (toast: AppToast) => void;
  onOpenThemeModal: () => void;
  overdueCount: number;
  onRolloverTasks: () => void;
  onOpenSettingsModal?: () => void;
  onOpenSyncModal?: () => void;
  isEveningReviewOpen?: boolean;
  onOpenEveningReview?: () => void;
  onCloseEveningReview?: () => void;
  todayFocusSeconds?: number;
}

export function TodayScreen({
  theme,
  tasks,
  customTags,
  selectedDate,
  todayStr,
  onSelectDate,
  getTaskCountForDate,
  onToggleTask,
  onAddTask,
  onEditTask,
  onTogglePin,
  onDeferTask,
  onDeleteSingle,
  onDeleteInstance,
  onDeleteFuture,
  onToggleSubtask,
  onStartFocus,
  onShowToast,
  onOpenThemeModal,
  onOpenSettingsModal,
  onOpenSyncModal,
  overdueCount,
  onRolloverTasks,
  isEveningReviewOpen = false,
  onOpenEveningReview,
  onCloseEveningReview,
  todayFocusSeconds = 0,
}: TodayScreenProps) {
  const { t, language, dateLocale } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: viewportWidth, isTablet, contentMaxWidth, horizontalPadding } = useResponsiveLayout();
  const listBottomPadding = computeListBottomPadding({
    bottomInset: insets.bottom,
    hasFab: true,
  });
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<DailyTask | null>(null);
  const [taskToEdit, setTaskToEdit] = useState<DailyTask | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<TaskTag | 'all'>('all');
  const rolloverLockRef = useRef(false);

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
  const resolvedTodayStr = todayStr ?? format(new Date(), 'yyyy-MM-dd');
  const isToday = selectedDateStr === resolvedTodayStr;

  const totalTasks = tasks.length;
  const completedTasks = useMemo(
    () => tasks.filter(t => t.isCompleted).length,
    [tasks]
  );
  const swipeHandlers = useSwipeTabNavigation('today');

  const totalEstimatedMinutes = useMemo(
    () => tasks.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0),
    [tasks]
  );

  const plannedTotalStr = useMemo(() => {
    if (totalEstimatedMinutes <= 0) return null;
    const h = Math.floor(totalEstimatedMinutes / 60);
    const m = totalEstimatedMinutes % 60;
    if (h > 0) {
      return m > 0
        ? t('today.plannedHoursMinutes', { hours: h, minutes: m })
        : t('today.plannedHours', { hours: h });
    }
    return t('today.plannedMinutes', { minutes: m });
  }, [totalEstimatedMinutes, t]);

  const handleDateSelect = useCallback(
    (date: Date) => {
      if (format(date, 'yyyy-MM-dd') === selectedDateStr) return;
      playWaterDrop();
      animateLayout();
      onSelectDate(date);
    },
    [onSelectDate, selectedDateStr]
  );

  const handleDeferForDate = useCallback(
    (taskId: string) => {
      onDeferTask?.(taskId, selectedDateStr);
    },
    [onDeferTask, selectedDateStr]
  );

  const handleDeleteRequest = useCallback((t: DailyTask) => {
    setTaskToDelete(t);
  }, []);

  const handleEditRequest = useCallback((t: DailyTask) => {
    setTaskToEdit(t);
  }, []);

  // Android hardware back clears active filter/search before navigating away
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (searchQuery.trim() !== '' || selectedTag !== 'all') {
        animateLayout();
        setSearchQuery('');
        setSelectedTag('all');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [searchQuery, selectedTag]);

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = { all: tasks.length };
    for (const t of tasks) {
      if (t.tag) {
        counts[t.tag] = (counts[t.tag] || 0) + 1;
      }
    }
    return counts;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = normalizeSearchText(searchQuery, language);
    return tasks.filter(task => {
      const matchesSearch =
        q === '' ||
        normalizeSearchText(task.title, language).includes(q) ||
        (task.notes ? normalizeSearchText(task.notes, language).includes(q) : false);
      const matchesTag = selectedTag === 'all' || task.tag === selectedTag;
      return matchesSearch && matchesTag;
    });
  }, [tasks, searchQuery, selectedTag, language]);

  const handleRolloverPress = useCallback(() => {
    if (rolloverLockRef.current) return;
    rolloverLockRef.current = true;
    hapticSuccess();
    onRolloverTasks();
    setTimeout(() => {
      rolloverLockRef.current = false;
    }, 500);
  }, [onRolloverTasks]);

  const keyExtractor = useCallback((item: DailyTask) => item.id, []);

  const renderTaskItem = useCallback(
    ({ item }: ListRenderItemInfo<DailyTask>) => (
      <TaskCard
        task={item}
        theme={theme}
        customTags={customTags}
        onToggle={onToggleTask}
        onDelete={handleDeleteRequest}
        onEdit={handleEditRequest}
        onTogglePin={onTogglePin}
        onDeferTask={onDeferTask ? handleDeferForDate : undefined}
        onToggleSubtask={onToggleSubtask}
        onStartFocus={onStartFocus}
        onShowToast={onShowToast}
      />
    ),
    [
      theme,
      customTags,
      onToggleTask,
      handleDeleteRequest,
      handleEditRequest,
      onTogglePin,
      onDeferTask,
      handleDeferForDate,
      onToggleSubtask,
      onStartFocus,
      onShowToast,
    ]
  );

  // Pass memoized React element (not an inline component function) so TaskFilterBar's TextInput keeps focus
  const listHeaderElement = useMemo(
    () => (
      <>
        {/* Overdue Rollover Banner */}
        {overdueCount > 0 && isToday && (
          <TouchableOpacity
            style={[styles.rolloverBanner, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
            onPress={handleRolloverPress}
            activeOpacity={0.75}
            accessibilityRole="button"
          >
            <View style={styles.rolloverLeft}>
              <Ionicons name="time-outline" size={16} color={theme.primary} />
              <Text style={[styles.rolloverText, { color: theme.text }]} numberOfLines={2} maxFontSizeMultiplier={1.5}>
                {t(overdueCount === 1 ? 'today.overdueOne' : 'today.overdueOther', { count: overdueCount })}
              </Text>
            </View>
            <View style={[styles.rolloverPill, { backgroundColor: theme.primaryLight }]}>
              <Text style={[styles.rolloverPillText, { color: theme.primary }]} maxFontSizeMultiplier={1.4}>
                {t('today.rollOver')}
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Progress Summary & Planned Time */}
        {totalTasks > 0 && (
          <View style={styles.summaryRow}>
            <View style={styles.summaryLeft}>
              <Text style={[styles.summaryText, { color: theme.textDim }]} numberOfLines={1} maxFontSizeMultiplier={1.5}>
                {t('today.progressCompleted', { completed: completedTasks, total: totalTasks })}
              </Text>
              {plannedTotalStr && (
                <Text
                  style={[styles.plannedTimeBadge, { color: theme.primary, backgroundColor: theme.primaryLight }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.4}
                >
                  {plannedTotalStr}
                </Text>
              )}
              {completedTasks === totalTasks && (
                <Text style={[styles.perfectBadge, { color: theme.success }]} maxFontSizeMultiplier={1.4}>
                  {t('today.allDone')}
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Task Filter & Search Bar (Only shown if there are tasks) */}
        {totalTasks > 0 && (
          <TaskFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedTag={selectedTag}
            onSelectTag={setSelectedTag}
            theme={theme}
            counts={tagCounts}
            customTags={customTags}
          />
        )}
      </>
    ),
    [
      overdueCount,
      isToday,
      theme,
      handleRolloverPress,
      t,
      totalTasks,
      completedTasks,
      plannedTotalStr,
      searchQuery,
      selectedTag,
      tagCounts,
      customTags,
    ]
  );

  const listEmptyElement = useMemo(() => {
    if (totalTasks > 0) {
      return (
        <View style={[styles.filterEmptyContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={32} color={theme.textDim} style={{ marginBottom: 8 }} />
          <Text style={[styles.filterEmptyTitle, { color: theme.text }]}>{t('today.noMatchingTasks')}</Text>
          <TouchableOpacity
            style={[styles.clearFilterBtn, { backgroundColor: theme.primaryLight, borderColor: theme.border, marginTop: 10 }]}
            onPress={() => {
              hapticLight();
              animateLayout();
              setSearchQuery('');
              setSelectedTag('all');
            }}
            accessibilityRole="button"
          >
            <Text style={[styles.clearFilterText, { color: theme.primary }]}>{t('today.clearFilter')}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>
          {isToday ? t('today.emptyTodayTitle') : t('today.emptyDateTitle')}
        </Text>
        <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>
          {isToday ? t('today.emptyTodaySubtitle') : t('today.emptyDateSubtitle')}
        </Text>
      </View>
    );
  }, [totalTasks, theme, t, isToday]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      {...swipeHandlers}
    >
      {/* Header */}
      <Header
        theme={theme}
        onOpenThemeModal={onOpenThemeModal}
        onOpenSettingsModal={onOpenSettingsModal}
        onOpenSyncModal={onOpenSyncModal}
        onOpenEveningReview={onOpenEveningReview}
        title={isToday ? t('today.title') : format(selectedDate, t('dates.monthDay'), { locale: dateLocale })}
        subtitle={format(selectedDate, t('dates.todaySubtitle'), { locale: dateLocale })}
      />

      {/* Horizontal Day Strip */}
      <DayStrip
        selectedDate={selectedDate}
        todayStr={resolvedTodayStr}
        onSelectDate={handleDateSelect}
        getTaskCountForDate={getTaskCountForDate}
        theme={theme}
      />

      <FlatList
        style={styles.list}
        data={filteredTasks}
        keyExtractor={keyExtractor}
        renderItem={renderTaskItem}
        ListHeaderComponent={listHeaderElement}
        ListEmptyComponent={listEmptyElement}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding, paddingBottom: listBottomPadding },
          contentMaxWidth ? { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' } : null,
        ]}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={50}
      />

      {/* Floating Action Button (+) */}
      <TouchableOpacity
        style={[
          styles.fab,
          {
            backgroundColor: theme.primary,
            borderColor: withAlpha('#ffffff', theme.isDark ? 0.22 : 0.28),
            right:
              isTablet && contentMaxWidth
                ? Math.max(24, Math.round((viewportWidth - contentMaxWidth) / 2) + horizontalPadding)
                : 20,
          },
        ]}
        onPress={() => {
          hapticLight();
          setIsAddModalOpen(true);
        }}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('today.a11yAddTask')}
      >
        <Ionicons name="add" size={28} color={theme.onPrimary} />
      </TouchableOpacity>

      {/* Add Task Modal */}
      <AddTaskModal
        visible={isAddModalOpen}
        selectedDateStr={selectedDateStr}
        theme={theme}
        onClose={() => setIsAddModalOpen(false)}
        onAddTask={onAddTask}
      />

      {/* Edit Task Modal */}
      <EditTaskModal
        visible={taskToEdit !== null}
        task={taskToEdit}
        theme={theme}
        onClose={() => setTaskToEdit(null)}
        onSave={onEditTask}
      />

      {/* Delete Task Modal */}
      <DeleteTaskModal
        visible={taskToDelete !== null}
        task={taskToDelete}
        selectedDateStr={selectedDateStr}
        theme={theme}
        onClose={() => setTaskToDelete(null)}
        onDeleteSingle={onDeleteSingle}
        onDeleteInstance={onDeleteInstance}
        onDeleteFuture={onDeleteFuture}
      />

      {/* Evening Review Modal */}
      {onCloseEveningReview && (
        <EveningReviewModal
          isOpen={isEveningReviewOpen}
          onClose={onCloseEveningReview}
          theme={theme}
          completedTasks={completedTasks}
          totalTasks={totalTasks}
          focusSeconds={todayFocusSeconds}
          overdueCount={overdueCount}
          onRollover={onRolloverTasks}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  rolloverBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  rolloverLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  rolloverText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  rolloverPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  rolloverPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flex: 1,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  plannedTimeBadge: {
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
  perfectBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 28,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 5,
  },
  filterEmptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 10,
  },
  filterEmptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  clearFilterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  clearFilterText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
