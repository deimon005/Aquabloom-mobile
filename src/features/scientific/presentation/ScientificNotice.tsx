import { StyleSheet, Text, View } from 'react-native';
import type { ScientificSource } from '../application/scientificSource';
import { tokens } from '../../../theme/tokens';

export function ScientificNotice({
  source,
  disabledReason = 'config',
}: {
  source: ScientificSource;
  disabledReason?: 'config' | 'organization';
}) {
  return (
    <View style={styles.notice}>
      <Text accessibilityRole="header" style={styles.heading}>
        {source === 'demo'
          ? 'DEMOSTRACIÓN LOCAL · Datos sintéticos. Sin consulta al servidor; no son resultados ambientales reales.'
          : source === 'disabled'
            ? disabledReason === 'organization'
              ? 'Consulta remota de trabajos científicos sin organización configurada · No se realizan solicitudes al servidor.'
              : 'Consulta científica remota deshabilitada en esta configuración.'
            : 'Estimaciones experimentales de la API · No constituyen mediciones validadas ni acreditan agua segura.'}
      </Text>
      <Text style={styles.body}>
        Las estimaciones son experimentales. Clorofila-a no equivale a toxicidad
        ni acredita agua segura. Una fotografía u observación de terreno no
        constituye una medición validada.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    gap: tokens.spacing.sm,
    padding: tokens.spacing.md,
    borderWidth: 1,
    borderColor: tokens.colors.blue,
    borderRadius: tokens.radius,
    backgroundColor: tokens.colors.blueSoft,
  },
  heading: { color: tokens.colors.heading, fontWeight: '700', fontSize: 16 },
  body: { color: tokens.colors.text, fontSize: 14, lineHeight: 22 },
});
