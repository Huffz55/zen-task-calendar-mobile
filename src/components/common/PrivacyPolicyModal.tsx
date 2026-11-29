import {
  Linking,
  Pressable,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../../constants/colors';
import { AppToast } from '../../types';
import { hapticLight, hapticSuccess } from '../../hooks/useHaptics';
import { CloseButton } from './CloseButton';
import { BottomSheetScrollView, SwipeableBottomSheet, useBottomSheetClose } from './SwipeableBottomSheet';
import { useTranslation } from '../../i18n';

const SUPPORT_EMAIL = 'huffz.dev@gmail.com';
const SUPPORT_MAILTO_URL = `mailto:${SUPPORT_EMAIL}?subject=Kanso%20Support`;

interface PrivacyPolicyModalProps {
  visible: boolean;
  theme: ThemeColors;
  onClose: () => void;
  onShowToast?: (msg: string, type?: AppToast['type']) => void;
}

export function PrivacyPolicyModal({ visible, theme, onClose, onShowToast }: PrivacyPolicyModalProps) {
  return (
    <SwipeableBottomSheet visible={visible} onClose={onClose} theme={theme} maxHeight="82%">
      <PrivacyPolicyContent theme={theme} onShowToast={onShowToast} />
    </SwipeableBottomSheet>
  );
}

function PrivacyPolicyContent({
  theme,
  onShowToast,
}: {
  theme: ThemeColors;
  onShowToast?: (msg: string, type?: AppToast['type']) => void;
}) {
  const { t } = useTranslation();
  const sheetClose = useBottomSheetClose();

  const handleContactPress = async () => {
    hapticLight();
    try {
      await Linking.openURL(SUPPORT_MAILTO_URL);
    } catch {
      try {
        await Clipboard.setStringAsync(SUPPORT_EMAIL);
        hapticSuccess();
        onShowToast?.(t('privacy.contactEmailCopied'));
      } catch {
        // Ignore clipboard errors on unsupported environments
      }
    }
  };

  const sections = [
    {
      id: 'local',
      icon: 'phone-portrait-outline' as const,
      title: t('privacy.localTitle'),
      body: t('privacy.localBody'),
    },
    {
      id: 'sync',
      icon: 'cloud-outline' as const,
      title: t('privacy.syncTitle'),
      body: t('privacy.syncBody'),
    },
    {
      id: 'tracking',
      icon: 'shield-checkmark-outline' as const,
      title: t('privacy.trackingTitle'),
      body: t('privacy.trackingBody'),
    },
    {
      id: 'export',
      icon: 'trash-outline' as const,
      title: t('privacy.exportTitle'),
      body: t('privacy.exportBody'),
    },
    {
      id: 'changes',
      icon: 'document-text-outline' as const,
      title: t('privacy.changesTitle'),
      body: t('privacy.changesBody'),
    },
    {
      id: 'contact',
      icon: 'mail-outline' as const,
      title: t('privacy.contactTitle'),
      body: t('privacy.contactBody'),
      isContact: true,
    },
  ];

  return (
    <>
      <View style={styles.header}>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {t('privacy.title')}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textDim }]} numberOfLines={1}>
            {t('privacy.subtitle')}
          </Text>
        </View>
        <CloseButton theme={theme} accessibilityLabel={t('privacy.a11yClose')} />
      </View>

      <BottomSheetScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {sections.map((sec) => (
          <View
            key={sec.id}
            style={[
              styles.card,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <View style={[styles.iconBadge, { backgroundColor: theme.primaryLight }]}>
                <Ionicons name={sec.icon} size={16} color={theme.primary} />
              </View>
              <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={2}>
                {sec.title}
              </Text>
            </View>
            <Text style={[styles.cardBody, { color: theme.textDim }]}>{sec.body}</Text>
            {sec.isContact && (
              <Pressable
                onPress={() => {
                  void handleContactPress();
                }}
                style={({ pressed }) => [
                  styles.emailLinkBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 8 }}
                accessibilityRole="link"
                accessibilityLabel={t('privacy.a11yContactEmail', { email: t('privacy.contactEmail') })}
              >
                <Text style={[styles.emailLinkText, { color: theme.primary }]}>
                  {t('privacy.contactEmail')}
                </Text>
                <Ionicons name="open-outline" size={14} color={theme.primary} />
              </Pressable>
            )}
          </View>
        ))}
      </BottomSheetScrollView>

      <TouchableOpacity
        style={[styles.doneBtn, { backgroundColor: theme.primary }]}
        onPress={() => {
          hapticLight();
          sheetClose?.();
        }}
        activeOpacity={0.85}
      >
        <Text style={[styles.doneBtnText, { color: theme.onPrimary }]}>{t('common.close')}</Text>
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTextWrap: {
    flex: 1,
    marginRight: 8,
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
  scrollContent: {
    gap: 10,
    paddingBottom: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  cardBody: {
    fontSize: 12,
    lineHeight: 18,
  },
  emailLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 8,
    paddingVertical: 6,
  },
  emailLinkText: {
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  doneBtn: {
    marginTop: 12,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
