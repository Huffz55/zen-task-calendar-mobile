import { LayoutAnimation, Platform } from 'react-native';
import { isReduceMotionEnabled } from '../hooks/useReducedMotion';

export const PRESS_SPRING_CONFIG = {
  damping: 18,
  stiffness: 280,
  mass: 0.6,
  useNativeDriver: true,
} as const;

/**
 * Silky smooth layout animation for list updates, task additions, and deletions.
 * Automatically suppressed on Android (where global LayoutAnimation triggers
 * full-tree Fabric passes and frame drops on low/mid-tier & 120Hz devices)
 * and when OS Reduce Motion / Remove Animations is enabled.
 */
export function springLayout() {
  if (Platform.OS === 'android' || isReduceMotionEnabled()) return;
  try {
    LayoutAnimation.configureNext({
      duration: 240,
      create: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
      update: {
        type: LayoutAnimation.Types.spring,
        springDamping: 0.85,
      },
      delete: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
    });
  } catch {
    // Graceful fallback
  }
}

/**
 * Soft fade/ease layout animation for toggling pills, modals, and disclosures.
 * Automatically suppressed on Android and when OS Reduce Motion is enabled.
 */
export function animateLayout() {
  if (Platform.OS === 'android' || isReduceMotionEnabled()) return;
  try {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        200,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity
      )
    );
  } catch {
    // Graceful fallback
  }
}
