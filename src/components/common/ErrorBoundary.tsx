import { Component, ErrorInfo, ReactNode } from 'react';
import { Appearance, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getActiveLanguage, translate } from '../../i18n';

const BOUNDARY_PALETTE = {
  light: {
    background: '#f2f7f3',
    iconBg: '#ebf6ee',
    primary: '#357848',
    onPrimary: '#ffffff',
    title: '#193022',
    body: '#526b5c',
  },
  dark: {
    background: '#0f1d15',
    iconBg: '#1c3226',
    primary: '#6bc484',
    onPrimary: '#0f1d15',
    title: '#eef5f0',
    body: '#a8bfb0',
  },
} as const;

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Top-level error boundary preventing unhandled JS exceptions from crashing
 * the application during normal usage or automated store pre-launch checks.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo): void {
    if (__DEV__) {
      console.error('[ErrorBoundary]:', error.message);
    }
  }

  handleRecover = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const lang = getActiveLanguage();
      const palette = Appearance.getColorScheme() === 'dark' ? BOUNDARY_PALETTE.dark : BOUNDARY_PALETTE.light;
      return (
        <View style={[styles.container, { backgroundColor: palette.background }]}>
          <View style={[styles.iconCircle, { backgroundColor: palette.iconBg }]}>
            <Ionicons name="shield-checkmark-outline" size={32} color={palette.primary} />
          </View>
          <Text style={[styles.title, { color: palette.title }]}>{translate(lang, 'errors.boundaryTitle')}</Text>
          <Text style={[styles.body, { color: palette.body }]}>
            {translate(lang, 'errors.boundaryBody')}
          </Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: palette.primary }]}
            onPress={this.handleRecover}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={[styles.buttonText, { color: palette.onPrimary }]}>
              {translate(lang, 'errors.boundaryAction')}
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  button: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
