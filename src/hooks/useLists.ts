import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { CustomList, ListItem } from '../types';
import { IListStorage, defaultListStorage } from '../services/storage/taskStorage';
import { springLayout } from '../utils/animations';
import { generateSecureId as generateUniqueId } from '../utils/cryptoRandom';

export function useLists(storage: IListStorage = defaultListStorage) {
  const [lists, setLists] = useState<CustomList[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const skipNextSaveRef = useRef(true);
  const pendingSaveRef = useRef<CustomList[] | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;
    storage.loadLists().then(loaded => {
      if (mounted) {
        skipNextSaveRef.current = true;
        setLists(loaded);
        setIsLoaded(true);
      }
    });
    return () => { mounted = false; };
  }, [storage]);

  useEffect(() => {
    if (!isLoaded) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    pendingSaveRef.current = lists;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const toSave = pendingSaveRef.current;
      pendingSaveRef.current = null;
      if (toSave !== null) {
        void storage.saveLists(toSave);
      }
    }, 180);
  }, [lists, isLoaded, storage]);

  useEffect(() => {
    const flushPendingSave = () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const toSave = pendingSaveRef.current;
      if (toSave !== null) {
        pendingSaveRef.current = null;
        void storage.saveLists(toSave);
      }
    };

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState !== 'active') {
        flushPendingSave();
      }
    });

    return () => {
      subscription.remove();
      flushPendingSave();
    };
  }, [storage]);

  // Real-time cloud subscription
  useEffect(() => {
    if (storage.subscribeLists) {
      const unsubscribe = storage.subscribeLists((remoteLists) => {
        skipNextSaveRef.current = true;
        setLists(remoteLists);
      });
      return unsubscribe;
    }
  }, [storage]);

  const addList = useCallback((title: string, folder?: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const cleanFolder = folder?.trim();
    const newList: CustomList = {
      id: generateUniqueId(),
      title: trimmed,
      ...(cleanFolder ? { folder: cleanFolder } : {}),
      items: [],
    };
    springLayout();
    setLists(prev => [...prev, newList]);
    return newList;
  }, []);

  const updateListFolder = useCallback((listId: string, folder?: string) => {
    const cleanFolder = folder?.trim();
    springLayout();
    setLists(prev =>
      prev.map(list =>
        list.id === listId
          ? { ...list, folder: cleanFolder || undefined }
          : list
      )
    );
  }, []);

  const deleteList = useCallback((listId: string) => {
    springLayout();
    setLists(prev => prev.filter(l => l.id !== listId));
  }, []);

  const removeFolderFromLists = useCallback((folderName: string) => {
    const clean = folderName.trim();
    if (!clean) return;
    springLayout();
    setLists(prev =>
      prev.map(list =>
        list.folder === clean ? { ...list, folder: undefined } : list
      )
    );
  }, []);

  const deleteListsByFolder = useCallback((folderName: string) => {
    const clean = folderName.trim();
    if (!clean) return;
    springLayout();
    setLists(prev => prev.filter(list => list.folder !== clean));
  }, []);

  const restoreList = useCallback((list: CustomList) => {
    setLists(prev => {
      if (prev.some(l => l.id === list.id)) {
        return prev.map(l => l.id === list.id ? list : l);
      }
      return [...prev, list];
    });
  }, []);

  const restoreLists = useCallback((listsToRestore: CustomList[]) => {
    if (listsToRestore.length === 0) return;
    setLists(prev => {
      const byId = new Map(listsToRestore.map(item => [item.id, item]));
      const updated = prev.map(item => byId.get(item.id) ?? item);
      const existingIds = new Set(prev.map(item => item.id));
      const missing = listsToRestore.filter(item => !existingIds.has(item.id));
      return [...updated, ...missing];
    });
  }, []);

  const addListItem = useCallback((listId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    springLayout();
    setLists(prev => prev.map(list => {
      if (list.id === listId) {
        const newItem: ListItem = {
          id: generateUniqueId(),
          text: trimmed,
          completed: false,
        };
        return { ...list, items: [...list.items, newItem] };
      }
      return list;
    }));
  }, []);

  const deleteListItem = useCallback((listId: string, itemId: string) => {
    springLayout();
    setLists(prev => prev.map(list => {
      if (list.id === listId) {
        return { ...list, items: list.items.filter(item => item.id !== itemId) };
      }
      return list;
    }));
  }, []);

  const toggleListItem = useCallback((listId: string, itemId: string) => {
    springLayout();
    setLists(prev => prev.map(list => {
      if (list.id === listId) {
        return {
          ...list,
          items: list.items.map(item =>
            item.id === itemId ? { ...item, completed: !item.completed } : item
          ),
        };
      }
      return list;
    }));
  }, []);

  const clearAllLists = useCallback(() => {
    springLayout();
    setLists([]);
  }, []);

  return {
    lists,
    isLoaded,
    addList,
    updateListFolder,
    clearAllLists,
    deleteList,
    removeFolderFromLists,
    deleteListsByFolder,
    restoreList,
    restoreLists,
    addListItem,
    deleteListItem,
    toggleListItem,
  };
}
