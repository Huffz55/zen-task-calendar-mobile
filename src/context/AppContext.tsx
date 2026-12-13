import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, format, startOfDay } from 'date-fns';
import { router } from 'expo-router';

import { AppTheme, AppToast, Task, CustomList, CustomTag, BuiltinTaskTag, TaskTag, RecurrenceType, DailyTask, Subtask } from '../types';
import { TAGS, normalizeTagId } from '../constants/tags';
import { THEMES, ThemeColors } from '../constants/colors';
import { createTaskCountLookup } from '../utils/taskSchedule';
import { defaultTaskStorage, THEME_STORAGE_KEY, CUSTOM_TAGS_STORAGE_KEY, clearAllWorkspaceData } from '../services/storage/taskStorage';
import { defaultNotificationService } from '../services/notifications/notificationService';
import {
  createReminderCoordinator,
  DEFAULT_EVENING_TIME,
  DEFAULT_MORNING_TIME,
} from '../services/notifications/reminderScheduler';
import { createTaskReminderCoordinator } from '../services/notifications/taskReminderScheduler';
import { pauseAudioForBackground, playBambooTap, resumeAudioFromBackground } from '../services/audio/audioService';
import {
  defaultBackupService,
  type ExportDeliveryMode,
  type ExportResult,
} from '../services/storage/backupService';
import { validateCustomTag, safeJsonParse, sanitizeText } from '../services/validation/validator';

import { useTasks } from '../hooks/useTasks';
import { useLists } from '../hooks/useLists';
import { useZenTimer } from '../hooks/useZenTimer';
import { DEFAULT_FOCUS_MINUTES } from '../utils/zenTimerPersistence';
import { useFocusStats, DayFocusStat, HeatmapDay } from '../hooks/useFocusStats';
import { hapticSuccess, hapticWarning } from '../hooks/useHaptics';
import {
  LANGUAGE_STORAGE_KEY,
  LanguageContext,
  isLanguagePreference,
  resolveActiveLanguage,
  resolveDeviceLanguage,
  setCurrentActiveLanguage,
  translate,
  type AppLanguage,
  type LanguagePreference,
} from '../i18n';

interface AppContextValue {
  // Language
  language: AppLanguage;

  // Theme
  theme: ThemeColors;
  currentThemeKey: AppTheme;
  setTheme: (theme: AppTheme) => void;
  isThemeModalOpen: boolean;
  setIsThemeModalOpen: (open: boolean) => void;
  autoNightShift: boolean;
  toggleAutoNightShift: (enabled: boolean) => void;

  // Settings & Backup
  isHydrated: boolean;
  workspaceResetCount: number;
  morningBriefingEnabled: boolean;
  eveningReviewEnabled: boolean;
  morningTime: string;
  eveningTime: string;
  toggleMorningBriefing: (enabled: boolean) => Promise<boolean>;
  toggleEveningReview: (enabled: boolean) => Promise<boolean>;
  updateMorningTime: (timeStr: string) => Promise<void>;
  updateEveningTime: (timeStr: string) => Promise<void>;
  isSettingsModalOpen: boolean;
  setIsSettingsModalOpen: (open: boolean) => void;
  isSyncModalOpen: boolean;
  setIsSyncModalOpen: (open: boolean) => void;
  handleExportBackup: (mode?: ExportDeliveryMode) => Promise<ExportResult>;
  handleImportBackup: () => Promise<void>;
  handleClearAllData: () => Promise<void>;

  // Focus Stats
  focusStats: {
    totalFocusSeconds: number;
    totalSessionsCount: number;
    todayFocusSeconds: number;
    weeklyDays: DayFocusStat[];
    maxDaySeconds: number;
    heatmapDays?: HeatmapDay[];
  };
  activeFocusTask: { id: string; title: string } | null;
  setActiveFocusTask: (task: { id: string; title: string } | null) => void;
  startTaskFocus: (task: { id: string; title: string }) => void;
  isFocusedTaskCompletedToday: boolean;
  canCompleteFocusTask: boolean;
  completeActiveFocusTask: () => void;
  dismissFocusTaskCompletion: () => void;
  isEveningReviewOpen: boolean;
  setIsEveningReviewOpen: (open: boolean) => void;
  isZenBreathingOpen: boolean;
  setIsZenBreathingOpen: (open: boolean) => void;

  // Toast
  toast: AppToast | null;
  showToast: (t: AppToast) => void;
  dismissToast: () => void;

  // Date selection
  selectedDate: Date;
  setSelectedDate: (date: Date) => void;
  selectedDateStr: string;
  todayStr: string;

  // Tasks Engine
  tasks: Task[];
  currentDayTasks: DailyTask[];
  currentStreak: number;
  overdueCount: number;
  addTask: (
    title: string,
    date: string,
    recurrence?: RecurrenceType,
    tag?: TaskTag,
    subtasks?: Subtask[],
    estimatedMinutes?: number,
    isPinned?: boolean,
    notes?: string,
    reminderTime?: string
  ) => Task;
  toggleTaskCompletion: (taskId: string, dateStr: string) => void;
  togglePinTask: (taskId: string) => void;
  unscheduledTasks: Task[];
  deferTaskToTomorrow: (taskId: string, currentDateStr: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  getTasksForDate: (dateStr: string) => DailyTask[];
  getTaskCountForDate: (dateStr: string) => number;
  handleSingleDelete: (taskId: string) => void;
  handleInstanceDelete: (taskId: string, dateStr: string) => void;
  handleFutureDelete: (taskId: string, dateStr: string) => void;
  handleEditTask: (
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
  handleRollover: () => void;

  // Lists Engine
  lists: CustomList[];
  addList: (title: string, folder?: string) => CustomList | undefined;
  updateListFolder: (listId: string, folder?: string) => void;
  removeFolderFromLists: (folderName: string) => void;
  deleteListsByFolder: (folderName: string) => void;
  restoreLists: (listsToRestore: CustomList[]) => void;
  addListItem: (listId: string, text: string) => void;
  deleteListItem: (listId: string, itemId: string) => void;
  toggleListItem: (listId: string, itemId: string) => void;
  handleDeleteList: (listId: string) => void;

  // Custom Tags Engine
  customTags: CustomTag[];
  addCustomTag: (label: string, color: string) => TaskTag | null;

  // Zen Focus Timer Engine (boolean flag stays in AppContext; high-freq ticks live in TimerContext)
  hasActiveTimerSession: boolean;
}

interface TimerContextValue {
  timeLeft: number;
  initialTime: number;
  isTimerRunning: boolean;
  hasCompletedSession: boolean;
  toggleTimer: () => void;
  resetTimer: () => void;
  setTimerMinutes: (minutes: number) => void;
  finishEarlySession: () => void;
  clearCompletedSession: () => void;
}

interface ThemeContextValue {
  theme: ThemeColors;
  currentThemeKey: AppTheme;
  setTheme: (theme: AppTheme) => void;
  autoNightShift: boolean;
  toggleAutoNightShift: (enabled: boolean) => void;
}

interface ToastActionsContextValue {
  showToast: (t: AppToast) => void;
  dismissToast: () => void;
}

interface ModalOverlayStateContextValue {
  isThemeModalOpen: boolean;
  isSettingsModalOpen: boolean;
  isSyncModalOpen: boolean;
  isEveningReviewOpen: boolean;
  isZenBreathingOpen: boolean;
}

interface ModalOverlayActionsContextValue {
  setIsThemeModalOpen: (open: boolean) => void;
  setIsSettingsModalOpen: (open: boolean) => void;
  setIsSyncModalOpen: (open: boolean) => void;
  setIsEveningReviewOpen: (open: boolean) => void;
  setIsZenBreathingOpen: (open: boolean) => void;
}

interface FocusContextValue {
  focusStats: {
    totalFocusSeconds: number;
    totalSessionsCount: number;
    todayFocusSeconds: number;
    weeklyDays: DayFocusStat[];
    maxDaySeconds: number;
    heatmapDays?: HeatmapDay[];
  };
  activeFocusTask: { id: string; title: string } | null;
  setActiveFocusTask: (task: { id: string; title: string } | null) => void;
  startTaskFocus: (task: { id: string; title: string }) => void;
  isFocusedTaskCompletedToday: boolean;
  canCompleteFocusTask: boolean;
  completeActiveFocusTask: () => void;
  dismissFocusTaskCompletion: () => void;
  hasActiveTimerSession: boolean;
}

interface ListsContextValue {
  lists: CustomList[];
  workspaceResetCount: number;
  unscheduledTasks: Task[];
  addList: (title: string, folder?: string) => CustomList | undefined;
  updateListFolder: (listId: string, folder?: string) => void;
  removeFolderFromLists: (folderName: string) => void;
  deleteListsByFolder: (folderName: string) => void;
  restoreLists: (listsToRestore: CustomList[]) => void;
  addListItem: (listId: string, text: string) => void;
  deleteListItem: (listId: string, itemId: string) => void;
  toggleListItem: (listId: string, itemId: string) => void;
  handleDeleteList: (listId: string) => void;
  toggleTaskCompletion: (taskId: string, dateStr: string) => void;
  handleSingleDelete: (taskId: string) => void;
}

interface TasksContextValue {
  tasks: Task[];
  currentDayTasks: DailyTask[];
  currentStreak: number;
  overdueCount: number;
  selectedDate: Date;
  setSelectedDate: (date: Date) => void;
  selectedDateStr: string;
  todayStr: string;
  customTags: CustomTag[];
  addCustomTag: (label: string, color: string) => TaskTag | null;
  addTask: AppContextValue['addTask'];
  toggleTaskCompletion: AppContextValue['toggleTaskCompletion'];
  togglePinTask: AppContextValue['togglePinTask'];
  deferTaskToTomorrow: AppContextValue['deferTaskToTomorrow'];
  toggleSubtask: AppContextValue['toggleSubtask'];
  getTasksForDate: AppContextValue['getTasksForDate'];
  getTaskCountForDate: AppContextValue['getTaskCountForDate'];
  handleSingleDelete: AppContextValue['handleSingleDelete'];
  handleInstanceDelete: AppContextValue['handleInstanceDelete'];
  handleFutureDelete: AppContextValue['handleFutureDelete'];
  handleEditTask: AppContextValue['handleEditTask'];
  handleRollover: AppContextValue['handleRollover'];
}

interface SettingsContextValue {
  isHydrated: boolean;
  morningBriefingEnabled: boolean;
  eveningReviewEnabled: boolean;
  morningTime: string;
  eveningTime: string;
  toggleMorningBriefing: (enabled: boolean) => Promise<boolean>;
  toggleEveningReview: (enabled: boolean) => Promise<boolean>;
  updateMorningTime: (timeStr: string) => Promise<void>;
  updateEveningTime: (timeStr: string) => Promise<void>;
  handleExportBackup: (mode?: ExportDeliveryMode) => Promise<ExportResult>;
  handleImportBackup: () => Promise<void>;
  handleClearAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
const TimerContext = createContext<TimerContextValue | null>(null);
const ThemeContext = createContext<ThemeContextValue | null>(null);
const ToastStateContext = createContext<AppToast | null>(null);
const ToastActionsContext = createContext<ToastActionsContextValue | null>(null);
const ModalOverlayStateContext = createContext<ModalOverlayStateContextValue | null>(null);
const ModalOverlayActionsContext = createContext<ModalOverlayActionsContextValue | null>(null);
const FocusContext = createContext<FocusContextValue | null>(null);
const ListsContext = createContext<ListsContextValue | null>(null);
const TasksContext = createContext<TasksContextValue | null>(null);
const SettingsContext = createContext<SettingsContextValue | null>(null);

const AUTO_NIGHT_STORAGE_KEY = '@noteapp_auto_night_shift';

export function AppProvider({ children }: { children: ReactNode }) {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [languagePreference, setLanguagePreferenceState] = useState<LanguagePreference>('system');
  const [deviceLanguage, setDeviceLanguage] = useState<AppLanguage>(() => resolveDeviceLanguage());
  const [daytimeThemeKey, setDaytimeThemeKey] = useState<AppTheme>('matcha');
  const [autoNightShift, setAutoNightShift] = useState(false);
  const [customTags, setCustomTags] = useState<CustomTag[]>([]);
  const [morningBriefingEnabled, setMorningBriefingEnabled] = useState(false);
  const [eveningReviewEnabled, setEveningReviewEnabled] = useState(false);
  const [morningTime, setMorningTime] = useState(DEFAULT_MORNING_TIME);
  const [eveningTime, setEveningTime] = useState(DEFAULT_EVENING_TIME);
  const [isPrefsLoaded, setIsPrefsLoaded] = useState(false);
  const [workspaceResetCount, setWorkspaceResetCount] = useState(0);
  const [isNightTime, setIsNightTime] = useState(() => {
    const h = new Date().getHours();
    return h >= 20 || h < 7;
  });
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [toast, setToast] = useState<AppToast | null>(null);
  const [isAppForeground, setIsAppForeground] = useState(() => AppState.currentState === 'active');
  const [todayStr, setTodayStr] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));

  const language = useMemo<AppLanguage>(
    () => resolveActiveLanguage(languagePreference, deviceLanguage),
    [languagePreference, deviceLanguage]
  );

  useEffect(() => {
    setCurrentActiveLanguage(language);
  }, [language]);

  const reminderCoordinatorRef = useRef(
    createReminderCoordinator(AsyncStorage, defaultNotificationService)
  );
  const taskReminderCoordinatorRef = useRef(
    createTaskReminderCoordinator(defaultNotificationService)
  );

  // Focus sessions and analytics engine (refreshes across local midnight via todayStr)
  const { stats: focusStats, isLoaded: isFocusLoaded, recordSession: recordFocusSession, clearAllSessions } = useFocusStats(todayStr);

  // Load theme, auto night, custom tags, language, and notification preferences atomically
  useEffect(() => {
    let mounted = true;
    Promise.all([
      AsyncStorage.getItem(THEME_STORAGE_KEY).catch(() => null),
      AsyncStorage.getItem(AUTO_NIGHT_STORAGE_KEY).catch(() => null),
      AsyncStorage.getItem(CUSTOM_TAGS_STORAGE_KEY).catch(() => null),
      AsyncStorage.getItem(LANGUAGE_STORAGE_KEY).catch(() => null),
      reminderCoordinatorRef.current.loadPreferences(),
    ])
      .then(([savedTheme, savedAutoNight, savedTags, savedLanguage, reminderPrefs]) => {
        if (!mounted) return;
        if (savedTheme && savedTheme in THEMES) {
          setDaytimeThemeKey(savedTheme as AppTheme);
        }
        if (savedAutoNight !== null) {
          setAutoNightShift(savedAutoNight === 'true');
        }
        if (savedTags) {
          const parsed = safeJsonParse<unknown>(savedTags);
          if (Array.isArray(parsed)) {
            const valid = parsed.map(validateCustomTag).filter((t): t is CustomTag => t !== null).slice(0, 50);
            setCustomTags(valid);
          }
        }
        if (isLanguagePreference(savedLanguage)) {
          setLanguagePreferenceState(savedLanguage);
          setCurrentActiveLanguage(resolveActiveLanguage(savedLanguage, resolveDeviceLanguage()));
        }
        setMorningBriefingEnabled(reminderPrefs.morningBriefingEnabled);
        setEveningReviewEnabled(reminderPrefs.eveningReviewEnabled);
        setMorningTime(reminderPrefs.morningTime);
        setEveningTime(reminderPrefs.eveningTime);
      })
      .finally(() => {
        if (mounted) {
          setIsPrefsLoaded(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Pause/resume active audio, track foreground state, and refresh OS locale safely on AppState transitions
  useEffect(() => {
    let previousState: AppStateStatus = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setIsAppForeground(nextState === 'active');
      if (nextState === 'background' && previousState !== 'background') {
        pauseAudioForBackground();
      } else if (nextState === 'active' && previousState === 'background') {
        resumeAudioFromBackground();
        setDeviceLanguage(resolveDeviceLanguage());
      } else if (nextState === 'active') {
        setDeviceLanguage(resolveDeviceLanguage());
      }
      previousState = nextState;
    });
    return () => subscription.remove();
  }, []);

  const addCustomTag = useCallback((label: string, color: string): TaskTag | null => {
    const cleanLabel = sanitizeText(label, 24).replace(/[\r\n]/g, '');
    const id = normalizeTagId(cleanLabel);
    const cleanColor = /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? color.trim() : '#357848';
    if (!cleanLabel || !id) return null;
    if (id in TAGS) return id as BuiltinTaskTag;

    setCustomTags(prev => {
      const exists = prev.some(t => t.id === id);
      const next = exists
        ? prev.map(t => (t.id === id ? { ...t, label: cleanLabel, color: cleanColor } : t))
        : [...prev.slice(-49), { id, label: cleanLabel, color: cleanColor }];
      AsyncStorage.setItem(CUSTOM_TAGS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    return id as TaskTag;
  }, []);

  // Check night hours only when autoNightShift is enabled AND app is in foreground (zero background CPU wakeups)
  useEffect(() => {
    if (!autoNightShift || !isAppForeground) return;
    const checkNight = () => {
      const h = new Date().getHours();
      const night = h >= 20 || h < 7;
      setIsNightTime(prev => (prev !== night ? night : prev));
    };
    checkNight();
    const interval = setInterval(checkNight, 60000);
    return () => clearInterval(interval);
  }, [autoNightShift, isAppForeground]);

  const showToast = useCallback((t: AppToast) => {
    setToast(t);
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const toggleAutoNightShift = useCallback((enabled: boolean) => {
    setAutoNightShift(enabled);
    AsyncStorage.setItem(AUTO_NIGHT_STORAGE_KEY, String(enabled)).catch(() => {});
    showToast({
      type: 'info',
      title: translate(language, enabled ? 'toasts.autoNightOnTitle' : 'toasts.autoNightOffTitle'),
      message: translate(language, enabled ? 'toasts.autoNightOnMessage' : 'toasts.autoNightOffMessage'),
    });
  }, [language, showToast]);

  const handleSelectTheme = useCallback((selectedTheme: AppTheme) => {
    setDaytimeThemeKey(selectedTheme);
    // If autoNightShift is active at night and user explicitly picks a theme,
    // turn off autoNightShift so user's explicit theme takes immediate effect
    if (autoNightShift && isNightTime && selectedTheme !== 'midnight') {
      setAutoNightShift(false);
      AsyncStorage.setItem(AUTO_NIGHT_STORAGE_KEY, 'false').catch(() => {});
    }
    AsyncStorage.setItem(THEME_STORAGE_KEY, selectedTheme).catch(() => {});
    showToast({
      type: 'info',
      title: translate(language, 'toasts.themeChangedTitle'),
      message: translate(language, 'toasts.themeChangedMessage', {
        theme: translate(language, `themes.${selectedTheme}`),
      }),
    });
  }, [autoNightShift, isNightTime, language, showToast]);

  const currentThemeKey: AppTheme = (autoNightShift && isNightTime) ? 'midnight' : daytimeThemeKey;
  const theme: ThemeColors = THEMES[currentThemeKey] || THEMES.matcha;

  // Task Management Engine
  const {
    tasks,
    isLoaded: isTasksLoaded,
    addTask,
    clearAllTasks,
    deleteTask,
    deleteTaskInstance,
    deleteTaskFuture,
    restoreTask,
    toggleTaskCompletion,
    editTask,
    togglePinTask,
    deferTaskToTomorrow,
    toggleSubtask,
    addTaskFocusTime,
    getTasksForDate,
    rolloverOverdueTasks,
    getOverdueTasksCount,
    currentStreak,
  } = useTasks(defaultTaskStorage, todayStr);

  // Custom Lists Management Engine
  const {
    lists,
    isLoaded: isListsLoaded,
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
  } = useLists();

  // Active focus task, breathing modal, and evening review states
  const [activeFocusTask, setActiveFocusTask] = useState<{ id: string; title: string } | null>(null);
  const [completedFocusTaskId, setCompletedFocusTaskId] = useState<string | null>(null);
  const [isEveningReviewOpen, setIsEveningReviewOpen] = useState(false);
  const [isZenBreathingOpen, setIsZenBreathingOpen] = useState(false);
  const [hasActiveTimerSession, setHasActiveTimerSession] = useState(false);

  // Refs for latest collections so action callbacks keep stable identities across mutations
  const tasksRef = useRef<Task[]>(tasks);
  const listsRef = useRef<CustomList[]>(lists);
  const activeFocusTaskRef = useRef(activeFocusTask);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    listsRef.current = lists;
  }, [lists]);

  useEffect(() => {
    activeFocusTaskRef.current = activeFocusTask;
  }, [activeFocusTask]);

  // Legacy unscheduled (isInbox) tasks preserved from older backups or storage
  const unscheduledTasks = useMemo(
    () => tasks.filter(t => t.isInbox && !t.isArchived),
    [tasks]
  );

  const handleTimerComplete = useCallback(
    (elapsedSeconds: number, restoredTask?: { id: string; title: string } | null) => {
      const targetTask = restoredTask ?? activeFocusTask;
      recordFocusSession(elapsedSeconds, targetTask?.id, targetTask?.title);
      if (targetTask) {
        setCompletedFocusTaskId(targetTask.id);
        addTaskFocusTime(targetTask.id, elapsedSeconds);
        const mins = Math.max(1, Math.round(elapsedSeconds / 60));
        showToast({
          type: 'success',
          title: translate(language, 'toasts.focusLoggedTitle'),
          message: translate(language, 'toasts.focusLoggedMessage', {
            minutes: mins,
            title: targetTask.title,
          }),
        });
      }
      // Offer / trigger Zen Breathing break
      setIsZenBreathingOpen(true);
    },
    [recordFocusSession, activeFocusTask, addTaskFocusTime, language, showToast]
  );

  const handleTimerFinishTooShort = useCallback(() => {
    showToast({
      type: 'info',
      message: translate(language, 'focus.sessionTooShort'),
    });
  }, [language, showToast]);

  const startTaskFocus = useCallback((task: { id: string; title: string }) => {
    setCompletedFocusTaskId(null);
    setActiveFocusTask(task);
    router.navigate('/(tabs)/focus');
    showToast({
      type: 'info',
      title: translate(language, 'toasts.targetSetTitle'),
      message: translate(language, 'toasts.targetSetMessage', { title: task.title }),
    });
  }, [language, showToast]);

  const refreshTodayDate = useCallback(() => {
    const now = new Date();
    const nextTodayStr = format(now, 'yyyy-MM-dd');
    if (nextTodayStr !== todayStr) {
      setTodayStr(nextTodayStr);
      setSelectedDate(prevSelected =>
        format(prevSelected, 'yyyy-MM-dd') === todayStr ? now : prevSelected
      );
    }
  }, [todayStr]);

  // Automatically refresh todayStr at local midnight (00:00)
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleMidnightCheck = () => {
      const now = new Date();
      const nextMidnight = startOfDay(addDays(now, 1));
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime() + 100);
      timeoutId = setTimeout(() => {
        refreshTodayDate();
        scheduleMidnightCheck();
      }, msUntilMidnight);
    };

    scheduleMidnightCheck();
    return () => clearTimeout(timeoutId);
  }, [todayStr, refreshTodayDate]);

  // Refresh todayStr (and night-mode state) when returning to foreground on a new day
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshTodayDate();
        const h = new Date().getHours();
        const night = h >= 20 || h < 7;
        setIsNightTime(prev => (prev !== night ? night : prev));
      }
    };
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [refreshTodayDate]);

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
  const currentDayTasks = useMemo(
    () => getTasksForDate(selectedDateStr),
    [getTasksForDate, selectedDateStr]
  );
  const overdueCount = useMemo(
    () => getOverdueTasksCount(todayStr),
    [getOverdueTasksCount, todayStr]
  );

  const todayTasksSnapshot = useMemo(() => {
    const todayList = getTasksForDate(todayStr);
    return {
      total: todayList.length,
      pending: todayList.filter(t => !t.isCompleted).length,
    };
  }, [getTasksForDate, todayStr]);

  const isFocusedTaskCompletedToday = useMemo(() => {
    if (!activeFocusTask) return false;
    const match = tasks.find(t => t.id === activeFocusTask.id);
    if (!match) return false;
    const completedList = Array.isArray(match.completedDates) ? match.completedDates : [];
    return completedList.includes(todayStr);
  }, [activeFocusTask, tasks, todayStr]);

  const canCompleteFocusTask = Boolean(
    activeFocusTask && completedFocusTaskId === activeFocusTask.id && !isFocusedTaskCompletedToday
  );

  const dismissFocusTaskCompletion = useCallback(() => {
    setCompletedFocusTaskId(null);
  }, []);

  const completeActiveFocusTask = useCallback(() => {
    const currentFocus = activeFocusTaskRef.current;
    if (!currentFocus) return;
    const match = tasksRef.current.find(t => t.id === currentFocus.id);
    if (!match) return;
    const completedList = Array.isArray(match.completedDates) ? match.completedDates : [];
    if (!completedList.includes(todayStr)) {
      toggleTaskCompletion(currentFocus.id, todayStr);
      playBambooTap();
      hapticSuccess();
    }
    setCompletedFocusTaskId(null);
    showToast({
      type: 'success',
      title: translate(language, 'focus.taskMarkedDone'),
      message: currentFocus.title,
    });
  }, [todayStr, toggleTaskCompletion, showToast, language]);

  const isHydrated = isPrefsLoaded && isTasksLoaded && isListsLoaded && isFocusLoaded;

  const toggleMorningBriefing = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      setMorningBriefingEnabled(enabled);
      const scheduled = await reminderCoordinatorRef.current.setMorningEnabled(
        enabled,
        todayTasksSnapshot.total,
        language,
        morningTime
      );
      if (enabled && !scheduled) {
        setMorningBriefingEnabled(false);
        await reminderCoordinatorRef.current.setMorningEnabled(false, todayTasksSnapshot.total, language, morningTime);
        return false;
      }
      return enabled;
    },
    [todayTasksSnapshot.total, language, morningTime]
  );

  const toggleEveningReview = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      setEveningReviewEnabled(enabled);
      const scheduled = await reminderCoordinatorRef.current.setEveningEnabled(
        enabled,
        todayTasksSnapshot.pending,
        language,
        eveningTime
      );
      if (enabled && !scheduled) {
        setEveningReviewEnabled(false);
        await reminderCoordinatorRef.current.setEveningEnabled(false, todayTasksSnapshot.pending, language, eveningTime);
        return false;
      }
      return enabled;
    },
    [todayTasksSnapshot.pending, language, eveningTime]
  );

  const updateMorningTime = useCallback(
    async (timeStr: string) => {
      const resolved = await reminderCoordinatorRef.current.setMorningTime(
        timeStr,
        morningBriefingEnabled,
        todayTasksSnapshot.total,
        language
      );
      setMorningTime(resolved);
    },
    [morningBriefingEnabled, todayTasksSnapshot.total, language]
  );

  const updateEveningTime = useCallback(
    async (timeStr: string) => {
      const resolved = await reminderCoordinatorRef.current.setEveningTime(
        timeStr,
        eveningReviewEnabled,
        todayTasksSnapshot.pending,
        language
      );
      setEveningTime(resolved);
    },
    [eveningReviewEnabled, todayTasksSnapshot.pending, language]
  );

  const setLanguagePreference = useCallback(
    async (nextPref: LanguagePreference) => {
      setLanguagePreferenceState(nextPref);
      const currentDeviceLang = resolveDeviceLanguage();
      setDeviceLanguage(currentDeviceLang);
      const nextLang = resolveActiveLanguage(nextPref, currentDeviceLang);
      setCurrentActiveLanguage(nextLang);
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, nextPref).catch(() => {});

      if (isTasksLoaded && isPrefsLoaded) {
        await reminderCoordinatorRef.current.syncForTaskState({
          isLoaded: true,
          morningBriefingEnabled,
          eveningReviewEnabled,
          morningTime,
          eveningTime,
          totalTodayTasks: todayTasksSnapshot.total,
          pendingTodayTasks: todayTasksSnapshot.pending,
          language: nextLang,
        });
      }
    },
    [
      isTasksLoaded,
      isPrefsLoaded,
      morningBriefingEnabled,
      eveningReviewEnabled,
      morningTime,
      eveningTime,
      todayTasksSnapshot.total,
      todayTasksSnapshot.pending,
    ]
  );

  // Debounced sync for daily & per-task notifications only after hydration
  useEffect(() => {
    if (!isTasksLoaded || !isPrefsLoaded) return;

    let active = true;
    const timer = setTimeout(async () => {
      if (!active) return;
      await Promise.all([
        reminderCoordinatorRef.current.syncForTaskState({
          isLoaded: true,
          morningBriefingEnabled,
          eveningReviewEnabled,
          morningTime,
          eveningTime,
          totalTodayTasks: todayTasksSnapshot.total,
          pendingTodayTasks: todayTasksSnapshot.pending,
          language,
        }),
        taskReminderCoordinatorRef.current.syncTasks(tasks, language),
      ]);
    }, 450);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    isTasksLoaded,
    isPrefsLoaded,
    morningBriefingEnabled,
    eveningReviewEnabled,
    morningTime,
    eveningTime,
    todayTasksSnapshot,
    tasks,
    language,
  ]);

  const handleSingleDelete = useCallback(
    (taskId: string) => {
      const taskToDelete = tasksRef.current.find(t => t.id === taskId);
      if (taskToDelete) {
        hapticWarning();
        deleteTask(taskId);
        void taskReminderCoordinatorRef.current.cancelForTask(taskId);
        showToast({
          type: 'undo',
          title: translate(language, 'toasts.taskDeletedTitle'),
          message: translate(language, 'toasts.taskDeletedMessage', { title: taskToDelete.title }),
          actionLabel: translate(language, 'common.undo'),
          onAction: () => restoreTask(taskToDelete),
        });
      }
    },
    [deleteTask, restoreTask, language, showToast]
  );

  const handleInstanceDelete = useCallback(
    (taskId: string, dateStr: string) => {
      const taskToModify = tasksRef.current.find(t => t.id === taskId);
      if (taskToModify) {
        hapticWarning();
        deleteTaskInstance(taskId, dateStr);
        showToast({
          type: 'undo',
          title: translate(language, 'toasts.instanceDeletedTitle'),
          message: translate(language, 'toasts.instanceDeletedMessage', { title: taskToModify.title }),
          actionLabel: translate(language, 'common.undo'),
          onAction: () => restoreTask(taskToModify),
        });
      }
    },
    [deleteTaskInstance, restoreTask, language, showToast]
  );

  const handleFutureDelete = useCallback(
    (taskId: string, dateStr: string) => {
      const taskToModify = tasksRef.current.find(t => t.id === taskId);
      if (taskToModify) {
        hapticWarning();
        deleteTaskFuture(taskId, dateStr);
        showToast({
          type: 'undo',
          title: translate(language, 'toasts.futureDeletedTitle'),
          message: translate(language, 'toasts.futureDeletedMessage', { title: taskToModify.title }),
          actionLabel: translate(language, 'common.undo'),
          onAction: () => restoreTask(taskToModify),
        });
      }
    },
    [deleteTaskFuture, restoreTask, language, showToast]
  );

  const handleEditTask = useCallback(
    (
      taskId: string,
      newTitle: string,
      newTag?: TaskTag,
      subtasks?: Subtask[],
      estimatedMinutes?: number,
      isPinned?: boolean,
      notes?: string,
      reminderTime?: string | null,
      recurrence?: RecurrenceType
    ) => {
      editTask(taskId, newTitle, newTag, subtasks, estimatedMinutes, isPinned, notes, reminderTime, recurrence);
      showToast({
        type: 'info',
        title: translate(language, 'toasts.taskUpdatedTitle'),
        message: translate(language, 'toasts.taskUpdatedMessage', { title: newTitle }),
      });
    },
    [editTask, language, showToast]
  );

  const handleDeleteList = useCallback(
    (listId: string) => {
      const listToDelete = listsRef.current.find(l => l.id === listId);
      if (listToDelete) {
        hapticWarning();
        deleteList(listId);
        showToast({
          type: 'undo',
          title: translate(language, 'toasts.listDeletedTitle'),
          message: translate(language, 'toasts.listDeletedMessage', { title: listToDelete.title }),
          actionLabel: translate(language, 'common.undo'),
          onAction: () => restoreList(listToDelete),
        });
      }
    },
    [deleteList, restoreList, language, showToast]
  );

  const handleRollover = useCallback(() => {
    const count = rolloverOverdueTasks(todayStr);
    if (count > 0) {
      hapticSuccess();
      showToast({
        type: 'success',
        title: translate(language, 'toasts.rolloverTitle'),
        message: translate(
          language,
          count === 1 ? 'toasts.rolloverOneMessage' : 'toasts.rolloverOtherMessage',
          { count }
        ),
      });
    }
  }, [rolloverOverdueTasks, todayStr, language, showToast]);

  const handleExportBackup = useCallback(
    async (mode: ExportDeliveryMode = 'share'): Promise<ExportResult> => {
      try {
        const currentTasks = tasksRef.current;
        const currentLists = listsRef.current;
        const result = await defaultBackupService.exportBackup(currentTasks, currentLists, mode);
        if (result === 'saved') {
          hapticSuccess();
          showToast({
            type: 'success',
            title: translate(language, 'toasts.exportSavedTitle'),
            message: translate(language, 'toasts.backupSavedMessage', {
              tasks: currentTasks.length,
              lists: currentLists.length,
            }),
          });
        }
        return result;
      } catch {
        showToast({
          type: 'error',
          title: translate(language, 'toasts.backupErrorTitle'),
          message: translate(language, 'toasts.backupErrorMessage'),
        });
        return 'cancelled';
      }
    },
    [language, showToast]
  );

  const handleImportBackup = useCallback(async () => {
    try {
      const imported = await defaultBackupService.importBackup();
      if (!imported) return;

      for (const t of imported.tasks) {
        restoreTask(t);
      }
      for (const l of imported.lists) {
        restoreList(l);
      }

      showToast({
        type: 'success',
        title: translate(language, 'toasts.backupRestoredTitle'),
        message: translate(language, 'toasts.backupRestoredMessage', {
          tasks: imported.tasks.length,
          lists: imported.lists.length,
        }),
      });
      setIsSettingsModalOpen(false);
    } catch {
      showToast({
        type: 'error',
        title: translate(language, 'toasts.importErrorTitle'),
        message: translate(language, 'toasts.importErrorMessage'),
      });
    }
  }, [restoreTask, restoreList, language, showToast]);

  const handleClearAllData = useCallback(async () => {
    try {
      setMorningBriefingEnabled(false);
      setEveningReviewEnabled(false);
      setMorningTime(DEFAULT_MORNING_TIME);
      setEveningTime(DEFAULT_EVENING_TIME);
      await reminderCoordinatorRef.current.resetAll();
      taskReminderCoordinatorRef.current.reset();
      await clearAllWorkspaceData();
      clearAllTasks();
      clearAllLists();
      clearAllSessions();
      setCustomTags([]);
      setActiveFocusTask(null);
      setCompletedFocusTaskId(null);
      setWorkspaceResetCount(prev => prev + 1);
      await defaultNotificationService.cancelAll();
      hapticWarning();
      showToast({
        type: 'info',
        title: translate(language, 'toasts.dataClearedTitle'),
        message: translate(language, 'toasts.dataClearedMessage'),
      });
    } catch {
      showToast({
        type: 'error',
        title: translate(language, 'toasts.resetErrorTitle'),
        message: translate(language, 'toasts.resetErrorMessage'),
      });
    }
  }, [clearAllTasks, clearAllLists, clearAllSessions, language, showToast]);

  const getTaskCountForDate = useMemo(
    () => createTaskCountLookup(tasks),
    [tasks]
  );

  const themeContextValue = useMemo<ThemeContextValue>(
    () => ({
      theme,
      currentThemeKey,
      setTheme: handleSelectTheme,
      autoNightShift,
      toggleAutoNightShift,
    }),
    [theme, currentThemeKey, handleSelectTheme, autoNightShift, toggleAutoNightShift]
  );

  const toastActionsValue = useMemo<ToastActionsContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  const modalOverlayStateValue = useMemo<ModalOverlayStateContextValue>(
    () => ({
      isThemeModalOpen,
      isSettingsModalOpen,
      isSyncModalOpen,
      isEveningReviewOpen,
      isZenBreathingOpen,
    }),
    [
      isThemeModalOpen,
      isSettingsModalOpen,
      isSyncModalOpen,
      isEveningReviewOpen,
      isZenBreathingOpen,
    ]
  );

  const modalOverlayActionsValue = useMemo<ModalOverlayActionsContextValue>(
    () => ({
      setIsThemeModalOpen,
      setIsSettingsModalOpen,
      setIsSyncModalOpen,
      setIsEveningReviewOpen,
      setIsZenBreathingOpen,
    }),
    []
  );

  const focusContextValue = useMemo<FocusContextValue>(
    () => ({
      focusStats,
      activeFocusTask,
      setActiveFocusTask,
      startTaskFocus,
      isFocusedTaskCompletedToday,
      canCompleteFocusTask,
      completeActiveFocusTask,
      dismissFocusTaskCompletion,
      hasActiveTimerSession,
    }),
    [
      focusStats,
      activeFocusTask,
      startTaskFocus,
      isFocusedTaskCompletedToday,
      canCompleteFocusTask,
      completeActiveFocusTask,
      dismissFocusTaskCompletion,
      hasActiveTimerSession,
    ]
  );

  const listsContextValue = useMemo<ListsContextValue>(
    () => ({
      lists,
      workspaceResetCount,
      unscheduledTasks,
      addList,
      updateListFolder,
      removeFolderFromLists,
      deleteListsByFolder,
      restoreLists,
      addListItem,
      deleteListItem,
      toggleListItem,
      handleDeleteList,
      toggleTaskCompletion,
      handleSingleDelete,
    }),
    [
      lists,
      workspaceResetCount,
      unscheduledTasks,
      addList,
      updateListFolder,
      removeFolderFromLists,
      deleteListsByFolder,
      restoreLists,
      addListItem,
      deleteListItem,
      toggleListItem,
      handleDeleteList,
      toggleTaskCompletion,
      handleSingleDelete,
    ]
  );

  const tasksContextValue = useMemo<TasksContextValue>(
    () => ({
      tasks,
      currentDayTasks,
      currentStreak,
      overdueCount,
      selectedDate,
      setSelectedDate,
      selectedDateStr,
      todayStr,
      customTags,
      addCustomTag,
      addTask,
      toggleTaskCompletion,
      togglePinTask,
      deferTaskToTomorrow,
      toggleSubtask,
      getTasksForDate,
      getTaskCountForDate,
      handleSingleDelete,
      handleInstanceDelete,
      handleFutureDelete,
      handleEditTask,
      handleRollover,
    }),
    [
      tasks,
      currentDayTasks,
      currentStreak,
      overdueCount,
      selectedDate,
      selectedDateStr,
      todayStr,
      customTags,
      addCustomTag,
      addTask,
      toggleTaskCompletion,
      togglePinTask,
      deferTaskToTomorrow,
      toggleSubtask,
      getTasksForDate,
      getTaskCountForDate,
      handleSingleDelete,
      handleInstanceDelete,
      handleFutureDelete,
      handleEditTask,
      handleRollover,
    ]
  );

  const settingsContextValue = useMemo<SettingsContextValue>(
    () => ({
      isHydrated,
      morningBriefingEnabled,
      eveningReviewEnabled,
      morningTime,
      eveningTime,
      toggleMorningBriefing,
      toggleEveningReview,
      updateMorningTime,
      updateEveningTime,
      handleExportBackup,
      handleImportBackup,
      handleClearAllData,
    }),
    [
      isHydrated,
      morningBriefingEnabled,
      eveningReviewEnabled,
      morningTime,
      eveningTime,
      toggleMorningBriefing,
      toggleEveningReview,
      updateMorningTime,
      updateEveningTime,
      handleExportBackup,
      handleImportBackup,
      handleClearAllData,
    ]
  );

  const languageContextValue = useMemo(
    () => ({
      language,
      languagePreference,
      setLanguagePreference,
    }),
    [language, languagePreference, setLanguagePreference]
  );

  const appValue = useMemo<AppContextValue>(
    () => ({
      language,
      theme,
      currentThemeKey,
      setTheme: handleSelectTheme,
      isThemeModalOpen,
      setIsThemeModalOpen,
      autoNightShift,
      toggleAutoNightShift,
      isSettingsModalOpen,
      setIsSettingsModalOpen,
      isHydrated,
      workspaceResetCount,
      morningBriefingEnabled,
      eveningReviewEnabled,
      morningTime,
      eveningTime,
      toggleMorningBriefing,
      toggleEveningReview,
      updateMorningTime,
      updateEveningTime,
      isSyncModalOpen,
      setIsSyncModalOpen,
      handleExportBackup,
      handleImportBackup,
      handleClearAllData,
      focusStats,
      activeFocusTask,
      setActiveFocusTask,
      startTaskFocus,
      isFocusedTaskCompletedToday,
      canCompleteFocusTask,
      completeActiveFocusTask,
      dismissFocusTaskCompletion,
      isEveningReviewOpen,
      setIsEveningReviewOpen,
      isZenBreathingOpen,
      setIsZenBreathingOpen,
      toast,
      showToast,
      dismissToast,
      selectedDate,
      setSelectedDate,
      selectedDateStr,
      todayStr,
      tasks,
      currentDayTasks,
      currentStreak,
      overdueCount,
      addTask,
      toggleTaskCompletion,
      togglePinTask,
      unscheduledTasks,
      deferTaskToTomorrow,
      toggleSubtask,
      getTasksForDate,
      getTaskCountForDate,
      handleSingleDelete,
      handleInstanceDelete,
      handleFutureDelete,
      handleEditTask,
      handleRollover,
      lists,
      addList,
      updateListFolder,
      removeFolderFromLists,
      deleteListsByFolder,
      restoreLists,
      addListItem,
      deleteListItem,
      toggleListItem,
      handleDeleteList,
      customTags,
      addCustomTag,
      hasActiveTimerSession,
    }),
    [
      language,
      theme,
      currentThemeKey,
      handleSelectTheme,
      isThemeModalOpen,
      autoNightShift,
      toggleAutoNightShift,
      isSettingsModalOpen,
      isHydrated,
      workspaceResetCount,
      morningBriefingEnabled,
      eveningReviewEnabled,
      morningTime,
      eveningTime,
      toggleMorningBriefing,
      toggleEveningReview,
      updateMorningTime,
      updateEveningTime,
      isSyncModalOpen,
      handleExportBackup,
      handleImportBackup,
      handleClearAllData,
      focusStats,
      activeFocusTask,
      startTaskFocus,
      isFocusedTaskCompletedToday,
      canCompleteFocusTask,
      completeActiveFocusTask,
      dismissFocusTaskCompletion,
      isEveningReviewOpen,
      isZenBreathingOpen,
      toast,
      showToast,
      dismissToast,
      selectedDate,
      selectedDateStr,
      todayStr,
      tasks,
      currentDayTasks,
      currentStreak,
      overdueCount,
      addTask,
      toggleTaskCompletion,
      togglePinTask,
      unscheduledTasks,
      deferTaskToTomorrow,
      toggleSubtask,
      getTasksForDate,
      getTaskCountForDate,
      handleSingleDelete,
      handleInstanceDelete,
      handleFutureDelete,
      handleEditTask,
      handleRollover,
      lists,
      addList,
      updateListFolder,
      removeFolderFromLists,
      deleteListsByFolder,
      restoreLists,
      addListItem,
      deleteListItem,
      toggleListItem,
      handleDeleteList,
      customTags,
      addCustomTag,
      hasActiveTimerSession,
    ]
  );

  return (
    <LanguageContext.Provider value={languageContextValue}>
      <ThemeContext.Provider value={themeContextValue}>
        <ToastActionsContext.Provider value={toastActionsValue}>
          <ToastStateContext.Provider value={toast}>
            <ModalOverlayActionsContext.Provider value={modalOverlayActionsValue}>
              <ModalOverlayStateContext.Provider value={modalOverlayStateValue}>
                <SettingsContext.Provider value={settingsContextValue}>
                  <TasksContext.Provider value={tasksContextValue}>
                    <ListsContext.Provider value={listsContextValue}>
                      <FocusContext.Provider value={focusContextValue}>
                        <AppContext.Provider value={appValue}>
                          <TimerProvider
                            onTimerComplete={handleTimerComplete}
                            onFinishTooShort={handleTimerFinishTooShort}
                            onActiveSessionChange={setHasActiveTimerSession}
                            activeFocusTask={activeFocusTask}
                            onRestoreFocusTask={setActiveFocusTask}
                            resetSignal={workspaceResetCount}
                          >
                            {children}
                          </TimerProvider>
                        </AppContext.Provider>
                      </FocusContext.Provider>
                    </ListsContext.Provider>
                  </TasksContext.Provider>
                </SettingsContext.Provider>
              </ModalOverlayStateContext.Provider>
            </ModalOverlayActionsContext.Provider>
          </ToastStateContext.Provider>
        </ToastActionsContext.Provider>
      </ThemeContext.Provider>
    </LanguageContext.Provider>
  );
}

function TimerProvider({
  onTimerComplete,
  onFinishTooShort,
  onActiveSessionChange,
  activeFocusTask,
  onRestoreFocusTask,
  resetSignal,
  children,
}: {
  onTimerComplete: (durationSeconds: number, restoredTask?: { id: string; title: string } | null) => void;
  onFinishTooShort: () => void;
  onActiveSessionChange: (active: boolean) => void;
  activeFocusTask: { id: string; title: string } | null;
  onRestoreFocusTask: (task: { id: string; title: string } | null) => void;
  resetSignal: number;
  children: ReactNode;
}) {
  const {
    timeLeft,
    initialTime,
    isTimerRunning,
    hasCompletedSession,
    toggleTimer,
    resetTimer,
    setTimerMinutes,
    finishEarlySession,
    clearCompletedSession,
  } = useZenTimer(DEFAULT_FOCUS_MINUTES, onTimerComplete, {
    activeFocusTask,
    onRestoreFocusTask,
    onFinishTooShort,
    resetSignal,
  });

  const hasActive = isTimerRunning || (timeLeft < initialTime && timeLeft > 0);
  useEffect(() => {
    onActiveSessionChange(hasActive);
  }, [hasActive, onActiveSessionChange]);

  const value = useMemo<TimerContextValue>(
    () => ({
      timeLeft,
      initialTime,
      isTimerRunning,
      hasCompletedSession,
      toggleTimer,
      resetTimer,
      setTimerMinutes,
      finishEarlySession,
      clearCompletedSession,
    }),
    [
      timeLeft,
      initialTime,
      isTimerRunning,
      hasCompletedSession,
      toggleTimer,
      resetTimer,
      setTimerMinutes,
      finishEarlySession,
      clearCompletedSession,
    ]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}

export function useTimer(): TimerContextValue {
  const context = useContext(TimerContext);
  if (!context) {
    throw new Error('useTimer must be used within an AppProvider');
  }
  return context;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within an AppProvider');
  }
  return context;
}

export function useToastState(): AppToast | null {
  return useContext(ToastStateContext);
}

export function useToastActions(): ToastActionsContextValue {
  const context = useContext(ToastActionsContext);
  if (!context) {
    throw new Error('useToastActions must be used within an AppProvider');
  }
  return context;
}

export function useModalOverlayState(): ModalOverlayStateContextValue {
  const context = useContext(ModalOverlayStateContext);
  if (!context) {
    throw new Error('useModalOverlayState must be used within an AppProvider');
  }
  return context;
}

export function useModalOverlayActions(): ModalOverlayActionsContextValue {
  const context = useContext(ModalOverlayActionsContext);
  if (!context) {
    throw new Error('useModalOverlayActions must be used within an AppProvider');
  }
  return context;
}

export function useFocusContext(): FocusContextValue {
  const context = useContext(FocusContext);
  if (!context) {
    throw new Error('useFocusContext must be used within an AppProvider');
  }
  return context;
}

export function useListsContext(): ListsContextValue {
  const context = useContext(ListsContext);
  if (!context) {
    throw new Error('useListsContext must be used within an AppProvider');
  }
  return context;
}

export function useTasksContext(): TasksContextValue {
  const context = useContext(TasksContext);
  if (!context) {
    throw new Error('useTasksContext must be used within an AppProvider');
  }
  return context;
}

export function useSettingsContext(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettingsContext must be used within an AppProvider');
  }
  return context;
}
