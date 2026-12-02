import { OfflineNotice } from '../../offline/presentation/OfflineNotice';
import { Link } from 'expo-router';
import { Screen } from '../../../components/Screen';
import { AsyncState } from '../../../components/AsyncState';
import { isCatalogId } from '../../../domain/catalogId';
import { useEstimates } from '../application/useScientific';
import { scientificSource } from '../application/scientificSource';
import { ScientificNotice } from './ScientificNotice';
import { canRetryScientific, scientificError } from './scientificPresentation';
import { EstimateDetail } from './EstimateDetail';

export function EstimateScreen({
  lakeId,
  estimateId,
  demo,
  includeSatellite = false,
}: {
  lakeId: string;
  estimateId: string;
  demo?: string;
  includeSatellite?: boolean;
}) {
  const source = scientificSource(demo);
  const useSatellite = source === 'live' && Boolean(includeSatellite);
  const query = useEstimates(isCatalogId(estimateId) ? lakeId : '', source, {
    includeSatellite: useSatellite,
  });
  const estimate = query.data?.items.find(
    (item) => item.id.toLowerCase() === estimateId.toLowerCase(),
  );
  return (
    <Screen title="Detalle trazable de estimación">
      <ScientificNotice source={source} />
      {query.savedAt !== undefined && !query.isError ? (
        <OfflineNotice savedAt={query.savedAt} />
      ) : null}
      {!isCatalogId(lakeId) || !isCatalogId(estimateId) ? (
        <AsyncState
          kind="error"
          message="El enlace de estimación no es válido."
        />
      ) : source === 'disabled' ? (
        <AsyncState
          kind="empty"
          message="La consulta científica remota está deshabilitada en esta configuración."
        />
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
      ) : query.isPending ? (
        <AsyncState kind="loading" message="Cargando estimación…" />
      ) : estimate ? (
        <EstimateDetail estimate={estimate} />
      ) : (
        <AsyncState
          kind="empty"
          message="La estimación no pertenece a este lago o ya no está disponible."
        />
      )}
      <Link
        href={{
          pathname: '/lakes/[id]/estimates',
          params: {
            id: lakeId,
            ...(source === 'demo' ? { demo: '1' } : {}),
            ...(useSatellite ? { include_satellite: '1' } : {}),
          },
        }}
      >
        Volver a estimaciones del lago
      </Link>
    </Screen>
  );
}
