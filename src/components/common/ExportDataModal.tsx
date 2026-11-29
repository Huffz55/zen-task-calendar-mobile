import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors, withAlpha } from '../../constants/colors';
import { hapticLight, hapticSelection } from '../../hooks/useHaptics';
import { CloseButton } from './CloseButton';
import { BottomSheetScrollView, SwipeableBottomSheet } from './SwipeableBottomSheet';
import { useTranslation } from '../../i18n';
import type { ExportDeliveryMode } from '../../services/storage/backupService';

export type ExportFormat = 'json' | 'ics' | 'md';
export type { ExportDeliveryMode };

const DEFAULT_EXPORT_MODE: ExportDeliveryMode = Platform.OS === 'android' ? 'save' : 'share';

interface ExportDataModalProps {
  visible: boolean;
  theme: ThemeColors;
  exportingFormat: ExportFormat | null;
  onSelectFormat: (format: ExportFormat, mode: ExportDeliveryMode) => Promise<void>;
  onClose: () => void;
}

interface ExportOptionConfig {
  id: ExportFormat;
  title: string;
  description: string;
  badgeLabel?: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export function ExportDataModal({
  visible,
  theme,
  exportingFormat,
  onSelectFormat,
  onClose,
}: ExportDataModalProps) {
  const { t } = useTranslation();
  const [deliveryMode, setDeliveryMode] = useState<ExportDeliveryMode>(DEFAULT_EXPORT_MODE);
  const isBusy = exportingFormat !== null;

  const handleClose = () => {
    setDeliveryMode(DEFAULT_EXPORT_MODE);
    onClose();
  };

  const exportOptions: ExportOptionConfig[] = [
    {
      id: 'json',
      title: t('exportModal.jsonTitle'),
      description: t('exportModal.jsonDesc'),
      badgeLabel: t('exportModal.jsonBadge'),
      icon: 'archive-outline',
    },
    {
      id: 'ics',
      title: t('exportModal.icsTitle'),
      description: t('exportModal.icsDesc'),
      icon: 'calendar-outline',
    },
    {
      id: 'md',
      title: t('exportModal.mdTitle'),
      description: t('exportModal.mdDesc'),
      icon: 'document-text-outline',
    },
  ];

  const deliveryModes: {
    id: ExportDeliveryMode;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { id: 'save', label: t('exportModal.modeSave'), icon: 'folder-outline' },
    { id: 'share', label: t('exportModal.modeShare'), icon: 'share-outline' },
  ];

  return (
    <SwipeableBottomSheet visible={visible} onClose={handleClose} theme={theme} maxHeight="80%" closeDisabled={isBusy}>
      <View style={styles.header}>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
            {t('exportModal.title')}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textDim }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>
            {deliveryMode === 'save' ? t('exportModal.subtitleSave') : t('exportModal.subtitleShare')}
          </Text>
        </View>
        <CloseButton theme={theme} disabled={isBusy} accessibilityLabel={t('exportModal.a11yClose')} />
      </View>

      <View
        style={[
          styles.segmentedControl,
          { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
        ]}
        accessibilityRole="tablist"
      >
        {deliveryModes.map(modeOption => {
          const isSelected = deliveryMode === modeOption.id;
          return (
            <Pressable
              key={modeOption.id}
              onPress={() => {
                if (isBusy || isSelected) return;
                hapticSelection();
                setDeliveryMode(modeOption.id);
              }}
              disabled={isBusy}
              style={({ pressed }) => [
                styles.segmentBtn,
                isSelected && {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
                { opacity: isBusy ? 0.6 : pressed ? 0.8 : 1 },
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected, disabled: isBusy }}
            >
              <Ionicons
                name={modeOption.icon}
                size={15}
                color={isSelected ? theme.primary : theme.textDim}
              />
              <Text
                style={[
                  styles.segmentLabel,
                  {
                    color: isSelected ? theme.text : theme.textDim,
                    fontWeight: isSelected ? '600' : '500',
                  },
                ]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
              >
                {modeOption.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View
          style={[
            styles.groupedList,
            {
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
            },
          ]}
        >
          {exportOptions.map((option, index) => {
            const isExportingThis = exportingFormat === option.id;
            const isHighlighted = Boolean(option.badgeLabel);
            const showDivider = index < exportOptions.length - 1;

            return (
              <React.Fragment key={option.id}>
                <TouchableOpacity
                  style={[
                    styles.row,
                    { opacity: isBusy && !isExportingThis ? 0.5 : 1 },
                  ]}
                  onPress={() => {
                    hapticLight();
                    void onSelectFormat(option.id, deliveryMode);
                  }}
                  disabled={isBusy}
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel={
                    option.badgeLabel
                      ? `${option.title}, ${option.badgeLabel}`
                      : option.title
                  }
                >
                  <View
                    style={[
                      styles.iconWrap,
                      {
                        backgroundColor: isHighlighted
                          ? theme.primaryLight
                          : withAlpha(theme.textDim, theme.isDark ? 0.14 : 0.08),
                      },
                    ]}
                  >
                    {isExportingThis ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : (
                      <Ionicons
                        name={option.icon}
                        size={18}
                        color={isHighlighted ? theme.primary : theme.textMuted}
                      />
                    )}
                  </View>

                  <View style={styles.rowBody}>
                    <View style={styles.titleRow}>
                      <Text
                        style={[styles.rowTitle, { color: theme.text }]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.35}
                      >
                        {option.title}
                      </Text>
                      {option.badgeLabel && (
                        <View style={[styles.badgePill, { backgroundColor: theme.primaryLight }]}>
                          <Text
                            style={[styles.badgeText, { color: theme.primary }]}
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.35}
                          >
                            {option.badgeLabel}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text
                      style={[styles.rowDescription, { color: theme.textDim }]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.35}
                    >
                      {option.description}
                    </Text>
                  </View>

                  <Ionicons name="chevron-forward" size={16} color={theme.textDim} />
                </TouchableOpacity>

                {showDivider && (
                  <View style={[styles.divider, { backgroundColor: theme.border }]} />
                )}
              </React.Fragment>
            );
          })}
        </View>
      </BottomSheetScrollView>
    </SwipeableBottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  headerTextWrap: {
    flex: 1,
    marginRight: 10,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  segmentedControl: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  segmentLabel: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
  scrollContent: {
    paddingBottom: 10,
  },
  groupedList: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  badgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  rowDescription: {
    fontSize: 12,
    lineHeight: 16,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 60,
  },
});
