import { useMemo } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { RecurrenceType, Subtask, TaskTag } from '../../types';
import { ThemeColors } from '../../constants/colors';
import { useTranslation } from '../../i18n';
import { SwipeableBottomSheet } from '../common/SwipeableBottomSheet';
import { TaskFormSheet } from './TaskFormSheet';

interface AddTaskModalProps {
  visible: boolean;
  selectedDateStr: string;
  theme: ThemeColors;
  onClose: () => void;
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
}

export function AddTaskModal(props: AddTaskModalProps) {
  if (!props.visible) return null;
  return <AddTaskModalContent {...props} />;
}

function AddTaskModalContent({
  visible,
  selectedDateStr,
  theme,
  onClose,
  onAddTask,
}: AddTaskModalProps) {
  const { t, dateLocale } = useTranslation();

  const formattedDate = useMemo(() => {
    const parsed = parseISO(selectedDateStr);
    if (!isValid(parsed)) return selectedDateStr;
    return format(parsed, t('dates.fullDate'), { locale: dateLocale });
  }, [selectedDateStr, t, dateLocale]);

  return (
    <SwipeableBottomSheet
      visible={visible}
      onClose={onClose}
      theme={theme}
      maxHeight="88%"
      useKeyboardAvoiding
    >
      {visible && (
        <TaskFormSheet
          mode="create"
          theme={theme}
          sheetTitle={t('tasks.addTitle')}
          sheetSubtitle={formattedDate}
          titlePlaceholder={t('tasks.titlePlaceholder')}
          submitLabel={t('tasks.addTaskButton')}
          closeAccessibilityLabel={t('tasks.a11yCloseAdd')}
          autoFocusTitle
          onFallbackClose={onClose}
          onSubmit={payload => {
            onAddTask(
              payload.title,
              selectedDateStr,
              payload.recurrence,
              payload.tag,
              payload.subtasks,
              payload.estimatedMinutes,
              payload.isPinned,
              payload.notes || undefined,
              payload.reminderTime
            );
          }}
        />
      )}
    </SwipeableBottomSheet>
  );
}
