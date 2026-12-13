import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
  type NativeGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ThemeColors } from '../../constants/colors';
import { hapticSelection } from '../../hooks/useHaptics';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import {
  computeAndroidKeyboardOffset,
  computeSheetMaxHeight,
  parseMaxHeightRatio,
} from '../../utils/bottomSheetLayout';
import { ModalPortal } from './ModalPortal';

interface SwipeableBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  children: React.ReactNode;
  maxHeight?: ViewStyle['maxHeight'];
  sheetStyle?: StyleProp<ViewStyle>;
  useKeyboardAvoiding?: boolean;
  closeDisabled?: boolean;
}

interface BottomSheetContextValue {
  reportScrollOffset: (offsetY: number) => void;
  requestClose: () => void;
  nativeScrollGesture: NativeGesture;
}

const BottomSheetContext = createContext<BottomSheetContextValue | null>(null);

const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY_PX_S = 650;
const BODY_MIN_VELOCITY_DRAG_DISTANCE = 40;
const HANDLE_MIN_VELOCITY_DRAG_DISTANCE = 24;
const OPEN_ANIM_DURATION_MS = 280;
const CLOSE_ANIM_DURATION_MS = 260;
const SNAP_BACK_DURATION_MS = 200;
const SHEET_OFFSCREEN_PADDING = 32;
const OPEN_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const CLOSE_EASING = Easing.bezier(0.32, 0.72, 0, 1);

/**
 * Returns the nearest parent SwipeableBottomSheet animated-close trigger, or null
 * when called outside a SwipeableBottomSheet.
 */
export function useBottomSheetClose(): (() => void) | null {
  const sheetCtx = useContext(BottomSheetContext);
  return sheetCtx ? sheetCtx.requestClose : null;
}

/**
 * ScrollView aware of parent SwipeableBottomSheet so downward pull-to-dismiss
 * engages smoothly on the UI thread when scrolled to top (`offsetY <= 0`)
 * without interfering with normal scrolling.
 */
export function BottomSheetScrollView({
  ref,
  onScroll,
  bounces = false,
  overScrollMode = 'never',
  scrollEventThrottle = 16,
  style,
  children,
  ...rest
}: ScrollViewProps & { ref?: React.Ref<ScrollView> }) {
  const sheetCtx = useContext(BottomSheetContext);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      sheetCtx?.reportScrollOffset(event.nativeEvent.contentOffset.y);
      onScroll?.(event);
    },
    [sheetCtx, onScroll]
  );

  const scrollNode = (
    <ScrollView
      ref={ref}
      {...rest}
      style={[styles.scrollView, style]}
      bounces={bounces}
      overScrollMode={overScrollMode}
      scrollEventThrottle={scrollEventThrottle}
      onScroll={handleScroll}
    >
      {children}
    </ScrollView>
  );

  if (sheetCtx) {
    return (
      <GestureDetector gesture={sheetCtx.nativeScrollGesture}>
        {scrollNode}
      </GestureDetector>
    );
  }

  return scrollNode;
}

function getDismissTargetY(
  sheetHeight: number,
  fallbackHiddenY: number,
  androidKeyboardPadding: number,
  useKeyboardAvoiding: boolean
) {
  'worklet';
  if (sheetHeight <= 0) return fallbackHiddenY;
  const keyboardOffset =
    Platform.OS === 'android' && useKeyboardAvoiding ? androidKeyboardPadding : 0;
  return sheetHeight + keyboardOffset + SHEET_OFFSCREEN_PADDING;
}

function SwipeableBottomSheetContent({
  onClose,
  theme,
  children,
  maxHeight = '88%',
  sheetStyle,
  useKeyboardAvoiding = false,
  closeDisabled = false,
}: Omit<SwipeableBottomSheetProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { sheetMaxWidth } = useResponsiveLayout();
  const { height: windowHeight } = useWindowDimensions();
  const fallbackHiddenY = Math.max(600, windowHeight);
  const safeBottomPadding = Math.max(insets.bottom + 14, Platform.OS === 'ios' ? 28 : 22);

  const initialKeyboardHeight =
    Platform.OS === 'android' &&
    useKeyboardAvoiding &&
    typeof Keyboard.metrics === 'function'
      ? Keyboard.metrics()?.height ?? 0
      : 0;
  const initialKeyboardVisible =
    initialKeyboardHeight > 0 ||
    (typeof Keyboard.isVisible === 'function' ? Keyboard.isVisible() : false);

  // React state for layout-driving values (dynamic maxHeight & keyboard visibility)
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [androidKeyboardOffset, setAndroidKeyboardOffset] = useState(() =>
    initialKeyboardHeight > 0
      ? computeAndroidKeyboardOffset({
          rawKeyboardHeight: initialKeyboardHeight,
          currentContainerHeight: windowHeight,
          unshrunkContainerHeight: 0,
          screenHeight: Dimensions.get('screen').height,
        })
      : 0
  );
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(initialKeyboardVisible);

  // UI-thread shared values (mutated via .set()/.get() for React Compiler compatibility)
  const sheetHeightSV = useSharedValue(0);
  const overlayHeightSV = useSharedValue(0);
  const androidKeyboardPaddingSV = useSharedValue(androidKeyboardOffset);
  const isKeyboardVisibleSV = useSharedValue(initialKeyboardVisible);
  const safeBottomPaddingSV = useSharedValue(safeBottomPadding);
  const fallbackHiddenYSV = useSharedValue(fallbackHiddenY);
  const hasMeasuredSV = useSharedValue(false);
  const translateY = useSharedValue(reducedMotion ? 0 : fallbackHiddenY);
  const backdropOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const isClosingSV = useSharedValue(false);
  const closePhaseSV = useSharedValue<0 | 1 | 2>(0); // 0=idle, 1=closing, 2=closed
  const closeDisabledSV = useSharedValue(closeDisabled);
  const reducedMotionSV = useSharedValue(reducedMotion);
  const useKeyboardAvoidingSV = useSharedValue(useKeyboardAvoiding);
  const scrollOffsetSV = useSharedValue(0);
  const hasPassedThresholdSV = useSharedValue(false);
  const isHandleActiveSV = useSharedValue(false);
  const canSheetDragSV = useSharedValue(false);
  const sheetDragOriginYSV = useSharedValue(0);

  // JS refs for double-close guards and stable callbacks
  const isClosingJSRef = useRef(false);
  const hasCompletedCloseRef = useRef(false);
  const hasDismissedKeyboardRef = useRef(false);
  const isKeyboardVisibleRef = useRef(initialKeyboardVisible);
  const closeDisabledRef = useRef(closeDisabled);
  const reducedMotionRef = useRef(reducedMotion);
  const onCloseRef = useRef(onClose);
  const rawKeyboardHeightRef = useRef(initialKeyboardHeight);
  const unshrunkContainerHeightRef = useRef(0);
  const currentContainerHeightRef = useRef(0);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    safeBottomPaddingSV.set(safeBottomPadding);
  }, [safeBottomPadding, safeBottomPaddingSV]);

  useEffect(() => {
    fallbackHiddenYSV.set(fallbackHiddenY);
  }, [fallbackHiddenY, fallbackHiddenYSV]);

  useEffect(() => {
    closeDisabledRef.current = closeDisabled;
    closeDisabledSV.set(closeDisabled);
  }, [closeDisabled, closeDisabledSV]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    reducedMotionSV.set(reducedMotion);
  }, [reducedMotion, reducedMotionSV]);

  useEffect(() => {
    useKeyboardAvoidingSV.set(useKeyboardAvoiding);
    if (!useKeyboardAvoiding) {
      rawKeyboardHeightRef.current = 0;
      androidKeyboardPaddingSV.set(0);
    }
  }, [androidKeyboardPaddingSV, useKeyboardAvoiding, useKeyboardAvoidingSV]);

  const applyAndroidKeyboardPadding = useCallback(() => {
    if (
      Platform.OS !== 'android' ||
      !useKeyboardAvoiding ||
      isClosingJSRef.current ||
      isClosingSV.get()
    ) {
      return;
    }

    const kbHeight = rawKeyboardHeightRef.current;
    const currentH = currentContainerHeightRef.current;
    if (kbHeight <= 0) {
      if (currentH > unshrunkContainerHeightRef.current) {
        unshrunkContainerHeightRef.current = currentH;
      }
      androidKeyboardPaddingSV.set(0);
      setAndroidKeyboardOffset(prev => (prev === 0 ? prev : 0));
      return;
    }

    const nextOffset = computeAndroidKeyboardOffset({
      rawKeyboardHeight: kbHeight,
      currentContainerHeight: currentH,
      unshrunkContainerHeight: unshrunkContainerHeightRef.current,
      screenHeight: Dimensions.get('screen').height,
    });

    androidKeyboardPaddingSV.set(nextOffset);
    setAndroidKeyboardOffset(prev => (prev === nextOffset ? prev : nextOffset));
  }, [androidKeyboardPaddingSV, isClosingSV, useKeyboardAvoiding]);

  useEffect(() => {
    const handleShow = (kbHeight: number) => {
      if (isClosingJSRef.current || isClosingSV.get()) return;
      isKeyboardVisibleRef.current = true;
      isKeyboardVisibleSV.set(true);
      setIsKeyboardVisible(true);
      if (Platform.OS === 'android' && useKeyboardAvoiding && kbHeight > 0) {
        rawKeyboardHeightRef.current = kbHeight;
        applyAndroidKeyboardPadding();
      }
    };

    const handleHide = () => {
      isKeyboardVisibleRef.current = false;
      isKeyboardVisibleSV.set(false);
      setIsKeyboardVisible(false);
      rawKeyboardHeightRef.current = 0;
      if (isClosingJSRef.current || isClosingSV.get()) return;
      if (Platform.OS === 'android' && useKeyboardAvoiding) {
        androidKeyboardPaddingSV.set(0);
        setAndroidKeyboardOffset(0);
      }
    };

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, event => {
      const kbHeight = event.endCoordinates?.height ?? 0;
      if (kbHeight > 0) {
        handleShow(kbHeight);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      handleHide();
    });

    const frameSub =
      Platform.OS === 'android'
        ? Keyboard.addListener('keyboardDidChangeFrame', event => {
            if (isClosingJSRef.current || isClosingSV.get()) return;
            const kbHeight = event.endCoordinates?.height ?? 0;
            if (kbHeight <= 0) {
              handleHide();
            } else if (isKeyboardVisibleRef.current) {
              handleShow(kbHeight);
            }
          })
        : null;

    return () => {
      showSub.remove();
      hideSub.remove();
      frameSub?.remove();
    };
  }, [
    androidKeyboardPaddingSV,
    applyAndroidKeyboardPadding,
    isClosingSV,
    isKeyboardVisibleSV,
    useKeyboardAvoiding,
  ]);

  useEffect(() => {
    return () => {
      cancelAnimation(translateY);
      cancelAnimation(backdropOpacity);
    };
  }, [backdropOpacity, translateY]);

  const dismissKeyboardOnce = useCallback(() => {
    if (hasDismissedKeyboardRef.current) return;
    hasDismissedKeyboardRef.current = true;
    Keyboard.dismiss();
  }, []);

  const finishCloseOnJS = useCallback(() => {
    if (hasCompletedCloseRef.current) return;
    hasCompletedCloseRef.current = true;
    dismissKeyboardOnce();
    onCloseRef.current();
  }, [dismissKeyboardOnce]);

  const markClosingOnJS = useCallback(() => {
    isClosingJSRef.current = true;
    // Dismiss keyboard immediately alongside the slide-out animation (e.g. swipe-to-dismiss)
    dismissKeyboardOnce();
  }, [dismissKeyboardOnce]);

  useAnimatedReaction(
    () => closePhaseSV.get(),
    (phase, prevPhase) => {
      if (phase === 1 && prevPhase !== 1) {
        scheduleOnRN(markClosingOnJS);
      } else if (phase === 2 && prevPhase !== 2) {
        scheduleOnRN(finishCloseOnJS);
      }
    }
  );

  const dismissWithAnimation = useCallback(() => {
    if (closeDisabledRef.current || isClosingJSRef.current) return;
    isClosingJSRef.current = true;
    dismissKeyboardOnce();

    scheduleOnUI(() => {
      'worklet';
      if (isClosingSV.get() || closeDisabledSV.get()) return;
      isClosingSV.set(true);
      closePhaseSV.set(1);
      cancelAnimation(translateY);
      cancelAnimation(backdropOpacity);

      const targetY = getDismissTargetY(
        sheetHeightSV.get(),
        fallbackHiddenYSV.get(),
        androidKeyboardPaddingSV.get(),
        useKeyboardAvoidingSV.get()
      );

      if (reducedMotionSV.get()) {
        translateY.set(targetY);
        backdropOpacity.set(0);
        closePhaseSV.set(2);
        return;
      }

      backdropOpacity.set(
        withTiming(0, {
          duration: CLOSE_ANIM_DURATION_MS,
          easing: CLOSE_EASING,
        })
      );
      translateY.set(
        withTiming(
          targetY,
          {
            duration: CLOSE_ANIM_DURATION_MS,
            easing: CLOSE_EASING,
          },
          finished => {
            'worklet';
            if (finished) {
              closePhaseSV.set(2);
            }
          }
        )
      );
    });
  }, [
    androidKeyboardPaddingSV,
    backdropOpacity,
    closeDisabledSV,
    closePhaseSV,
    dismissKeyboardOnce,
    fallbackHiddenYSV,
    isClosingSV,
    reducedMotionSV,
    sheetHeightSV,
    translateY,
    useKeyboardAvoidingSV,
  ]);

  const handleBackPress = useCallback(() => {
    const kbVisible =
      isKeyboardVisibleRef.current ||
      (typeof Keyboard.isVisible === 'function' && Keyboard.isVisible());
    if (kbVisible) {
      Keyboard.dismiss();
      return;
    }
    dismissWithAnimation();
  }, [dismissWithAnimation]);

  const handleContainerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (isClosingJSRef.current || isClosingSV.get()) return;
      const nextHeight = event.nativeEvent.layout.height;
      if (nextHeight > 0) {
        overlayHeightSV.set(nextHeight);
        currentContainerHeightRef.current = nextHeight;
        setContainerHeight(prev => (Math.abs(prev - nextHeight) < 1 ? prev : nextHeight));

        const kbIsActuallyVisible =
          typeof Keyboard.isVisible === 'function'
            ? Keyboard.isVisible()
            : isKeyboardVisibleRef.current;

        if (!kbIsActuallyVisible && rawKeyboardHeightRef.current > 0) {
          rawKeyboardHeightRef.current = 0;
          isKeyboardVisibleRef.current = false;
          isKeyboardVisibleSV.set(false);
          setIsKeyboardVisible(false);
        }

        if (rawKeyboardHeightRef.current <= 0 && nextHeight > unshrunkContainerHeightRef.current) {
          unshrunkContainerHeightRef.current = nextHeight;
        }
        applyAndroidKeyboardPadding();
      }
    },
    [applyAndroidKeyboardPadding, isClosingSV, isKeyboardVisibleSV, overlayHeightSV]
  );

  const handleSheetLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = event.nativeEvent.layout.height;
      if (nextHeight <= 0) return;

      const isReduced = reducedMotionRef.current;
      scheduleOnUI((measuredHeight: number, reduced: boolean) => {
        'worklet';
        sheetHeightSV.set(measuredHeight);
        if (hasMeasuredSV.get() || isClosingSV.get()) return;

        hasMeasuredSV.set(true);
        if (reduced) {
          translateY.set(0);
          backdropOpacity.set(1);
          return;
        }

        // Start from exact measured height + padding on the same UI-thread frame
        // so there is zero first-frame jump and no screen-height overshoot.
        translateY.set(measuredHeight + SHEET_OFFSCREEN_PADDING);
        backdropOpacity.set(0);
        translateY.set(
          withTiming(0, {
            duration: OPEN_ANIM_DURATION_MS,
            easing: OPEN_EASING,
          })
        );
        backdropOpacity.set(
          withTiming(1, {
            duration: OPEN_ANIM_DURATION_MS,
            easing: OPEN_EASING,
          })
        );
      }, nextHeight, isReduced);
    },
    [backdropOpacity, hasMeasuredSV, isClosingSV, sheetHeightSV, translateY]
  );

  const reportScrollOffset = useCallback(
    (offsetY: number) => {
      scrollOffsetSV.set(offsetY);
    },
    [scrollOffsetSV]
  );

  const nativeScrollGesture = useMemo(() => Gesture.Native(), []);

  const sheetPanGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!closeDisabled)
        .activeOffsetY(20)
        .failOffsetY(-5)
        .failOffsetX([-16, 16])
        .simultaneousWithExternalGesture(nativeScrollGesture)
        .onBegin(() => {
          'worklet';
          canSheetDragSV.set(
            !isClosingSV.get() &&
              !closeDisabledSV.get() &&
              !isHandleActiveSV.get() &&
              scrollOffsetSV.get() <= 2
          );
        })
        .onStart(event => {
          'worklet';
          if (
            !canSheetDragSV.get() ||
            isClosingSV.get() ||
            closeDisabledSV.get() ||
            isHandleActiveSV.get() ||
            scrollOffsetSV.get() > 2
          ) {
            canSheetDragSV.set(false);
            return;
          }
          sheetDragOriginYSV.set(Math.max(0, event.translationY));
          hasPassedThresholdSV.set(false);
          cancelAnimation(translateY);
          cancelAnimation(backdropOpacity);
        })
        .onUpdate(event => {
          'worklet';
          if (
            !canSheetDragSV.get() ||
            isClosingSV.get() ||
            isHandleActiveSV.get() ||
            scrollOffsetSV.get() > 2
          ) {
            return;
          }
          const nextY = Math.max(0, event.translationY - sheetDragOriginYSV.get());
          translateY.set(nextY);

          const dismissY = getDismissTargetY(
            sheetHeightSV.get(),
            fallbackHiddenYSV.get(),
            androidKeyboardPaddingSV.get(),
            useKeyboardAvoidingSV.get()
          );
          const fadeRange = Math.max(200, dismissY * 0.75);
          backdropOpacity.set(Math.max(0.15, 1 - nextY / fadeRange));

          if (nextY > DISMISS_DISTANCE && !hasPassedThresholdSV.get()) {
            hasPassedThresholdSV.set(true);
            scheduleOnRN(hapticSelection);
          } else if (nextY <= DISMISS_DISTANCE - 10 && hasPassedThresholdSV.get()) {
            hasPassedThresholdSV.set(false);
          }
        })
        .onEnd(event => {
          'worklet';
          if (!canSheetDragSV.get() || isClosingSV.get() || isHandleActiveSV.get()) {
            return;
          }
          const dragDistance = Math.max(0, event.translationY - sheetDragOriginYSV.get());
          const shouldDismiss =
            dragDistance > DISMISS_DISTANCE ||
            (dragDistance > BODY_MIN_VELOCITY_DRAG_DISTANCE &&
              event.velocityY > DISMISS_VELOCITY_PX_S);

          if (shouldDismiss) {
            isClosingSV.set(true);
            closePhaseSV.set(1);
            const targetY = getDismissTargetY(
              sheetHeightSV.get(),
              fallbackHiddenYSV.get(),
              androidKeyboardPaddingSV.get(),
              useKeyboardAvoidingSV.get()
            );

            if (reducedMotionSV.get()) {
              translateY.set(targetY);
              backdropOpacity.set(0);
              closePhaseSV.set(2);
              return;
            }

            backdropOpacity.set(
              withTiming(0, {
                duration: CLOSE_ANIM_DURATION_MS,
                easing: CLOSE_EASING,
              })
            );
            translateY.set(
              withTiming(
                targetY,
                {
                  duration: CLOSE_ANIM_DURATION_MS,
                  easing: CLOSE_EASING,
                },
                finished => {
                  'worklet';
                  if (finished) {
                    closePhaseSV.set(2);
                  }
                }
              )
            );
          } else {
            hasPassedThresholdSV.set(false);
            if (reducedMotionSV.get()) {
              translateY.set(0);
              backdropOpacity.set(1);
              return;
            }
            translateY.set(
              withTiming(0, {
                duration: SNAP_BACK_DURATION_MS,
                easing: OPEN_EASING,
              })
            );
            backdropOpacity.set(
              withTiming(1, {
                duration: 180,
                easing: OPEN_EASING,
              })
            );
          }
        })
        .onFinalize((_, success) => {
          'worklet';
          const wasDragging = canSheetDragSV.get();
          canSheetDragSV.set(false);
          if (!success && wasDragging && !isClosingSV.get() && translateY.get() > 0) {
            hasPassedThresholdSV.set(false);
            if (reducedMotionSV.get()) {
              translateY.set(0);
              backdropOpacity.set(1);
              return;
            }
            translateY.set(
              withTiming(0, {
                duration: SNAP_BACK_DURATION_MS,
                easing: OPEN_EASING,
              })
            );
            backdropOpacity.set(
              withTiming(1, {
                duration: 180,
                easing: OPEN_EASING,
              })
            );
          }
        }),
    [
      androidKeyboardPaddingSV,
      backdropOpacity,
      canSheetDragSV,
      closeDisabled,
      closeDisabledSV,
      closePhaseSV,
      fallbackHiddenYSV,
      hasPassedThresholdSV,
      isClosingSV,
      isHandleActiveSV,
      nativeScrollGesture,
      reducedMotionSV,
      scrollOffsetSV,
      sheetDragOriginYSV,
      sheetHeightSV,
      translateY,
      useKeyboardAvoidingSV,
    ]
  );

  const handlePanGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!closeDisabled)
        .activeOffsetY(6)
        .failOffsetX([-24, 24])
        .blocksExternalGesture(sheetPanGesture)
        .onBegin(() => {
          'worklet';
          isHandleActiveSV.set(true);
          canSheetDragSV.set(false);
        })
        .onStart(() => {
          'worklet';
          if (isClosingSV.get() || closeDisabledSV.get()) return;
          hasPassedThresholdSV.set(false);
          cancelAnimation(translateY);
          cancelAnimation(backdropOpacity);
        })
        .onUpdate(event => {
          'worklet';
          if (isClosingSV.get() || closeDisabledSV.get()) return;
          const nextY = Math.max(0, event.translationY);
          translateY.set(nextY);

          const dismissY = getDismissTargetY(
            sheetHeightSV.get(),
            fallbackHiddenYSV.get(),
            androidKeyboardPaddingSV.get(),
            useKeyboardAvoidingSV.get()
          );
          const fadeRange = Math.max(200, dismissY * 0.75);
          backdropOpacity.set(Math.max(0.15, 1 - nextY / fadeRange));

          if (nextY > DISMISS_DISTANCE && !hasPassedThresholdSV.get()) {
            hasPassedThresholdSV.set(true);
            scheduleOnRN(hapticSelection);
          } else if (nextY <= DISMISS_DISTANCE - 10 && hasPassedThresholdSV.get()) {
            hasPassedThresholdSV.set(false);
          }
        })
        .onEnd(event => {
          'worklet';
          if (isClosingSV.get() || closeDisabledSV.get()) return;
          const dragDistance = Math.max(0, event.translationY);
          const shouldDismiss =
            dragDistance > DISMISS_DISTANCE ||
            (dragDistance > HANDLE_MIN_VELOCITY_DRAG_DISTANCE &&
              event.velocityY > DISMISS_VELOCITY_PX_S);

          if (shouldDismiss) {
            isClosingSV.set(true);
            closePhaseSV.set(1);
            const targetY = getDismissTargetY(
              sheetHeightSV.get(),
              fallbackHiddenYSV.get(),
              androidKeyboardPaddingSV.get(),
              useKeyboardAvoidingSV.get()
            );

            if (reducedMotionSV.get()) {
              translateY.set(targetY);
              backdropOpacity.set(0);
              closePhaseSV.set(2);
              return;
            }

            backdropOpacity.set(
              withTiming(0, {
                duration: CLOSE_ANIM_DURATION_MS,
                easing: CLOSE_EASING,
              })
            );
            translateY.set(
              withTiming(
                targetY,
                {
                  duration: CLOSE_ANIM_DURATION_MS,
                  easing: CLOSE_EASING,
                },
                finished => {
                  'worklet';
                  if (finished) {
                    closePhaseSV.set(2);
                  }
                }
              )
            );
          } else {
            hasPassedThresholdSV.set(false);
            if (reducedMotionSV.get()) {
              translateY.set(0);
              backdropOpacity.set(1);
              return;
            }
            translateY.set(
              withTiming(0, {
                duration: SNAP_BACK_DURATION_MS,
                easing: OPEN_EASING,
              })
            );
            backdropOpacity.set(
              withTiming(1, {
                duration: 180,
                easing: OPEN_EASING,
              })
            );
          }
        })
        .onFinalize((_, success) => {
          'worklet';
          isHandleActiveSV.set(false);
          if (!success && !isClosingSV.get() && translateY.get() > 0) {
            hasPassedThresholdSV.set(false);
            if (reducedMotionSV.get()) {
              translateY.set(0);
              backdropOpacity.set(1);
              return;
            }
            translateY.set(
              withTiming(0, {
                duration: SNAP_BACK_DURATION_MS,
                easing: OPEN_EASING,
              })
            );
            backdropOpacity.set(
              withTiming(1, {
                duration: 180,
                easing: OPEN_EASING,
              })
            );
          }
        }),
    [
      androidKeyboardPaddingSV,
      backdropOpacity,
      canSheetDragSV,
      closeDisabled,
      closeDisabledSV,
      closePhaseSV,
      fallbackHiddenYSV,
      hasPassedThresholdSV,
      isClosingSV,
      isHandleActiveSV,
      reducedMotionSV,
      sheetHeightSV,
      sheetPanGesture,
      translateY,
      useKeyboardAvoidingSV,
    ]
  );

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  // On Android, apply explicit non-doubled keyboard margin (handling both edge-to-edge
  // and legacy adjustResize) and ALWAYS return an explicit numeric marginBottom (0 when
  // keyboard hides) so Android Fabric/Reanimated never retains a stale phantom gap.
  const sheetContainerAnimatedStyle = useAnimatedStyle(() => {
    if (Platform.OS === 'android' && useKeyboardAvoidingSV.get()) {
      const kbPadding = androidKeyboardPaddingSV.get();
      if (isClosingSV.get() && overlayHeightSV.get() > 0) {
        return {
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: Math.max(0, overlayHeightSV.get() - kbPadding),
          marginBottom: 0,
          overflow: 'visible',
        };
      }
      return {
        marginBottom: kbPadding,
      };
    }
    return {
      marginBottom: 0,
    };
  });

  const sheetAnimatedStyle = useAnimatedStyle(() => {
    const baseStyle =
      !hasMeasuredSV.get() && !reducedMotionSV.get()
        ? {
            opacity: 0,
            transform: [{ translateY: fallbackHiddenYSV.get() }],
          }
        : {
            opacity: 1,
            transform: [{ translateY: translateY.get() }],
          };

    // Always explicitly emit paddingBottom so Android Fabric never retains a stale
    // keyboard-open padding after the keyboard hides.
    const compactKeyboardBottom =
      useKeyboardAvoidingSV.get() && isKeyboardVisibleSV.get();

    return {
      ...baseStyle,
      paddingBottom: compactKeyboardBottom ? 16 : safeBottomPaddingSV.get(),
    };
  });

  const contextValue = useMemo<BottomSheetContextValue>(
    () => ({
      reportScrollOffset,
      requestClose: dismissWithAnimation,
      nativeScrollGesture,
    }),
    [dismissWithAnimation, nativeScrollGesture, reportScrollOffset]
  );

  const resolvedMaxHeight = useMemo<ViewStyle['maxHeight']>(() => {
    const effectiveContainer = containerHeight > 0 ? containerHeight : windowHeight;
    if (effectiveContainer <= 0) {
      return maxHeight;
    }
    const maxRatio = parseMaxHeightRatio(maxHeight, 0.88);
    const dynamicPixelCap = computeSheetMaxHeight({
      containerHeight: effectiveContainer,
      keyboardOffset: Platform.OS === 'android' && useKeyboardAvoiding ? androidKeyboardOffset : 0,
      topInset: insets.top,
      maxHeightRatio: maxRatio,
      isKeyboardVisible: useKeyboardAvoiding && isKeyboardVisible,
    });
    if (typeof maxHeight === 'number') {
      return Math.min(maxHeight, dynamicPixelCap);
    }
    return dynamicPixelCap;
  }, [
    androidKeyboardOffset,
    containerHeight,
    insets.top,
    isKeyboardVisible,
    maxHeight,
    useKeyboardAvoiding,
    windowHeight,
  ]);

  const content = (
    <View style={styles.flex} onLayout={handleContainerLayout}>
      <Animated.View
        collapsable={false}
        style={[StyleSheet.absoluteFill, styles.backdrop, backdropAnimatedStyle]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismissWithAnimation}
          accessible={false}
        />
      </Animated.View>

      <Animated.View
        pointerEvents="box-none"
        style={[styles.overlay, sheetContainerAnimatedStyle]}
      >
        <GestureDetector gesture={sheetPanGesture}>
          <Animated.View
            collapsable={false}
            onLayout={handleSheetLayout}
            onStartShouldSetResponder={() => true}
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                maxHeight: resolvedMaxHeight,
              },
              sheetMaxWidth ? { maxWidth: sheetMaxWidth, alignSelf: 'center' } : null,
              sheetStyle,
              sheetAnimatedStyle,
            ]}
          >
            <GestureDetector gesture={handlePanGesture}>
              <View style={styles.dragArea}>
                <View
                  style={[
                    styles.dragHandle,
                    {
                      backgroundColor: theme.isDark
                        ? 'rgba(255,255,255,0.24)'
                        : 'rgba(0,0,0,0.18)',
                    },
                  ]}
                />
              </View>
            </GestureDetector>

            <BottomSheetContext.Provider value={contextValue}>
              {children}
            </BottomSheetContext.Provider>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );

  return (
    <ModalPortal
      visible
      onRequestClose={handleBackPress}
      isClosingRef={isClosingJSRef}
    >
      {useKeyboardAvoiding ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </ModalPortal>
  );
}

/**
 * Reusable portal-backed bottom sheet powered by Reanimated v4 and Gesture Handler
 * for 60/120 Hz native UI-thread slide/fade transitions, >=44px drag handle gesture,
 * and top-of-scroll pull-to-dismiss without Android Modal window jank.
 */
export function SwipeableBottomSheet(props: SwipeableBottomSheetProps) {
  if (!props.visible) return null;
  return (
    <SwipeableBottomSheetContent
      onClose={props.onClose}
      theme={props.theme}
      maxHeight={props.maxHeight}
      sheetStyle={props.sheetStyle}
      useKeyboardAvoiding={props.useKeyboardAvoiding}
      closeDisabled={props.closeDisabled}
    >
      {props.children}
    </SwipeableBottomSheetContent>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollView: {
    flexShrink: 1,
    flexGrow: 0,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 0,
    borderWidth: 1,
    width: '100%',
  },
  dragArea: {
    width: '100%',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 14,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
});
