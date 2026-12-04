import { OfflineNotice } from '../../offline/presentation/OfflineNotice';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { Screen } from '../../../components/Screen';
import { AppButton } from '../../../components/AppButton';
import { AsyncState } from '../../../components/AsyncState';
import { isCatalogId } from '../../../domain/catalogId';
import { useEstimates } from '../application/useScientific';
import {
  demoJobIds,
  scientificJobOrganizationId,
  scientificSource,
} from '../application/scientificSource';
import { ScientificNotice } from './ScientificNotice';
import {
  canRetryScientific,
  estimateSourceLabel,
  formatEstimateCoordinates,
  hasEstimateCoordinates,
  scopeLabel,
  scientificDate,
  scientificError,
} from './scientificPresentation';
import { tokens } from '../../../theme/tokens';

export function EstimatesScreen({
  lakeId,
  demo,
  includeSatellite: initialIncludeSatellite = false,
}: {
  lakeId: string;
  demo?: string;
  includeSatellite?: boolean;
}) {
  const source = scientificSource(demo);
  const [includeSatellite, setIncludeSatellite] = useState(
    Boolean(initialIncludeSatellite),
  );
  const query = useEstimates(lakeId, source, {
    includeSatellite: source === 'live' && includeSatellite,
  });
  return (
    <Screen title="Estimaciones del lago">
      <ScientificNotice source={source} />
      {query.savedAt !== undefined && !query.isError ? (
        <OfflineNotice savedAt={query.savedAt} />
      ) : null}
      <Text>Lago: {lakeId}</Text>
      {source === 'live' && isCatalogId(lakeId) ? (
        <AppButton
          variant={includeSatellite ? 'primary' : 'secondary'}
          accessibilityHint="Activa o desactiva la inclusión optativa de estimaciones de adquisición satelital"
          onPress={() => setIncludeSatellite((current) => !current)}
        >
          {includeSatellite
            ? 'Excluir estimaciones satelitales'
            : 'Incluir estimaciones satelitales'}
        </AppButton>
      ) : null}
      {!isCatalogId(lakeId) ? (
        <AsyncState kind="error" message="El enlace del lago no es válido." />
      ) : source === 'disabled' ? (
        <>
          <Text>
            Consulta remota deshabilitada en esta configuración. Puedes explorar
            un ejemplo claramente identificado.
          </Text>
          <AppButton
            onPress={() =>
              router.push({
                pathname: '/lakes/[id]/estimates',
                params: { id: lakeId, demo: '1' },
              })
            }
          >
            Abrir demostración local
          </AppButton>
        </>
      ) : query.isError ? (
        <AsyncState
          kind="error"
          message={scientificError(query.error)}
          onRetry={
            canRetryScientific(query.error)
              ? () => void query.refetch()
              : undefined
          }
          retrying={query.isFetching}
        />
      ) : query.isPending || !query.data ? (
        <AsyncState kind="loading" message="Cargando estimaciones…" />
      ) : (
        <>
          <Text>Estado del modelo: {query.data.model_status}</Text>
          <Text>Alcance informado: {scopeLabel(query.data.scope)}</Text>
          {!query.data.items.length ? (
            <AsyncState
              kind="empty"
              message="No hay estimaciones disponibles para este lago."
            />
          ) : (
            query.data.items.map((estimate) => (
              <View key={estimate.id} style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>
                  Punto o estación: {estimate.point_id}
                </Text>
                <Text>Identificador: {estimate.id}</Text>
                <Text>Fecha: {scientificDate(estimate.observed_at)}</Text>
                <Text>
                  Valor: {estimate.value} {estimate.unit}
                </Text>
                <Text>Estado informado: {estimate.status}</Text>
                {estimate.source ? (
                  <Text>Fuente: {estimateSourceLabel(estimate.source)}</Text>
                ) : null}
                {hasEstimateCoordinates(estimate) ? (
                  <Text>
                    Coordenadas: {formatEstimateCoordinates(estimate)}
                  </Text>
                ) : (
                  <Text>Sin coordenadas para mostrar en el mapa.</Text>
                )}
                <AppButton
                  accessibilityHint="Abre escena, modelo, dataset y advertencias de esta estimación"
                  onPress={() =>
                    router.push({
                      pathname: '/lakes/[id]/estimates/[estimateId]',
                      params: {
                        id: lakeId,
                        estimateId: estimate.id,
                        ...(source === 'demo' ? { demo: '1' } : {}),
                        ...(source === 'live' && includeSatellite
                          ? { include_satellite: '1' }
                          : {}),
                      },
                    })
                  }
                >
                  Ver estimación {estimate.point_id}
                </AppButton>
              </View>
            ))
          )}
        </>
      )}
      {source !== 'disabled' && isCatalogId(lakeId) ? (
        <>
          <Text accessibilityRole="header">
            {source === 'demo'
              ? 'Consultar trabajo existente'
              : 'Trabajos científicos'}
          </Text>
          {source === 'demo' ? (
            <AppButton
              onPress={() =>
                router.push({
                  pathname: '/scientific/jobs/[jobId]',
                  params: { jobId: demoJobIds[1], demo: '1' },
                })
              }
            >
              Ver trabajo de demostración
            </AppButton>
          ) : (
            <>
              <Text>
                {scientificJobOrganizationId
                  ? 'La consulta de trabajos en el servicio científico está habilitada para la organización configurada.'
                  : 'La consulta remota de trabajos científicos requiere un contexto de organización autorizado. No se realizan solicitudes remotas sin organización.'}
              </Text>
              <AppButton
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/lakes/[id]/estimates',
                    params: { id: lakeId, demo: '1' },
                  })
                }
              >
                Abrir demostración local
              </AppButton>
            </>
          )}
        </>
      ) : null}
      <Link href={{ pathname: '/lakes/[id]', params: { id: lakeId } }}>
        Volver al lago
      </Link>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: tokens.spacing.sm,
    padding: tokens.spacing.md,
    borderRadius: tokens.radius,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    backgroundColor: tokens.colors.surface,
    ...tokens.shadow,
  },
  heading: { color: tokens.colors.heading, fontSize: 18, fontWeight: '700' },
});
