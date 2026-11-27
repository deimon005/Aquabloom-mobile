import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useAppServices } from '../shared/services/AppServicesProvider';
import { Screen } from '../shared/components/Screen';
import { AppButton } from '../shared/components/AppButton';
import { tokens } from '../shared/theme/tokens';
import { useCurrentUser } from './useCurrentUser';
import { loginDestination } from './loginDestination';

export function MfaScreen() {
  usePreventScreenCapture('aquabloom-mfa');
  const {
    auth: { mfa },
  } = useAppServices();
  const { user, mfaRequired, signOut } = useCurrentUser();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string | string[] }>();
  const [enrollment, setEnrollment] = useState<{
    secret: string;
    account: string;
  } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(
        'No se pudo completar el paso. Revisa el código y tu conexión. Si la sesión venció, vuelve a iniciar sesión.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (user) return <Redirect href={loginDestination(returnTo ?? '/profile')} />;
  if (!mfaRequired || !mfa) return <Redirect href="/login" />;
  return (
    <Screen
      title="Protege tu cuenta"
      subtitle="Vincula tu propio autenticador para acceder con segundo factor."
    >
      <View style={styles.card}>
        {codes.length ? (
          <>
            <Text>
              Guarda estos códigos en tu gestor de contraseñas. Cada código
              permite un único acceso si pierdes tu autenticador. No volverán a
              mostrarse.
            </Text>
            {codes.map((value) => (
              <Text key={value} selectable style={styles.secret}>
                {value}
              </Text>
            ))}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: saved }}
              onPress={() => setSaved(!saved)}
              style={styles.checkbox}
            >
              <Text>
                {saved ? '☑' : '☐'} Guardé mis códigos en un lugar privado
              </Text>
            </Pressable>
            <AppButton
              disabled={!saved || busy}
              onPress={() =>
                void perform(async () => {
                  await mfa.finishEnrollment();
                  setCodes([]);
                })
              }
            >
              Continuar
            </AppButton>
          </>
        ) : enrollment ? (
          <>
            <Text>
              En tu autenticador, agrega una cuenta con clave manual: AquaBloom,{' '}
              {enrollment.account}, basada en tiempo (TOTP), 6 dígitos y 30
              segundos.
            </Text>
            <Text selectable style={styles.secret}>
              {enrollment.secret}
            </Text>
            <TextInput
              accessibilityLabel="Código de seis dígitos"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChangeText={setCode}
              style={styles.input}
              editable={!busy}
            />
            <AppButton
              disabled={busy || !/^\d{6}$/.test(code)}
              onPress={() =>
                void perform(async () => {
                  const result = await mfa.confirmEnrollment(code);
                  setCode('');
                  setEnrollment(null);
                  setCodes(result.recoveryCodes);
                })
              }
            >
              Confirmar autenticador
            </AppButton>
          </>
        ) : (
          <>
            <Text>
              Necesitas una aplicación autenticadora y un lugar privado para
              guardar los códigos de recuperación. La vinculación comienza
              cuando pulses el botón.
            </Text>
            <AppButton
              disabled={busy}
              onPress={() =>
                void perform(async () =>
                  setEnrollment(await mfa.startEnrollment()),
                )
              }
            >
              Vincular mi autenticador
            </AppButton>
          </>
        )}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <AppButton
          variant="secondary"
          disabled={busy}
          onPress={() => void signOut()}
        >
          Cerrar sesión
        </AppButton>
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 18,
    backgroundColor: tokens.colors.surface,
    borderRadius: tokens.radius,
  },
  secret: {
    fontFamily: 'monospace',
    fontSize: 15,
    color: tokens.colors.heading,
  },
  checkbox: { paddingVertical: 14 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: tokens.colors.borderStrong,
    padding: 12,
    borderRadius: tokens.radiusSmall,
    color: tokens.colors.text,
  },
  error: { color: tokens.colors.error },
});
