import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { tokens } from '../theme/tokens';

export function ScreenSection({ children }: PropsWithChildren) {
  return <View style={styles.section}>{children}</View>;
}

const styles = StyleSheet.create({
  section: {
    gap: tokens.spacing.md,
    padding: tokens.spacing.md,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius,
    ...tokens.shadow,
  },
});
