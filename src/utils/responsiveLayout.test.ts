import { describe, it, expect } from 'vitest';
import { computeResponsiveMetrics } from './responsiveLayout';

describe('computeResponsiveMetrics', () => {
  it('returns phone metrics for standard phones and narrow split-screen windows', () => {
    const phone = computeResponsiveMetrics(390);
    expect(phone.isTablet).toBe(false);
    expect(phone.isLargeTablet).toBe(false);
    expect(phone.contentMaxWidth).toBeUndefined();
    expect(phone.sheetMaxWidth).toBeUndefined();
    expect(phone.folderCardWidth).toBe('48%');
    expect(phone.timerDialSize).toBe(214);
  });

  it('returns medium tablet metrics for portrait tablets (>=600dp)', () => {
    const tabletPortrait = computeResponsiveMetrics(768);
    expect(tabletPortrait.isTablet).toBe(true);
    expect(tabletPortrait.isLargeTablet).toBe(false);
    expect(tabletPortrait.contentMaxWidth).toBe(720);
    expect(tabletPortrait.sheetMaxWidth).toBe(560);
    expect(tabletPortrait.folderCardWidth).toBe('31.5%');
    expect(tabletPortrait.timerDialSize).toBe(244);
  });

  it('returns expanded tablet metrics for landscape 11.5" tablets (>=840dp)', () => {
    const honorPadLandscape = computeResponsiveMetrics(1200);
    expect(honorPadLandscape.isTablet).toBe(true);
    expect(honorPadLandscape.isLargeTablet).toBe(true);
    expect(honorPadLandscape.contentMaxWidth).toBe(720);
    expect(honorPadLandscape.focusMaxWidth).toBe(640);
    expect(honorPadLandscape.sheetMaxWidth).toBe(560);
    expect(honorPadLandscape.folderCardWidth).toBe('23.5%');
  });
});
