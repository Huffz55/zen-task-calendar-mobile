import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  computeResponsiveMetrics,
  type ResponsiveLayoutMetrics,
} from '../utils/responsiveLayout';

export { computeResponsiveMetrics, type ResponsiveLayoutMetrics };

export function useResponsiveLayout(): ResponsiveLayoutMetrics {
  const { width } = useWindowDimensions();
  return useMemo(() => computeResponsiveMetrics(width), [width]);
}
