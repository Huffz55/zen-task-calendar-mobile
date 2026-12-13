import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeColors, withAlpha } from '../constants/colors';
import { Header } from '../components/common/Header';
import { ZenTimerView } from '../components/timer/ZenTimerView';
import { AmbientSoundBar } from '../components/timer/AmbientSoundBar';
import { ZenBreathingModal } from '../components/timer/ZenBreathingModal';
import { FocusAnalyticsCard } from '../components/timer/FocusAnalyticsCard';
import { ZenHeatmap } from '../components/timer/ZenHeatmap';
import { DayFocusStat, HeatmapDay } from '../hooks/useFocusStats';
import { Ionicons } from '@expo/vector-icons';
import { hapticLight } from '../hooks/useHaptics';
import { animateLayout } from '../utils/animations';
import { computeListBottomPadding } from '../utils/bottomSheetLayout';
import { useSwipeTabNavigation } from '../hooks/useSwipeTabNavigation';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { formatDurationCompact, useTranslation } from '../i18n';

interface FocusScreenProps {
  theme: ThemeColors;
  currentStreak: number;
  timeLeft: number;
  initialTime: number;
  isTimerRunning: boolean;
  focusStats: {
    totalFocusSeconds: number;
    totalSessionsCount: number;
    todayFocusSeconds: number;
    weeklyDays: DayFocusStat[];
    maxDaySeconds: number;
    heatmapDays?: HeatmapDay[];
  };
  activeFocusTask?: { id: string; title: string } | null;
  onClearActiveFocusTask?: () => void;
  showFocusTaskCompletion?: boolean;
  onCompleteFocusTask?: () => void;
  onDismissFocusCompletion?: () => void;
  isZenBreathingOpen?: boolean;
  onOpenZenBreathing?: () => void;
  onCloseZenBreathing?: () => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onSetMinutes: (minutes: number) => void;
  onFinishEarlySession?: () => void;
  onOpenThemeModal: () => void;
  onOpenSettingsModal?: () => void;
  onOpenSyncModal?: () => void;
}

export function FocusScreen({
  theme,
  currentStreak,
  timeLeft,
  initialTime,
  isTimerRunning,
  focusStats,
  activeFocusTask,
  onClearActiveFocusTask,
  showFocusTaskCompletion = false,
  onCompleteFocusTask,
  onDismissFocusCompletion,
  isZenBreathingOpen = false,
  onOpenZenBreathing,
  onCloseZenBreathing,
  onToggleTimer,
  onResetTimer,
  onSetMinutes,
  onFinishEarlySession,
  onOpenThemeModal,
  onOpenSettingsModal,
  onOpenSyncModal,
}: FocusScreenProps) {
  const { t, language } = useTranslation();
  const insets = useSafeAreaInsets();
  const { focusMaxWidth } = useResponsiveLayout();
  const listBottomPadding = computeListBottomPadding({
    bottomInset: insets.bottom,
    hasFab: false,
  });
  const [showHistory, setShowHistory] = useState(false);
  const swipeHandlers = useSwipeTabNavigation('focus');

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]} {...swipeHandlers}>
      <Header
        theme={theme}
        onOpenThemeModal={onOpenThemeModal}
        onOpenSettingsModal={onOpenSettingsModal}
        onOpenSyncModal={onOpenSyncModal}
        title={t('focus.title')}
      />

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: listBottomPadding },
          focusMaxWidth ? { maxWidth: focusMaxWidth, width: '100%', alignSelf: 'center' } : null,
        ]}
      >
        {/* Linked Focus Target Banner */}
        {activeFocusTask && (
          <View style={[styles.targetBanner, { backgroundColor: theme.primaryLight, borderColor: theme.primary }]}>
            <View style={styles.targetBannerLeft}>
              <Ionicons name="radio-button-on-outline" size={18} color={theme.primary} />
              <View style={styles.targetTexts}>
                <Text style={[styles.targetSubtitle, { color: theme.primary }]} maxFontSizeMultiplier={1.35}>
                  {t('focus.focusingOnTarget')}
                </Text>
                <Text
                  style={[styles.targetTitle, { color: theme.text }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  maxFontSizeMultiplier={1.35}
                >
                  {activeFocusTask.title}
                </Text>
              </View>
            </View>
            {onClearActiveFocusTask && (
              <TouchableOpacity
                onPress={() => {
                  hapticLight();
                  animateLayout();
                  onClearActiveFocusTask();
                }}
                style={styles.targetClearBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={t('focus.a11yClearTarget')}
              >
                <Ionicons name="close-circle" size={20} color={theme.primary} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Post-Session Quick Task Completion Card */}
        {activeFocusTask && showFocusTaskCompletion && onCompleteFocusTask && (
          <View style={[styles.completionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.completionLeft}>
              <View
                style={[
                  styles.completionIconWrap,
                  { backgroundColor: withAlpha(theme.success, theme.isDark ? 0.2 : 0.12) },
                ]}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color={theme.success} />
              </View>
              <View style={styles.targetTexts}>
                <Text style={[styles.completionLabel, { color: theme.textDim }]} maxFontSizeMultiplier={1.3}>
                  {t('focus.sessionCompleteTitle')}
                </Text>
                <Text
                  style={[styles.completionTaskTitle, { color: theme.text }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  maxFontSizeMultiplier={1.3}
                >
                  {activeFocusTask.title}
                </Text>
              </View>
            </View>
            <View style={styles.completionActions}>
              <Pressable
                onPress={() => {
                  animateLayout();
                  onCompleteFocusTask();
                }}
                style={({ pressed }) => [
                  styles.completeTaskBtn,
                  { backgroundColor: theme.primary, opacity: pressed ? 0.82 : 1 },
                ]}
                hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
                accessibilityRole="button"
                accessibilityLabel={t('focus.a11yMarkTaskDone', { title: activeFocusTask.title })}
              >
                <Ionicons name="checkmark" size={14} color={theme.onPrimary} />
                <Text style={[styles.completeTaskBtnText, { color: theme.onPrimary }]} maxFontSizeMultiplier={1.25}>
                  {t('focus.markTaskDone')}
                </Text>
              </Pressable>
              {onDismissFocusCompletion && (
                <Pressable
                  onPress={() => {
                    hapticLight();
                    animateLayout();
                    onDismissFocusCompletion();
                  }}
                  style={({ pressed }) => [
                    styles.dismissCompletionBtn,
                    { opacity: pressed ? 0.65 : 1 },
                  ]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={t('focus.a11yDismissCompletion')}
                >
                  <Ionicons name="close" size={16} color={theme.textDim} />
                </Pressable>
              )}
            </View>
          </View>
        )}

        <ZenTimerView
          timeLeft={timeLeft}
          initialTime={initialTime}
          isTimerRunning={isTimerRunning}
          theme={theme}
          onToggleTimer={onToggleTimer}
          onResetTimer={onResetTimer}
          onSetMinutes={onSetMinutes}
          onFinishEarly={onFinishEarlySession}
        />

        {/* Daily Focus Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
              {formatDurationCompact(focusStats.todayFocusSeconds, language)}
            </Text>
            <Text style={[styles.summaryLabel, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
              {t('focus.statToday')}
            </Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: theme.border }]} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
              {focusStats.totalSessionsCount}
            </Text>
            <Text style={[styles.summaryLabel, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
              {t('focus.statSessions')}
            </Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: theme.border }]} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
              {currentStreak}{t('units.dayShort')}
            </Text>
            <Text style={[styles.summaryLabel, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
              {t('focus.statStreak')}
            </Text>
          </View>
        </View>

        {/* Ambient Sound Selector */}
        <AmbientSoundBar theme={theme} />

        {/* Breathing Pause */}
        {onOpenZenBreathing && (
          <TouchableOpacity
            style={[styles.breathingShortcutBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            onPress={() => {
              hapticLight();
              onOpenZenBreathing();
            }}
            activeOpacity={0.75}
            accessibilityRole="button"
          >
            <View style={styles.breathingShortcutLeft}>
              <Ionicons name="leaf-outline" size={17} color={theme.primary} />
              <View style={styles.breathingTexts}>
                <Text style={[styles.breathingTitle, { color: theme.text }]} numberOfLines={1}>
                  {t('focus.boxBreathing')}
                </Text>
                <Text style={[styles.breathingSubtitle, { color: theme.textDim }]} numberOfLines={1}>
                  {t('focus.boxBreathingSub')}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
          </TouchableOpacity>
        )}

        {/* View Rhythm & Focus History Toggle */}
        <TouchableOpacity
          style={[styles.historyToggleBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
          onPress={() => {
            hapticLight();
            animateLayout();
            setShowHistory(prev => !prev);
          }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityState={{ expanded: showHistory }}
        >
          <View style={styles.historyToggleLeft}>
            <Ionicons
              name="bar-chart-outline"
              size={15}
              color={showHistory ? theme.primary : theme.textDim}
            />
            <Text
              style={[styles.historyToggleText, { color: showHistory ? theme.primary : theme.text }]}
              numberOfLines={1}
            >
              {showHistory ? t('focus.hideHistory') : t('focus.viewHistory')}
            </Text>
          </View>
          <Ionicons
            name={showHistory ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={showHistory ? theme.primary : theme.textDim}
          />
        </TouchableOpacity>

        {/* Expandable History Module */}
        {showHistory && (
          <View style={styles.historySection}>
            <FocusAnalyticsCard
              theme={theme}
              totalFocusSeconds={focusStats.totalFocusSeconds}
              totalSessionsCount={focusStats.totalSessionsCount}
              todayFocusSeconds={focusStats.todayFocusSeconds}
              weeklyDays={focusStats.weeklyDays}
              maxDaySeconds={focusStats.maxDaySeconds}
            />
            {focusStats.heatmapDays && focusStats.heatmapDays.length > 0 && (
              <View style={{ marginTop: 14 }}>
                <ZenHeatmap theme={theme} days={focusStats.heatmapDays} />
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Breathing Break Modal */}
      {onCloseZenBreathing && (
        <ZenBreathingModal
          isOpen={isZenBreathingOpen}
          onClose={onCloseZenBreathing}
          theme={theme}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 10,
  },
  targetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 20,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  targetBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  targetTexts: {
    flex: 1,
  },
  targetSubtitle: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  targetTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 1,
  },
  targetClearBtn: {
    padding: 4,
    marginLeft: 8,
  },
  completionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 20,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  completionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  completionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  completionTaskTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 1,
  },
  completionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  completeTaskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  completeTaskBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dismissCompletionBtn: {
    minWidth: 32,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breathingShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    marginHorizontal: 20,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  breathingShortcutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 10,
  },
  breathingTexts: {
    flex: 1,
  },
  breathingTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  breathingSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginHorizontal: 20,
    marginTop: 10,
    marginBottom: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  summaryItem: {
    alignItems: 'center',
    flex: 1,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
    fontVariant: ['tabular-nums'],
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
  },
  historyToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    marginHorizontal: 20,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  historyToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 10,
  },
  historyToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  historySection: {
    marginTop: 2,
  },
});

