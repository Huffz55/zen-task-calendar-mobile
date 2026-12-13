export interface ResponsiveLayoutMetrics {
  width: number;
  isTablet: boolean;
  isLargeTablet: boolean;
  contentMaxWidth: number | undefined;
  focusMaxWidth: number | undefined;
  sheetMaxWidth: number | undefined;
  toastMaxWidth: number | undefined;
  horizontalPadding: number;
  folderCardWidth: '48%' | '31.5%' | '23.5%';
  timerDialSize: number;
}

const TABLET_BREAKPOINT_DP = 600;
const LARGE_TABLET_BREAKPOINT_DP = 840;

/**
 * Pure window-size-class calculator (Material 3 Medium >= 600dp, Expanded >= 840dp).
 * Automatically handles tablets (e.g. Honor Pad X9 11.5"), foldables, and split-screen.
 */
export function computeResponsiveMetrics(width: number): ResponsiveLayoutMetrics {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 390;
  const isTablet = safeWidth >= TABLET_BREAKPOINT_DP;
  const isLargeTablet = safeWidth >= LARGE_TABLET_BREAKPOINT_DP;

  return {
    width: safeWidth,
    isTablet,
    isLargeTablet,
    contentMaxWidth: isTablet ? 720 : undefined,
    focusMaxWidth: isTablet ? 640 : undefined,
    sheetMaxWidth: isTablet ? 560 : undefined,
    toastMaxWidth: isTablet ? 520 : undefined,
    horizontalPadding: isTablet ? 28 : 20,
    folderCardWidth: isLargeTablet ? '23.5%' : isTablet ? '31.5%' : '48%',
    timerDialSize: isTablet ? 244 : 214,
  };
}
