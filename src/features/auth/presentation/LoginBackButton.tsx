import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { tokens } from '../../../theme/tokens';

export function LoginBackButton() {
  const router = useRouter();
  const [focused, setFocused] = useState(false);

  function goBack() {
    // Protected routes can replace the only screen in the stack with login.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver atrás"
      accessibilityHint="Regresa a la pantalla anterior o al inicio."
      onPress={goBack}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
    >
      <Text accessible={false} style={styles.arrow}>
        ←
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    marginRight: 8,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: { fontSize: 28, color: tokens.colors.surface },
  pressed: { backgroundColor: tokens.colors.heading },
  focused: { borderColor: tokens.colors.surface },
});
