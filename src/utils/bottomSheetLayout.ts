export interface AndroidKeyboardOffsetInput {
  rawKeyboardHeight: number;
  currentContainerHeight: number;
  unshrunkContainerHeight: number;
  screenHeight: number;
}

/**
 * Computes the non-doubled bottom offset required on Android when a bottom sheet
 * sits above the software keyboard.
 *
 * - Always returns 0 when the keyboard is hidden (`rawKeyboardHeight <= 0`).
 * - Subtracts any native `adjustResize` container shrink so the offset is never doubled.
 * - Falls back to comparing container vs screen height if the sheet mounted while
 *   the keyboard was already open.
 */
export function computeAndroidKeyboardOffset({
  rawKeyboardHeight,
  currentContainerHeight,
  unshrunkContainerHeight,
  screenHeight,
}: AndroidKeyboardOffsetInput): number {
  if (rawKeyboardHeight <= 0) {
    return 0;
  }

  let shrinkAmount = 0;
  if (unshrunkContainerHeight > 0 && currentContainerHeight > 0) {
    shrinkAmount = Math.max(0, unshrunkContainerHeight - currentContainerHeight);
  } else if (currentContainerHeight > 0 && screenHeight > 0) {
    if (screenHeight - currentContainerHeight >= rawKeyboardHeight * 0.85) {
      shrinkAmount = rawKeyboardHeight;
    }
  }

  return Math.max(0, Math.round(rawKeyboardHeight - shrinkAmount));
}

export interface SheetMaxHeightInput {
  containerHeight: number;
  keyboardOffset: number;
  topInset: number;
  maxHeightRatio: number;
  isKeyboardVisible: boolean;
}

const MIN_SHEET_MAX_HEIGHT = 200;

/**
 * Parses a percentage string like "88%" or a numeric ratio into a bounded [0.25, 0.96] ratio.
 */
export function parseMaxHeightRatio(maxHeight: unknown, fallback = 0.88): number {
  if (typeof maxHeight === 'string' && maxHeight.trim().endsWith('%')) {
    const parsed = parseFloat(maxHeight);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.max(0.25, Math.min(0.96, parsed / 100));
    }
  }
  return fallback;
}

/**
 * Computes the concrete pixel maxHeight for a bottom sheet so that its scrollable
 * middle region shrinks cleanly above the software keyboard and never collides
 * with the status bar.
 */
export function computeSheetMaxHeight({
  containerHeight,
  keyboardOffset,
  topInset,
  maxHeightRatio,
  isKeyboardVisible,
}: SheetMaxHeightInput): number {
  const safeContainer = Math.max(0, containerHeight);
  const effectiveVisibleHeight = Math.max(0, safeContainer - Math.max(0, keyboardOffset));
  const topClearance = Math.max(topInset, 20) + 12;
  const maxSafeHeight = Math.max(MIN_SHEET_MAX_HEIGHT, effectiveVisibleHeight - topClearance);

  if (isKeyboardVisible) {
    return Math.round(maxSafeHeight);
  }

  const ratioHeight = effectiveVisibleHeight * Math.max(0.25, Math.min(0.96, maxHeightRatio));
  return Math.round(Math.max(MIN_SHEET_MAX_HEIGHT, Math.min(maxSafeHeight, ratioHeight)));
}

export interface DragDismissInput {
  dragDistance: number;
  velocityY: number;
  distanceThreshold?: number;
  velocityThreshold?: number;
  minVelocityDragDistance?: number;
}

/**
 * Determines whether a downward drag gesture should dismiss the bottom sheet.
 * Requiring a minimum drag distance alongside velocity prevents sloppy thumb taps
 * on buttons/inputs from accidentally closing the modal.
 */
export function shouldDismissSheetOnDrag({
  dragDistance,
  velocityY,
  distanceThreshold = 90,
  velocityThreshold = 650,
  minVelocityDragDistance = 40,
}: DragDismissInput): boolean {
  if (dragDistance > distanceThreshold) {
    return true;
  }
  return dragDistance > minVelocityDragDistance && velocityY > velocityThreshold;
}

export interface ListBottomPaddingInput {
  bottomInset: number;
  hasFab?: boolean;
  fabHeight?: number;
  fabBottomOffset?: number;
  extraBreathingRoom?: number;
}

/**
 * Computes scroll-container bottom padding so the last item in long lists (20-30+ rows)
 * scrolls completely above any Floating Action Button, bottom tab bar, and safe-area inset
 * without overlapping delete/edit buttons.
 */
export function computeListBottomPadding({
  bottomInset,
  hasFab = false,
  fabHeight = 56,
  fabBottomOffset = 20,
  extraBreathingRoom = 56,
}: ListBottomPaddingInput): number {
  const safeBottom = Math.max(Math.max(0, bottomInset), 16);
  if (hasFab) {
    return Math.round(safeBottom + fabHeight + fabBottomOffset + extraBreathingRoom);
  }
  return Math.round(safeBottom + 72);
}

