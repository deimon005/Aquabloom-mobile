import { tokens } from '../../../theme/tokens';
import { AppButton } from '../../../components/AppButton';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AsyncState } from '../../../components/AsyncState';
import { useLakes } from '../../lakes/application/useLakes';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { useStations } from '../../lakes/application/useStations';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useEstimates } from '../../scientific/application/useScientific';
import { scientificSource } from '../../scientific/application/scientificSource';
import { OfflineNotice } from '../../offline/presentation/OfflineNotice';
import { OfflineCacheMissError } from '../../offline/data/cache';
import { ApiError } from '../../../infrastructure/http/http';
import {
  canRetryScientific,
  scientificError,
} from '../../scientific/presentation/scientificPresentation';
import { catalogError } from '../../lakes/presentation/catalogError';
import { LakeMap } from './LakeMap';
import {
  estimateFeatures,
  lakeFeature,
  stationFeatures,
} from '../domain/geometry';
import type { MapSelection } from '../domain/mapTypes';
import { MapInfoSheet } from './MapInfoSheet';
import { EstimateInfoSheet } from './EstimateInfoSheet';

export function MapScreen() {
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState('');
  const [selection, setSelection] = useState<MapSelection | null>(null);
  const [includeSatellite, setIncludeSatellite] = useState(false);
  const { user } = useCurrentUser();
  const lakes = useLakes({ page, page_size: 20 });
  const detail = useLakeDetail(selectedId);
  const stations = useStations(selectedId);
  const source = scientificSource(undefined);
  const estimates = useEstimates(selectedId, source, {
    includeSatellite: source === 'live' && includeSatellite,
  });
  const markers = useMemo(
    () =>
      stationFeatures(
        stations.isError ? [] : (stations.data ?? []),
        selectedId,
      ),
    [stations.data, stations.isError, selectedId],
  );
  const feature = useMemo(
    () => (detail.data && !detail.isError ? lakeFeature(detail.data) : null),
    [detail.data, detail.isError],
  );
  const estimateMarkers = useMemo(
    () =>
      estimateFeatures(
        source !== 'disabled' &&
          user &&
          !estimates.isError &&
          !estimates.isPending
          ? (estimates.data?.items ?? [])
          : [],
        selectedId,
      ),
    [
      estimates.data,
      estimates.isError,
      estimates.isPending,
      selectedId,
      source,
      user,
    ],
  );
  const normalizedSelectedId = selectedId.toLowerCase();
  const normalizedSelectionId = selection?.id.toLowerCase();
  const selectedStation =
    selection?.kind === 'station' && !stations.isError
      ? stations.data?.find(
          (station) =>
            station.id.toLowerCase() === normalizedSelectionId &&
            station.lake_id.toLowerCase() === normalizedSelectedId,
        )
      : undefined;
  const selectedEstimate =
    selection?.kind === 'estimate' &&
    source !== 'disabled' &&
    Boolean(user) &&
    !estimates.isError &&
    !estimates.isPending &&
    estimateMarkers.features.some(
      (item) => item.properties.id.toLowerCase() === normalizedSelectionId,
    )
      ? estimates.data?.items.find(
          (estimate) =>
            estimate.id.toLowerCase() === normalizedSelectionId &&
            estimate.lake_id.toLowerCase() === normalizedSelectedId,
        )
      : undefined;
  const showSheet =
    detail.data &&
    !detail.isError &&
    selection &&
    (selectedStation ||
      (selection.kind === 'lake' &&
        normalizedSelectionId === normalizedSelectedId));
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.colors.background }}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView
        style={{ maxHeight: '40%', flexGrow: 0 }}
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        {lakes.isPending ? (
          <AsyncState kind="loading" message="Cargando lagos…" />
        ) : lakes.isError ? (
          <AsyncState
            kind="error"
            message={catalogError(lakes.error, 'los lagos del mapa')}
            retrying={lakes.isFetching}
            onRetry={() => lakes.refetch()}
          />
        ) : (
          <>
            <Text
              style={{
                color: tokens.colors.heading,
                fontSize: 18,
                fontWeight: '700',
              }}
            >
              Selecciona un lago para ver su polígono
            </Text>
            <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {lakes.data?.items.map((lake) => (
                <AppButton
                  variant="secondary"
                  key={lake.id}
                  accessibilityLabel={`Mostrar ${lake.name} en el mapa`}
                  onPress={() => {
                    setSelectedId(lake.id);
                    setSelection({ kind: 'lake', id: lake.id });
                  }}
                >
                  {lake.name}
                </AppButton>
              ))}
            </ScrollView>
            {lakes.data?.total === 0 && <Text>No hay lagos disponibles.</Text>}
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <AppButton
                variant="secondary"
                disabled={page === 1 || lakes.isFetching}
                onPress={() => setPage(page - 1)}
              >
                Anterior
              </AppButton>
              <Text>Página {page}</Text>
              <AppButton
                variant="secondary"
                disabled={
                  lakes.isFetching || page * 20 >= (lakes.data?.total ?? 0)
                }
                onPress={() => setPage(page + 1)}
              >
                Siguiente
              </AppButton>
            </View>
          </>
        )}
        {lakes.isOffline && !lakes.isError && (
          <OfflineNotice savedAt={lakes.savedAt} />
        )}
        {!!selectedId &&
          (detail.isPending ? (
            <AsyncState kind="loading" message="Cargando polígono…" />
          ) : detail.isError ? (
            <AsyncState
              kind="error"
              message={catalogError(detail.error, 'el polígono')}
              retrying={detail.isFetching}
              onRetry={() => detail.refetch()}
            />
          ) : !feature ? (
            <Text>Este lago no tiene un polígono válido disponible.</Text>
          ) : (
            <Text>{feature.properties.name}</Text>
          ))}
        {detail.isOffline && !detail.isError && (
          <OfflineNotice savedAt={detail.savedAt} />
        )}
        {!!selectedId &&
          (stations.isPending ? (
            <AsyncState kind="loading" message="Cargando estaciones…" />
          ) : stations.isError ? (
            <AsyncState
              kind="error"
              message={catalogError(stations.error, 'las estaciones')}
              retrying={stations.isFetching}
              onRetry={() => stations.refetch()}
            />
          ) : (
            <>
              <Text>
                {markers.features.length} estaciones con ubicación disponible
              </Text>
              {(stations.data?.length ?? 0) > markers.features.length && (
                <Text>
                  Hay estaciones sin coordenadas válidas que no se muestran en
                  el mapa.
                </Text>
              )}
              {stations.isOffline && (
                <OfflineNotice savedAt={stations.savedAt} />
              )}
            </>
          ))}
        {!!selectedId && source === 'live' && user && (
          <AppButton
            variant="secondary"
            onPress={() => setIncludeSatellite((current) => !current)}
          >
            {includeSatellite
              ? 'Ocultar estimaciones satelitales'
              : 'Incluir estimaciones satelitales'}
          </AppButton>
        )}
        {!!selectedId &&
          (source === 'disabled' ? (
            <Text>Consulta científica remota deshabilitada.</Text>
          ) : !user ? (
            <AsyncState
              kind="empty"
              message="Inicia sesión para consultar las estimaciones de este lago."
            />
          ) : estimates.isPending ? (
            <AsyncState kind="loading" message="Cargando estimaciones…" />
          ) : estimates.isError ? (
            <AsyncState
              kind="error"
              message={
                estimates.error instanceof ApiError ||
                estimates.error instanceof OfflineCacheMissError
                  ? scientificError(estimates.error)
                  : 'No pudimos consultar las estimaciones de este lago.'
              }
              retrying={estimates.isFetching}
              onRetry={
                canRetryScientific(estimates.error)
                  ? () => estimates.refetch()
                  : undefined
              }
            />
          ) : !estimates.data?.items.length ? (
            <AsyncState
              kind="empty"
              message="No hay estimaciones para este lago."
            />
          ) : !estimateMarkers.features.length ? (
            <AsyncState
              kind="empty"
              message="Las estimaciones no tienen coordenadas para mostrar en el mapa."
            />
          ) : (
            <Text>
              {estimateMarkers.features.length} estimaciones con coordenadas
              válidas
            </Text>
          ))}
        {source === 'live' &&
          user &&
          !estimates.isError &&
          estimates.savedAt !== undefined && (
            <OfflineNotice savedAt={estimates.savedAt} />
          )}
      </ScrollView>
      {!!selectedId &&
        (markers.features.length > 0 ||
          estimateMarkers.features.length > 0) && (
          <ScrollView
            horizontal
            style={{ flexGrow: 0, maxHeight: 52 }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}
          >
            {markers.features.map((marker) => (
              <AppButton
                variant="secondary"
                key={`station-${marker.properties.id}`}
                accessibilityLabel={`Seleccionar estación ${marker.properties.name}`}
                onPress={() =>
                  setSelection({ kind: 'station', id: marker.properties.id })
                }
              >
                {marker.properties.name}
              </AppButton>
            ))}
            {estimateMarkers.features.map((marker) => (
              <AppButton
                variant="secondary"
                key={`estimate-${marker.properties.id}`}
                accessibilityLabel={`Seleccionar estimación ${marker.properties.pointId}`}
                onPress={() =>
                  setSelection({ kind: 'estimate', id: marker.properties.id })
                }
              >
                {`Estimación: ${marker.properties.pointId}`}
              </AppButton>
            ))}
          </ScrollView>
        )}
      <LakeMap
        feature={feature}
        stations={markers}
        estimates={estimateMarkers}
        onSelect={setSelection}
      />
      {showSheet && detail.data && (
        <MapInfoSheet
          lake={detail.data}
          station={selectedStation}
          onClose={() => setSelection(null)}
        />
      )}
      {selectedEstimate && (
        <EstimateInfoSheet
          estimate={selectedEstimate}
          includeSatellite={source === 'live' && includeSatellite}
          onClose={() => setSelection(null)}
        />
      )}
    </SafeAreaView>
  );
}
