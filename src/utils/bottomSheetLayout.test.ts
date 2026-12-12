import { describe, expect, it } from 'vitest';
import {
  computeAndroidKeyboardOffset,
  computeListBottomPadding,
  computeSheetMaxHeight,
  parseMaxHeightRatio,
  shouldDismissSheetOnDrag,
} from './bottomSheetLayout';

describe('bottomSheetLayout', () => {
  describe('computeAndroidKeyboardOffset', () => {
    it('always returns 0 when keyboard is hidden so no phantom gap remains', () => {
      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: 0,
          currentContainerHeight: 860,
          unshrunkContainerHeight: 860,
          screenHeight: 860,
        })
      ).toBe(0);

      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: -10,
          currentContainerHeight: 540,
          unshrunkContainerHeight: 860,
          screenHeight: 860,
        })
      ).toBe(0);
    });

    it('applies full keyboard height on Android edge-to-edge when window does not shrink', () => {
      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: 312,
          currentContainerHeight: 860,
          unshrunkContainerHeight: 860,
          screenHeight: 860,
        })
      ).toBe(312);
    });

    it('returns 0 on Android adjustResize when container already shrank by full keyboard height', () => {
      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: 312,
          currentContainerHeight: 548,
          unshrunkContainerHeight: 860,
          screenHeight: 860,
        })
      ).toBe(0);
    });

    it('applies only residual offset when container partially shrank', () => {
      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: 312,
          currentContainerHeight: 600,
          unshrunkContainerHeight: 860,
          screenHeight: 860,
        })
      ).toBe(52);
    });

    it('falls back safely when mounted while keyboard is already open', () => {
      // Legacy adjustResize already shrank container relative to screen height
      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: 300,
          currentContainerHeight: 540,
          unshrunkContainerHeight: 0,
          screenHeight: 860,
        })
      ).toBe(0);

      // Edge-to-edge did not shrink container
      expect(
        computeAndroidKeyboardOffset({
          rawKeyboardHeight: 300,
          currentContainerHeight: 860,
          unshrunkContainerHeight: 0,
          screenHeight: 860,
        })
      ).toBe(300);
    });
  });

  describe('computeSheetMaxHeight & parseMaxHeightRatio', () => {
    it('parses percentage strings and clamps ratio safely', () => {
      expect(parseMaxHeightRatio('88%')).toBeCloseTo(0.88);
      expect(parseMaxHeightRatio('120%')).toBeCloseTo(0.96);
      expect(parseMaxHeightRatio('10%')).toBeCloseTo(0.25);
      expect(parseMaxHeightRatio(undefined, 0.8)).toBe(0.8);
    });

    it('caps sheet maxHeight to visible space above keyboard and below status bar', () => {
      const closedMax = computeSheetMaxHeight({
        containerHeight: 860,
        keyboardOffset: 0,
        topInset: 36,
        maxHeightRatio: 0.88,
        isKeyboardVisible: false,
      });
      const openMax = computeSheetMaxHeight({
        containerHeight: 860,
        keyboardOffset: 310,
        topInset: 36,
        maxHeightRatio: 0.88,
        isKeyboardVisible: true,
      });

      expect(closedMax).toBe(Math.round(860 * 0.88));
      expect(openMax).toBe(860 - 310 - (36 + 12));
      expect(openMax).toBeLessThan(closedMax);
    });

    it('enforces a safe minimum height on cramped viewports', () => {
      expect(
        computeSheetMaxHeight({
          containerHeight: 420,
          keyboardOffset: 300,
          topInset: 36,
          maxHeightRatio: 0.88,
          isKeyboardVisible: true,
        })
      ).toBe(200);
    });
  });

  describe('shouldDismissSheetOnDrag', () => {
    it('does not dismiss on sloppy short taps even with high lift velocity', () => {
      expect(
        shouldDismissSheetOnDrag({
          dragDistance: 12,
          velocityY: 1200,
        })
      ).toBe(false);

      expect(
        shouldDismissSheetOnDrag({
          dragDistance: 40,
          velocityY: 900,
        })
      ).toBe(false);
    });

    it('dismisses on deliberate downward drag past distance threshold', () => {
      expect(
        shouldDismissSheetOnDrag({
          dragDistance: 95,
          velocityY: 100,
        })
      ).toBe(true);
    });

    it('dismisses on deliberate fast flick once past minimum drag distance', () => {
      expect(
        shouldDismissSheetOnDrag({
          dragDistance: 48,
          velocityY: 700,
        })
      ).toBe(true);
    });
  });

  describe('computeListBottomPadding', () => {
    it('reserves enough bottom clearance above FAB plus safe area so last row never overlaps FAB', () => {
      const noInset = computeListBottomPadding({ bottomInset: 0, hasFab: true });
      const gestureNav = computeListBottomPadding({ bottomInset: 34, hasFab: true });

      // Default FAB height (56) + bottom offset (20) = 76; last item must sit clearly above 76
      expect(noInset).toBeGreaterThanOrEqual(148);
      expect(gestureNav).toBe(34 + 56 + 20 + 56);
    });

    it('provides comfortable safe-area breathing room for non-FAB scrollable screens', () => {
      expect(computeListBottomPadding({ bottomInset: 0, hasFab: false })).toBe(88);
      expect(computeListBottomPadding({ bottomInset: 28, hasFab: false })).toBe(100);
    });
  });
});
