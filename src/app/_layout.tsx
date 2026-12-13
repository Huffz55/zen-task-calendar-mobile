import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Appearance, StatusBar, View, StyleSheet } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';

import {
  AppProvider,
  useFocusContext,
  useListsContext,
  useModalOverlayActions,
  useModalOverlayState,
  useSettingsContext,
  useTasksContext,
  useTheme,
  useToastActions,
  useToastState,
} from '../context/AppContext';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { ModalPortalHost, ModalPortalProvider } from '../components/common/ModalPortal';
import { Toast } from '../components/common/Toast';
import { ThemeModal } from '../components/common/ThemeModal';
import { SettingsModal } from '../components/common/SettingsModal';
import { SyncModal } from '../components/common/SyncModal';

try {
  SplashScreen.preventAutoHideAsync().catch(() => {});
} catch {
  // Ignore if native splash controller is unavailable (e.g., web or older host)
}

/**
 * Isolated toast consumer so showing/dismissing toasts never re-renders the navigation tree.
 */
const ToastSlot = memo(function ToastSlot() {
  const { theme } = useTheme();
  const toast = useToastState();
  const { dismissToast } = useToastActions();
  const { hasActiveTimerSession } = useFocusContext();
  const pathname = usePathname();

  const isMiniPlayerVisible =
    hasActiveTimerSession && !pathname.includes('/focus') && !pathname.includes('/list/');

  return (
    <Toast
      toast={toast}
      onDismiss={dismissToast}
      theme={theme}
      hasMiniPlayer={isMiniPlayerVisible}
    />
  );
});

/**
 * Mounted only while SettingsModal is open so tasks/lists mutations never re-render root overlays at rest.
 */
const SettingsModalSlot = memo(function SettingsModalSlot() {
  const { theme, autoNightShift, toggleAutoNightShift } = useTheme();
  const {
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
  } = useSettingsContext();
  const { tasks } = useTasksContext();
  const { lists } = useListsContext();
  const { setIsSettingsModalOpen, setIsThemeModalOpen } = useModalOverlayActions();
  const { showToast } = useToastActions();

  const handleClose = useCallback(() => setIsSettingsModalOpen(false), [setIsSettingsModalOpen]);
  const handleOpenTheme = useCallback(() => setIsThemeModalOpen(true), [setIsThemeModalOpen]);
  const handleSettingsToast = useCallback(
    (msg: string, type: 'success' | 'info' | 'warning' | 'error' | 'undo' = 'info') =>
      showToast({ message: msg, type }),
    [showToast]
  );

  return (
    <SettingsModal
      visible
      theme={theme}
      totalTasks={tasks.length}
      totalLists={lists.length}
      tasks={tasks}
      autoNightShift={autoNightShift}
      onToggleAutoNightShift={toggleAutoNightShift}
      morningBriefingEnabled={morningBriefingEnabled}
      eveningReviewEnabled={eveningReviewEnabled}
      morningTime={morningTime}
      eveningTime={eveningTime}
      onToggleMorningBriefing={toggleMorningBriefing}
      onToggleEveningReview={toggleEveningReview}
      onChangeMorningTime={updateMorningTime}
      onChangeEveningTime={updateEveningTime}
      onClose={handleClose}
      onOpenThemeModal={handleOpenTheme}
      onExportBackup={handleExportBackup}
      onImportBackup={handleImportBackup}
      onClearAllData={handleClearAllData}
      onShowToast={handleSettingsToast}
    />
  );
});

/**
 * Isolated root modal host so opening/closing Theme, Sync, or Settings never re-renders tabs.
 */
const RootModalOverlays = memo(function RootModalOverlays() {
  const { theme, currentThemeKey, setTheme } = useTheme();
  const { isThemeModalOpen, isSettingsModalOpen, isSyncModalOpen } = useModalOverlayState();
  const { setIsThemeModalOpen, setIsSyncModalOpen } = useModalOverlayActions();
  const { showToast } = useToastActions();

  const handleCloseTheme = useCallback(() => setIsThemeModalOpen(false), [setIsThemeModalOpen]);
  const handleCloseSync = useCallback(() => setIsSyncModalOpen(false), [setIsSyncModalOpen]);

  return (
    <>
      {isThemeModalOpen && (
        <ThemeModal
          visible
          currentTheme={currentThemeKey}
          theme={theme}
          onSelectTheme={setTheme}
          onClose={handleCloseTheme}
        />
      )}

      {isSyncModalOpen && (
        <SyncModal
          visible
          theme={theme}
          onClose={handleCloseSync}
          onShowToast={showToast}
        />
      )}

      {isSettingsModalOpen && <SettingsModalSlot />}
    </>
  );
});

function RootLayoutContent() {
  const { theme } = useTheme();
  const { isHydrated } = useSettingsContext();

  const [fontsLoaded, fontError] = useFonts(Ionicons.font);
  const [splashTimedOut, setSplashTimedOut] = useState(false);
  const hasHiddenSplashRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSplashTimedOut(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const isAppReady = (isHydrated && (fontsLoaded || Boolean(fontError))) || splashTimedOut;

  const hideSplashIfReady = useCallback(() => {
    if (!isAppReady || hasHiddenSplashRef.current) return;
    hasHiddenSplashRef.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, [isAppReady]);

  useEffect(() => {
    hideSplashIfReady();
  }, [hideSplashIfReady]);

  // Keep native Android/iOS root window background & color scheme aligned with active theme
  useEffect(() => {
    try {
      Appearance.setColorScheme?.(theme.isDark ? 'dark' : 'light');
    } catch {
      // Ignore on hosts where Appearance.setColorScheme is unavailable
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const systemUi = require('expo-system-ui') as typeof import('expo-system-ui');
      systemUi.setBackgroundColorAsync?.(theme.background)?.catch?.(() => {});
    } catch {
      // Older APKs without ExpoSystemUI native module ignore gracefully during OTA
    }
  }, [theme.background, theme.isDark]);

  if (!isAppReady) {
    return <View style={[styles.root, { backgroundColor: theme.background }]} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]} onLayout={hideSplashIfReady}>
      <StatusBar
        barStyle={theme.isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
        animated
      />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
          animation: 'ios_from_right',
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen
          name="list/[id]"
          options={{
            headerShown: false,
            animation: 'ios_from_right',
            gestureEnabled: true,
          }}
        />
      </Stack>

      {/* Root LIFO Modal & Bottom Sheet Portal Host */}
      <ModalPortalHost />

      {/* Isolated Floating Toast Notification */}
      <ToastSlot />

      {/* Isolated Root Modal Overlays (Theme, Sync, Settings) */}
      <RootModalOverlays />
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <SafeAreaProvider>
          <ModalPortalProvider>
            <AppProvider>
              <RootLayoutContent />
            </AppProvider>
          </ModalPortalProvider>
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
