import { useCallback } from 'react';
import {
  useListsContext,
  useModalOverlayActions,
  useTheme,
  useToastActions,
} from '../../context/AppContext';
import { ListsScreen } from '../../screens/ListsScreen';
import { useTranslation } from '../../i18n';

export default function ListsRoute() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { showToast } = useToastActions();
  const { setIsThemeModalOpen, setIsSettingsModalOpen, setIsSyncModalOpen } =
    useModalOverlayActions();
  const {
    lists,
    unscheduledTasks,
    toggleTaskCompletion,
    handleSingleDelete,
    workspaceResetCount,
    addList,
    updateListFolder,
    removeFolderFromLists,
    deleteListsByFolder,
    restoreLists,
    handleDeleteList,
    addListItem,
    deleteListItem,
    toggleListItem,
  } = useListsContext();

  const handleAddList = useCallback(
    (title: string, folder?: string) => {
      addList(title, folder);
      showToast({
        type: 'success',
        title: t('toasts.listCreatedTitle'),
        message: t('toasts.listCreatedMessage', { title }),
      });
    },
    [addList, showToast, t]
  );

  const handleOpenThemeModal = useCallback(() => setIsThemeModalOpen(true), [setIsThemeModalOpen]);
  const handleOpenSettingsModal = useCallback(() => setIsSettingsModalOpen(true), [setIsSettingsModalOpen]);
  const handleOpenSyncModal = useCallback(() => setIsSyncModalOpen(true), [setIsSyncModalOpen]);

  return (
    <ListsScreen
      theme={theme}
      lists={lists}
      unscheduledTasks={unscheduledTasks}
      onToggleUnscheduledTask={toggleTaskCompletion}
      onDeleteUnscheduledTask={handleSingleDelete}
      workspaceResetCount={workspaceResetCount}
      onAddList={handleAddList}
      onUpdateListFolder={updateListFolder}
      onRemoveFolderFromLists={removeFolderFromLists}
      onDeleteListsByFolder={deleteListsByFolder}
      onRestoreLists={restoreLists}
      onDeleteList={handleDeleteList}
      onShowToast={showToast}
      onAddItem={addListItem}
      onDeleteItem={deleteListItem}
      onToggleItem={toggleListItem}
      onOpenThemeModal={handleOpenThemeModal}
      onOpenSettingsModal={handleOpenSettingsModal}
      onOpenSyncModal={handleOpenSyncModal}
    />
  );
}
