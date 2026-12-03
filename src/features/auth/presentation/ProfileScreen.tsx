import { AppButton } from '../../../components/AppButton';
import { AppIcon } from '../../../components/AppIcon';
import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { AsyncState } from '../../../components/AsyncState';
import { Screen } from '../../../components/Screen';
import { tokens } from '../../../theme/tokens';
import { useCurrentUser } from '../application/useCurrentUser';

export function ProfileScreen() {
  const { user, status, signOut, signOutError } = useCurrentUser();
  const name = user?.user_metadata?.full_name;
  return (
    <Screen title="Perfil" subtitle="Tu espacio de colaboración con AquaBloom.">
      {status === 'unconfigured' ? (
        <AsyncState
          kind="empty"
          message="El inicio de sesión aún no está disponible. Contacta al equipo de AquaBloom."
        />
      ) : !user ? (
        <View style={styles.guestCard}>
          <View style={styles.avatar}>
            <AppIcon name="user" size={30} />
          </View>
          <Text style={styles.guestTitle}>Conecta con tus lagos</Text>
          <Text style={styles.guestDescription}>
            Inicia sesión para ver tu perfil.
          </Text>
          <Link style={styles.primaryLink} href="/login">
            Iniciar sesión
          </Link>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <View style={styles.avatar}>
              <AppIcon name="user" size={30} />
            </View>
            <Text accessibilityRole="header" style={styles.name}>
              {typeof name === 'string' && name.trim()
                ? name.trim()
                : 'Tu cuenta'}
            </Text>
            <Text style={styles.label}>Correo electrónico</Text>
            <Text selectable style={styles.value}>
              {user.email || 'No disponible'}
            </Text>
            {user.phone ? (
              <>
                <Text style={styles.label}>Teléfono</Text>
                <Text selectable style={styles.value}>
                  {user.phone}
                </Text>
              </>
            ) : null}
          </View>
          {signOutError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {signOutError}
            </Text>
          ) : null}
          <AppButton variant="secondary" onPress={() => void signOut()}>
            Cerrar sesión
          </AppButton>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: tokens.spacing.lg,
    gap: tokens.spacing.sm,
    borderRadius: tokens.radius,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    ...tokens.shadow,
  },
  name: { fontSize: 24, fontWeight: '700', color: tokens.colors.heading },
  label: {
    color: tokens.colors.muted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: tokens.spacing.sm,
  },
  value: { color: tokens.colors.text, fontSize: 16 },
  error: { color: tokens.colors.error },
  avatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: tokens.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  guestCard: {
    borderRadius: tokens.radius,
    padding: 24,
    backgroundColor: tokens.colors.surface,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    gap: 14,
    ...tokens.shadow,
  },
  guestTitle: {
    color: tokens.colors.heading,
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  guestDescription: {
    color: tokens.colors.muted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 6,
  },
  primaryLink: {
    backgroundColor: tokens.colors.primary,
    color: '#FFFFFF',
    borderRadius: tokens.radiusSmall,
    paddingVertical: 16,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
  },
});
