import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { ThemeColors } from '../constants/colors';
import { Header } from '../components/common/Header';
import { CalendarGrid } from '../components/calendar/CalendarGrid';
import { TaskCard } from '../components/tasks/TaskCard';
import { AddTaskModal } from '../components/tasks/AddTaskModal';
import { DeleteTaskModal } from '../components/tasks/DeleteTaskModal';
import { EditTaskModal } from '../components/tasks/EditTaskModal';
import { TaskFilterBar } from '../components/tasks/TaskFilterBar';
import { format } from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { hapticLight } from '../hooks/useHaptics';
import { animateLayout } from '../utils/animations';
import { computeListBottomPadding } from '../utils/bottomSheetLayout';
import { normalizeSearchText } from '../utils/localeText';
import { useSwipeTabNavigation } from '../hooks/useSwipeTabNavigation';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useTranslation } from '../i18n';

interface CalendarScreenProps {
  theme: ThemeColors;
  customTags?: CustomTag[];
  selectedDate: Date;
  todayStr?: string;
  onSelectDate: (date: Date) => void;
  getTasksForDate: (dateStr: string) => DailyTask[];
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
  onOpenSettingsModal?: () => void;
  onOpenSyncModal?: () => void;
}

export function CalendarScreen({
  theme,
  customTags,
  selectedDate,
  todayStr,
  onSelectDate,
  getTasksForDate,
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
}: CalendarScreenProps) {
  const { t, language, dateLocale } = useTranslation();
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useResponsiveLayout();
  const listBottomPadding = computeListBottomPadding({
    bottomInset: insets.bottom,
    hasFab: false,
  });
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<DailyTask | null>(null);
  const [taskToEdit, setTaskToEdit] = useState<DailyTask | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<TaskTag | 'all'>('all');

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
  const dayTasks = useMemo(() => getTasksForDate(selectedDateStr), [getTasksForDate, selectedDateStr]);

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = { all: dayTasks.length };
    for (const t of dayTasks) {
      if (t.tag) {
        counts[t.tag] = (counts[t.tag] || 0) + 1;
      }
    }
    return counts;
  }, [dayTasks]);

  const filteredTasks = useMemo(() => {
    const q = normalizeSearchText(searchQuery, language);
    return dayTasks.filter(task => {
      const matchesSearch =
        q === '' ||
        normalizeSearchText(task.title, language).includes(q) ||
        (task.notes ? normalizeSearchText(task.notes, language).includes(q) : false);
      const matchesTag = selectedTag === 'all' || task.tag === selectedTag;
      return matchesSearch && matchesTag;
    });
  }, [dayTasks, searchQuery, selectedTag, language]);

  const handleSelectDateSmooth = useCallback(
    (date: Date) => {
      animateLayout();
      onSelectDate(date);
    },
    [onSelectDate]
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

  const swipeHandlers = useSwipeTabNavigation('calendar');

  const keyExtractor = useCallback((item: DailyTask) => item.id, []);

  const renderTaskItem = useCallback(
    ({ item }: ListRenderItemInfo<DailyTask>) => (
      <View style={styles.taskItemWrap}>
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
      </View>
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

  // Memoized React element preserves TextInput focus inside TaskFilterBar across re-renders
  const listHeaderElement = useMemo(
    () => (
      <>
        {/* Month Calendar Grid */}
        <CalendarGrid
          selectedDate={selectedDate}
          todayStr={todayStr}
          onSelectDate={handleSelectDateSmooth}
          getTaskCountForDate={getTaskCountForDate}
          theme={theme}
        />

        {/* Selected Day Agenda Header */}
        <View style={styles.agendaHeader}>
          <View style={styles.agendaTitleWrap}>
            <Text style={[styles.agendaTitle, { color: theme.text }]} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.35}>
              {format(selectedDate, t('dates.fullWeekdayMonthDay'), { locale: dateLocale })}
            </Text>
            <Text style={[styles.agendaSubtitle, { color: theme.textDim }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
              {t(
                dayTasks.length === 1 ? 'calendar.agendaPlannedOne' : 'calendar.agendaPlannedOther',
                { count: dayTasks.length }
              )}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: theme.primaryLight, borderColor: theme.border }]}
            onPress={() => {
              hapticLight();
              setIsAddModalOpen(true);
            }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={16} color={theme.primary} />
            <Text style={[styles.addBtnText, { color: theme.primary }]} maxFontSizeMultiplier={1.35}>
              {t('common.add')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Filter Bar */}
        {dayTasks.length > 0 && (
          <View style={styles.filterWrapper}>
            <TaskFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedTag={selectedTag}
              onSelectTag={setSelectedTag}
              theme={theme}
              counts={tagCounts}
              customTags={customTags}
            />
          </View>
        )}
      </>
    ),
    [
      selectedDate,
      todayStr,
      handleSelectDateSmooth,
      getTaskCountForDate,
      theme,
      t,
      dateLocale,
      dayTasks.length,
      searchQuery,
      selectedTag,
      tagCounts,
      customTags,
    ]
  );

  const listEmptyElement = useMemo(() => {
    if (dayTasks.length > 0) {
      return (
        <View style={styles.taskItemWrap}>
          <View style={[styles.filterEmptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="search-outline" size={28} color={theme.textDim} style={{ marginBottom: 6 }} />
            <Text style={[styles.filterEmptyTitle, { color: theme.text }]}>{t('calendar.noMatchingTasks')}</Text>
            <TouchableOpacity
              style={[styles.clearBtn, { backgroundColor: theme.primaryLight, borderColor: theme.border }]}
              onPress={() => {
                hapticLight();
                animateLayout();
                setSearchQuery('');
                setSelectedTag('all');
              }}
              accessibilityRole="button"
            >
              <Text style={[styles.clearBtnText, { color: theme.primary }]}>{t('calendar.clearFilter')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>
          {t('calendar.emptyDateTitle')}
        </Text>
        <Text style={[styles.emptySubtitle, { color: theme.textMuted }]} numberOfLines={2}>
          {t('calendar.emptyDateSubtitle')}
        </Text>
      </View>
    );
  }, [dayTasks.length, theme, t]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      {...swipeHandlers}
    >
      <Header
        theme={theme}
        onOpenThemeModal={onOpenThemeModal}
        onOpenSettingsModal={onOpenSettingsModal}
        onOpenSyncModal={onOpenSyncModal}
        title={t('calendar.title')}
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
          { paddingBottom: listBottomPadding },
          contentMaxWidth ? { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' } : null,
        ]}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={50}
      />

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
    paddingTop: 10,
  },
  agendaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 6,
    marginBottom: 12,
  },
  agendaTitleWrap: {
    flex: 1,
    marginRight: 12,
  },
  agendaTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  agendaSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  taskItemWrap: {
    paddingHorizontal: 20,
  },
  emptyContainer: {
    paddingVertical: 36,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 4,
  },
  filterWrapper: {
    paddingHorizontal: 20,
  },
  filterEmptyCard: {
    padding: 22,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterEmptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
  },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
