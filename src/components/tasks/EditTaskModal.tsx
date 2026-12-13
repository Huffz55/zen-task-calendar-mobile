import { DailyTask, RecurrenceType, Subtask, TaskTag } from '../../types';
import { ThemeColors } from '../../constants/colors';
import { useTranslation } from '../../i18n';
import { SwipeableBottomSheet } from '../common/SwipeableBottomSheet';
import { TaskFormSheet } from './TaskFormSheet';

interface EditTaskModalProps {
  visible: boolean;
  task: DailyTask | null;
  theme: ThemeColors;
  onClose: () => void;
  onSave: (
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
}

export function EditTaskModal(props: EditTaskModalProps) {
  if (!props.visible || !props.task) return null;
  return <EditTaskModalContent {...props} task={props.task} />;
}

function EditTaskModalContent({
  visible,
  task,
  theme,
  onClose,
  onSave,
}: Omit<EditTaskModalProps, 'task'> & { task: DailyTask }) {
  const { t } = useTranslation();

  return (
    <SwipeableBottomSheet
      visible={visible}
      onClose={onClose}
      theme={theme}
      maxHeight="88%"
      useKeyboardAvoiding
    >
      {visible && task && (
        <TaskFormSheet
          key={task.taskId}
          mode="edit"
          theme={theme}
          sheetTitle={t('tasks.editTitle')}
          sheetSubtitle={
            task.recurrence !== 'none'
              ? t('tasks.recurringLabel', {
                  recurrence: t(`tasks.recurrence.${task.recurrence}`),
                })
              : t('tasks.singleTaskLabel')
          }
          titlePlaceholder={t('tasks.editTitlePlaceholder')}
          submitLabel={t('tasks.saveChangesButton')}
          closeAccessibilityLabel={t('tasks.a11yCloseEdit')}
          autoFocusTitle={false}
          initialValues={{
            title: task.title,
            notes: task.notes ?? '',
            tag: task.tag,
            recurrence: task.recurrence,
            estimatedMinutes: task.estimatedMinutes,
            isPinned: task.isPinned ?? false,
            reminderTime: task.reminderTime,
            subtasks: task.subtasks,
          }}
          onFallbackClose={onClose}
          onSubmit={payload => {
            onSave(
              task.taskId,
              payload.title,
              payload.tag,
              payload.subtasks,
              payload.estimatedMinutes,
              payload.isPinned,
              payload.notes,
              payload.reminderTime ?? null,
              payload.recurrence
            );
          }}
        />
      )}
    </SwipeableBottomSheet>
  );
}
