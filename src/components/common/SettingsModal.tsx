import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Switch,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeColors, withAlpha } from '../../constants/colors';
import { AppToast, Task } from '../../types';
import { Ionicons } from '@expo/vector-icons';
import { hapticLight, hapticSelection, hapticSuccess, setGlobalHapticsEnabled } from '../../hooks/useHaptics';
import {
  defaultBackupService,
  type ExportDeliveryMode,
  type ExportResult,
} from '../../services/storage/backupService';
import { defaultNotificationService } from '../../services/notifications/notificationService';
import {
  isSoundEffectsEnabled,
  setSoundEffectsEnabled,
  isCompletionChimeEnabled,
  setCompletionChimeEnabled,
} from '../../services/audio/audioService';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { ExportDataModal, type ExportFormat } from './ExportDataModal';
import { LanguageModal } from './LanguageModal';
import { TimePickerModal } from './TimePickerModal';
import { CloseButton } from './CloseButton';
import { BottomSheetScrollView, SwipeableBottomSheet } from './SwipeableBottomSheet';
import { resolveActiveLanguage, translate, useTranslation, type LanguagePreference } from '../../i18n';

interface SettingsModalProps {
  visible: boolean;
  theme: ThemeColors;
  totalTasks: number;
  totalLists: number;
  tasks?: Task[];
  autoNightShift?: boolean;
  onToggleAutoNightShift?: (enabled: boolean) => void;
  morningBriefingEnabled: boolean;
  eveningReviewEnabled: boolean;
  morningTime?: string;
  eveningTime?: string;
  onToggleMorningBriefing: (enabled: boolean) => Promise<boolean>;
  onToggleEveningReview: (enabled: boolean) => Promise<boolean>;
  onChangeMorningTime?: (nextTime: string) => Promise<void>;
  onChangeEveningTime?: (nextTime: string) => Promise<void>;
  onClose: () => void;
  onOpenThemeModal?: () => void;
  onExportBackup: (mode?: ExportDeliveryMode) => Promise<ExportResult>;
  onImportBackup: () => Promise<void>;
  onClearAllData?: () => Promise<void>;
  onShowToast: (msg: string, type?: AppToast['type']) => void;
}

const SETTINGS_HAPTIC_KEY = '@noteapp_setting_haptic';
const SETTINGS_CHIME_KEY = '@noteapp_setting_chime';

export function SettingsModal(props: SettingsModalProps) {
  if (!props.visible) return null;
  return <SettingsModalContent {...props} />;
}

function SettingsModalContent({
  visible,
  theme,
  totalTasks,
  totalLists,
  tasks = [],
  autoNightShift = false,
  onToggleAutoNightShift,
  morningBriefingEnabled,
  eveningReviewEnabled,
  morningTime = '09:00',
  eveningTime = '20:30',
  onToggleMorningBriefing,
  onToggleEveningReview,
  onChangeMorningTime,
  onChangeEveningTime,
  onClose,
  onOpenThemeModal,
  onExportBackup,
  onImportBackup,
  onClearAllData,
  onShowToast,
}: SettingsModalProps) {
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isClearingData, setIsClearingData] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isLanguageOpen, setIsLanguageOpen] = useState(false);
  const [editingTimeTarget, setEditingTimeTarget] = useState<'morning' | 'evening' | null>(null);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [chimeEnabled, setChimeEnabled] = useState(() => isCompletionChimeEnabled());
  const [sfxEnabled, setSfxEnabled] = useState(() => isSoundEffectsEnabled());
  const { t, language, languagePreference, setLanguagePreference } = useTranslation();

  useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem(SETTINGS_HAPTIC_KEY).then(val => {
      if (val !== null) {
        const enabled = val === 'true';
        setHapticsEnabled(enabled);
        setGlobalHapticsEnabled(enabled);
      }
    });
    AsyncStorage.getItem(SETTINGS_CHIME_KEY).then(val => {
      if (val !== null) {
        const enabled = val === 'true';
        setChimeEnabled(enabled);
        if (enabled !== isCompletionChimeEnabled()) {
          void setCompletionChimeEnabled(enabled);
        }
      }
    });
  }, [visible]);

  const handleToggleSfx = async (enabled: boolean) => {
    setSfxEnabled(enabled);
    await setSoundEffectsEnabled(enabled);
    onShowToast(t(enabled ? 'settings.toasts.sfxOn' : 'settings.toasts.sfxOff'));
  };

  const confirmNotificationPermissionIfNeeded = async (): Promise<boolean> => {
    if (!defaultNotificationService.isSupported) return true;
    const alreadyGranted = await defaultNotificationService.hasPermission();
    if (alreadyGranted) return true;

    return new Promise(resolve => {
      Alert.alert(
        t('settings.notificationRationaleTitle'),
        t('settings.notificationRationaleMessage'),
        [
          { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
          { text: t('settings.notificationRationaleAllow'), onPress: () => resolve(true) },
        ]
      );
    });
  };

  const handleToggleMorning = async (enabled: boolean) => {
    hapticLight();
    if (enabled) {
      const proceed = await confirmNotificationPermissionIfNeeded();
      if (!proceed) return;
    }
    const ok = await onToggleMorningBriefing(enabled);
    if (enabled && !ok) {
      onShowToast(t('settings.toasts.notificationPermissionDenied'), 'warning');
      return;
    }
    onShowToast(
      t(enabled ? 'settings.toasts.morningOn' : 'settings.toasts.morningOff', { time: morningTime }),
      enabled ? 'success' : 'info'
    );
  };

  const handleToggleEvening = async (enabled: boolean) => {
    hapticLight();
    if (enabled) {
      const proceed = await confirmNotificationPermissionIfNeeded();
      if (!proceed) return;
    }
    const ok = await onToggleEveningReview(enabled);
    if (enabled && !ok) {
      onShowToast(t('settings.toasts.notificationPermissionDenied'), 'warning');
      return;
    }
    onShowToast(
      t(enabled ? 'settings.toasts.eveningOn' : 'settings.toasts.eveningOff', { time: eveningTime }),
      enabled ? 'success' : 'info'
    );
  };

  const handleToggleHaptics = async (enabled: boolean) => {
    setGlobalHapticsEnabled(enabled);
    if (enabled) hapticLight();
    setHapticsEnabled(enabled);
    await AsyncStorage.setItem(SETTINGS_HAPTIC_KEY, String(enabled));
    onShowToast(t(enabled ? 'settings.toasts.hapticsOn' : 'settings.toasts.hapticsOff'));
  };

  const handleToggleChime = async (enabled: boolean) => {
    hapticLight();
    setChimeEnabled(enabled);
    await setCompletionChimeEnabled(enabled);
    onShowToast(t(enabled ? 'settings.toasts.chimeOn' : 'settings.toasts.chimeOff'));
  };

  const handleSelectLanguage = async (nextPref: LanguagePreference) => {
    if (nextPref === languagePreference) return;
    hapticSelection();
    await setLanguagePreference(nextPref);
    const labelKey =
      nextPref === 'system'
        ? 'settings.languageOptions.system'
        : nextPref === 'tr'
        ? 'settings.languageOptions.tr'
        : 'settings.languageOptions.en';
    const nextResolved = resolveActiveLanguage(nextPref);
    onShowToast(
      translate(nextResolved, 'settings.toasts.languageChanged', {
        language: translate(nextResolved, labelKey),
      })
    );
  };

  const handleSelectExportFormat = async (format: ExportFormat, mode: ExportDeliveryMode) => {
    if (exportingFormat !== null) return;
    setExportingFormat(format);
    try {
      let result: ExportResult;
      if (format === 'json') {
        result = await onExportBackup(mode);
      } else if (format === 'ics') {
        result = await defaultBackupService.exportICS(tasks, mode);
        if (result === 'saved') {
          hapticSuccess();
          onShowToast(t('settings.toasts.exportSaved'), 'success');
        }
      } else {
        result = await defaultBackupService.exportMarkdown(tasks, mode);
        if (result === 'saved') {
          hapticSuccess();
          onShowToast(t('settings.toasts.exportSaved'), 'success');
        }
      }
      if (result !== 'cancelled') {
        setIsExportModalOpen(false);
      }
    } catch {
      if (format === 'ics') {
        onShowToast(t('settings.toasts.exportIcsErr'), 'error');
      } else if (format === 'md') {
        onShowToast(t('settings.toasts.exportMdErr'), 'error');
      } else {
        onShowToast(t('settings.toasts.exportBackupErr'), 'error');
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const handleImport = async () => {
    hapticLight();
    setIsImporting(true);
    try {
      await onImportBackup();
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmClearData = () => {
    if (!onClearAllData || isClearingData) return;
    hapticLight();
    Alert.alert(
      t('settings.clearConfirmTitle'),
      t('settings.clearConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            setIsClearingData(true);
            try {
              await onClearAllData();
              onClose();
            } finally {
              setIsClearingData(false);
            }
          },
        },
      ]
    );
  };

  const activeLanguageDisplay =
    languagePreference === 'system'
      ? `${t('settings.languageOptions.system')} (${t(
          language === 'tr' ? 'settings.languageOptions.tr' : 'settings.languageOptions.en'
        )})`
      : t(languagePreference === 'tr' ? 'settings.languageOptions.tr' : 'settings.languageOptions.en');

  const activeThemeName =
    theme.name === 'Sakura Rose'
      ? t('themes.sakura')
      : theme.name === 'Matcha Garden'
      ? t('themes.matcha')
      : theme.name === 'Nordic Breeze'
      ? t('themes.nordic')
      : theme.name === 'Midnight Silk'
      ? t('themes.midnight')
      : theme.name;

  return (
    <>
      <SwipeableBottomSheet
        visible={visible && !isPrivacyOpen && !isExportModalOpen && !isLanguageOpen && editingTimeTarget === null}
        onClose={onClose}
        theme={theme}
        maxHeight="88%"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={[styles.sheetTitle, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
              {t('settings.title')}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textDim }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
              {t('settings.subtitleCounts', { tasks: totalTasks, lists: totalLists })}
            </Text>
          </View>
          <CloseButton theme={theme} accessibilityLabel={t('settings.a11yClose')} />
        </View>

        <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {/* 1. Appearance */}
          <Text style={[styles.sectionTitle, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
            {t('settings.sectionAppearance')}
          </Text>
          <View style={[styles.groupCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
            {onOpenThemeModal && (
              <>
                <TouchableOpacity
                  style={styles.groupRow}
                  onPress={() => {
                    hapticLight();
                    onClose();
                    onOpenThemeModal();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                    <Ionicons name="color-palette-outline" size={18} color={theme.primary} />
                  </View>
                  <View style={styles.actionContent}>
                    <Text style={[styles.actionTitle, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                      {t('settings.theme')}
                    </Text>
                    <Text style={[styles.actionDesc, { color: theme.textDim }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                      {activeThemeName}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
                </TouchableOpacity>
                <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
              </>
            )}

            {/* Language Row */}
            <TouchableOpacity
              style={styles.groupRow}
              onPress={() => {
                hapticLight();
                setIsLanguageOpen(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="globe-outline" size={18} color={theme.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                  {t('settings.language')}
                </Text>
                <Text style={[styles.actionDesc, { color: theme.textDim }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                  {activeLanguageDisplay}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
            </TouchableOpacity>

            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />

            <View style={styles.groupRow}>
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="moon-outline" size={18} color={theme.accent || theme.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.autoDarkMode')}
                </Text>
              </View>
              <Switch
                value={autoNightShift}
                onValueChange={(enabled) => {
                  hapticSelection();
                  onToggleAutoNightShift?.(enabled);
                }}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#ffffff"
              />
            </View>
          </View>

          {/* 2. Sound & Haptics */}
          <Text style={[styles.sectionTitle, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
            {t('settings.sectionSoundHaptics')}
          </Text>
          <View style={[styles.groupCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
            <View style={styles.groupRow}>
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="volume-medium-outline" size={18} color={theme.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.soundEffects')}
                </Text>
              </View>
              <Switch
                value={sfxEnabled}
                onValueChange={handleToggleSfx}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#ffffff"
              />
            </View>

            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />

            <View style={styles.groupRow}>
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="musical-notes-outline" size={18} color={theme.accent || theme.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.completionChime')}
                </Text>
              </View>
              <Switch
                value={chimeEnabled}
                onValueChange={handleToggleChime}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#ffffff"
              />
            </View>

            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />

            <View style={styles.groupRow}>
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="radio-outline" size={18} color={theme.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.hapticFeedback')}
                </Text>
              </View>
              <Switch
                value={hapticsEnabled}
                onValueChange={handleToggleHaptics}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#ffffff"
              />
            </View>
          </View>

          {/* 3. Notifications (compact single card) */}
          <Text style={[styles.sectionTitle, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
            {t('settings.sectionNotifications')}
          </Text>
          <View style={[styles.groupCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
            <View style={styles.compactRow}>
              <View style={[styles.compactIconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="sunny-outline" size={16} color={theme.primary} />
              </View>
              <View style={styles.compactLabelRow}>
                <Text style={[styles.actionTitle, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                  {t('settings.morningBriefing')}
                </Text>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    setEditingTimeTarget('morning');
                  }}
                  style={({ pressed }) => [
                    styles.timePill,
                    {
                      backgroundColor: morningBriefingEnabled ? theme.primaryLight : theme.surface,
                      borderColor: morningBriefingEnabled ? theme.primary : theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.a11yEditMorningTime', { time: morningTime })}
                >
                  <Text
                    style={[
                      styles.timePillText,
                      { color: morningBriefingEnabled ? theme.primary : theme.textMuted },
                    ]}
                    maxFontSizeMultiplier={1.25}
                  >
                    {morningTime}
                  </Text>
                </Pressable>
              </View>
              <Switch
                value={morningBriefingEnabled}
                onValueChange={handleToggleMorning}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#ffffff"
              />
            </View>

            <View style={[styles.compactDivider, { backgroundColor: theme.border }]} />

            <View style={styles.compactRow}>
              <View style={[styles.compactIconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="moon-outline" size={16} color={theme.accent || theme.primary} />
              </View>
              <View style={styles.compactLabelRow}>
                <Text style={[styles.actionTitle, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                  {t('settings.eveningReview')}
                </Text>
                <Pressable
                  onPress={() => {
                    hapticLight();
                    setEditingTimeTarget('evening');
                  }}
                  style={({ pressed }) => [
                    styles.timePill,
                    {
                      backgroundColor: eveningReviewEnabled ? theme.primaryLight : theme.surface,
                      borderColor: eveningReviewEnabled ? theme.primary : theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.a11yEditEveningTime', { time: eveningTime })}
                >
                  <Text
                    style={[
                      styles.timePillText,
                      { color: eveningReviewEnabled ? theme.primary : theme.textMuted },
                    ]}
                    maxFontSizeMultiplier={1.25}
                  >
                    {eveningTime}
                  </Text>
                </Pressable>
              </View>
              <Switch
                value={eveningReviewEnabled}
                onValueChange={handleToggleEvening}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#ffffff"
              />
            </View>
          </View>

          {/* 4. Data */}
          <Text style={[styles.sectionTitle, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
            {t('settings.sectionData')}
          </Text>
          <View style={[styles.groupCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
            <TouchableOpacity
              style={styles.groupRow}
              onPress={() => {
                hapticLight();
                setIsExportModalOpen(true);
              }}
              disabled={exportingFormat !== null}
              activeOpacity={0.7}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                {exportingFormat !== null ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Ionicons name="share-outline" size={18} color={theme.primary} />
                )}
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.exportData')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
            </TouchableOpacity>

            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />

            <TouchableOpacity
              style={styles.groupRow}
              onPress={handleImport}
              disabled={isImporting}
              activeOpacity={0.7}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                {isImporting ? (
                  <ActivityIndicator size="small" color={theme.accent || theme.primary} />
                ) : (
                  <Ionicons name="download-outline" size={18} color={theme.accent || theme.primary} />
                )}
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.restoreBackup')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
            </TouchableOpacity>

            <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />

            <TouchableOpacity
              style={styles.groupRow}
              onPress={() => {
                hapticLight();
                setIsPrivacyOpen(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                <Ionicons name="shield-checkmark-outline" size={18} color={theme.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={[styles.actionTitle, { color: theme.text }]} maxFontSizeMultiplier={1.35}>
                  {t('settings.privacyPolicy')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
            </TouchableOpacity>

            {onClearAllData && (
              <>
                <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />
                <TouchableOpacity
                  style={styles.groupRow}
                  onPress={handleConfirmClearData}
                  disabled={isClearingData}
                  activeOpacity={0.7}
                >
                  <View style={[styles.iconCircle, { backgroundColor: withAlpha(theme.danger, theme.isDark ? 0.2 : 0.12) }]}>
                    {isClearingData ? (
                      <ActivityIndicator size="small" color={theme.danger} />
                    ) : (
                      <Ionicons name="trash-outline" size={18} color={theme.danger} />
                    )}
                  </View>
                  <View style={styles.actionContent}>
                    <Text style={[styles.actionTitle, { color: theme.danger }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
                      {t('settings.clearAllData')}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* App Footer */}
          <View style={styles.footer}>
            <Text style={[styles.footerTitle, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
              {t('settings.footerTitle')}
            </Text>
            <Text style={[styles.footerSub, { color: theme.textDim }]} maxFontSizeMultiplier={1.35}>
              {t('settings.footerVersion')}
            </Text>
          </View>
        </BottomSheetScrollView>
      </SwipeableBottomSheet>

      <ExportDataModal
        visible={isExportModalOpen}
        theme={theme}
        exportingFormat={exportingFormat}
        onSelectFormat={handleSelectExportFormat}
        onClose={() => {
          if (exportingFormat === null) {
            setIsExportModalOpen(false);
          }
        }}
      />

      <LanguageModal
        visible={visible && isLanguageOpen}
        theme={theme}
        currentPreference={languagePreference}
        onSelectLanguage={(pref) => {
          void handleSelectLanguage(pref);
        }}
        onClose={() => setIsLanguageOpen(false)}
      />

      <PrivacyPolicyModal
        visible={isPrivacyOpen}
        theme={theme}
        onClose={() => setIsPrivacyOpen(false)}
        onShowToast={onShowToast}
      />

      <TimePickerModal
        visible={visible && editingTimeTarget !== null}
        title={
          editingTimeTarget === 'evening'
            ? t('settings.eveningTimeTitle')
            : t('settings.morningTimeTitle')
        }
        initialTime={editingTimeTarget === 'evening' ? eveningTime : morningTime}
        presets={
          editingTimeTarget === 'evening'
            ? ['19:00', '20:00', '20:30', '21:30']
            : ['07:30', '08:00', '09:00', '10:00']
        }
        theme={theme}
        onConfirm={(nextTime) => {
          if (editingTimeTarget === 'evening') {
            void onChangeEveningTime?.(nextTime).then(() => {
              onShowToast(t('settings.toasts.eveningTimeUpdated', { time: nextTime }), 'success');
            });
          } else if (editingTimeTarget === 'morning') {
            void onChangeMorningTime?.(nextTime).then(() => {
              onShowToast(t('settings.toasts.morningTimeUpdated', { time: nextTime }), 'success');
            });
          }
        }}
        onClose={() => setEditingTimeTarget(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  scrollContent: {
    paddingBottom: 16,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  groupCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingVertical: 11,
    paddingHorizontal: 14,
    gap: 12,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 60,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
    gap: 10,
  },
  compactIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactLabelRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  timePillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  compactDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 54,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  actionDesc: {
    fontSize: 11,
    marginTop: 1,
  },
  footer: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 6,
  },
  footerTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerSub: {
    fontSize: 10,
    marginTop: 2,
  },
});
