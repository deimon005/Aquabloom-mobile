import { AppButton } from '../../../components/AppButton';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import type { EstimatePoint } from '../../scientific/domain/estimate';
import { hasEstimateCoordinates } from '../../scientific/presentation/scientificPresentation';
import { tokens } from '../../../theme/tokens';

export function EstimateInfoSheet({
  estimate,
  includeSatellite = false,
  onClose,
}: {
  estimate: EstimatePoint;
  includeSatellite?: boolean;
  onClose: () => void;
}) {
  return (
    <View style={styles.sheet}>
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        <Text accessibilityRole="header" style={styles.title}>
          Estimación {estimate.point_id}
        </Text>
        <Text>
          Resultado: {estimate.value} {estimate.unit} · {estimate.variable}
        </Text>
        {hasEstimateCoordinates(estimate) ? (
          <Text>
            Coordenadas: {estimate.latitude}, {estimate.longitude}
          </Text>
        ) : null}
        <Text>Fecha: {estimate.observed_at}</Text>
        <Text>Estado: {estimate.status}</Text>
        {estimate.source === 'satellite_acquisition' ? (
          <Text>Fuente: Adquisición satelital</Text>
        ) : null}
        {estimate.processing_version?.trim() ? (
          <Text>
            Versión de procesamiento: {estimate.processing_version.trim()}
          </Text>
        ) : null}
        <Text>Identificador: {estimate.id}</Text>
        {estimate.warnings.map((warning, index) => (
          <Text key={`${index}-${warning}`}>Advertencia: {warning}</Text>
        ))}
        <Text style={styles.note}>
          Resultado científico por punto; no representa una superficie continua.
        </Text>
        <Link
          href={{
            pathname: '/lakes/[id]/estimates/[estimateId]',
            params: {
              id: estimate.lake_id,
              estimateId: estimate.id,
              ...(includeSatellite ? { include_satellite: '1' } : {}),
            },
          }}
          accessibilityLabel={`Ver detalle de estimación ${estimate.point_id}`}
          style={styles.link}
        >
          Ver detalle de estimación
        </Link>
        <AppButton variant="secondary" onPress={onClose}>
          Cerrar estimación
        </AppButton>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    maxHeight: '35%',
    padding: 16,
    borderTopWidth: 1,
    borderTopLeftRadius: tokens.radius,
    borderTopRightRadius: tokens.radius,
    ...tokens.shadow,
    borderColor: tokens.colors.border,
    backgroundColor: tokens.colors.surface,
  },
  title: { fontSize: 20, fontWeight: '700', color: tokens.colors.heading },
  link: { color: tokens.colors.primary, paddingVertical: 12 },
  note: { color: tokens.colors.muted },
});
