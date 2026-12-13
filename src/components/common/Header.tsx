import { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeColors, withAlpha } from '../../constants/colors';
import { Ionicons } from '@expo/vector-icons';
import { hapticLight } from '../../hooks/useHaptics';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { useTranslation } from '../../i18n';

interface HeaderProps {
  theme: ThemeColors;
  onOpenThemeModal: () => void;
  onOpenSettingsModal?: () => void;
  onOpenSyncModal?: () => void;
  onOpenEveningReview?: () => void;
  title?: string;
  subtitle?: string;
}

export const Header = memo(function Header({
  theme,
  onOpenThemeModal,
  onOpenSettingsModal,
  onOpenSyncModal,
  onOpenEveningReview,
  title,
  subtitle,
}: HeaderProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { contentMaxWidth, horizontalPadding } = useResponsiveLayout();
  const safeTopPadding = Math.max(insets.top, Platform.OS === 'android' ? 28 : 20) + 6;
  const resolvedTitle = title ?? t('header.defaultTitle');

  return (
    <View style={[styles.outerContainer, { borderBottomColor: theme.border, paddingTop: safeTopPadding }]}>
      <View
        style={[
          styles.container,
          { paddingHorizontal: horizontalPadding },
          contentMaxWidth ? { maxWidth: contentMaxWidth } : null,
        ]}
      >
        <View style={styles.left}>
        {subtitle ? (
          <View style={styles.greetingRow}>
            <Text
              style={[styles.subtitle, { color: theme.textSecondary }]}
              numberOfLines={1}
              ellipsizeMode="tail"
              maxFontSizeMultiplier={1.35}
            >
              {subtitle}
            </Text>
          </View>
        ) : null}
        <Text
          style={[styles.title, { color: theme.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          ellipsizeMode="tail"
          maxFontSizeMultiplier={1.35}
        >
          {resolvedTitle}
        </Text>
      </View>

      <View style={styles.rightActions}>
        {onOpenEveningReview && (
          <TouchableOpacity
            style={[styles.headerIconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            onPress={() => {
              hapticLight();
              onOpenEveningReview();
            }}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('header.a11yEveningReview')}
          >
            <Ionicons name="moon-outline" size={16} color={theme.primary} />
          </TouchableOpacity>
        )}

        {onOpenSyncModal && (
          <TouchableOpacity
            style={[styles.headerIconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            onPress={() => {
              hapticLight();
              onOpenSyncModal();
            }}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('header.a11yCloudSync')}
          >
            <Ionicons name="cloud-outline" size={16} color={theme.primary} />
          </TouchableOpacity>
        )}

        {onOpenSettingsModal && (
          <TouchableOpacity
            style={[styles.headerIconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            onPress={() => {
              hapticLight();
              onOpenSettingsModal();
            }}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('header.a11ySettings')}
          >
            <Ionicons name="settings-outline" size={16} color={theme.text} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.themeButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => {
            hapticLight();
            onOpenThemeModal();
          }}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={t('header.a11yChangeTheme')}
        >
          <View
            style={[
              styles.themeDot,
              {
                backgroundColor: theme.primary,
                borderColor: withAlpha(theme.text, 0.16),
              },
            ]}
          />
          <Ionicons name="color-palette-outline" size={16} color={theme.primary} />
        </TouchableOpacity>
      </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    width: '100%',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  container: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  left: {
    flex: 1,
    marginRight: 8,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  themeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
  themeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
