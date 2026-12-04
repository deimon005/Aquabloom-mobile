import { useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import {
  Map,
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
} from '@maplibre/maplibre-react-native';
import {
  capturedLocationFeature,
  lakeWithCaptureBounds,
  mapBoundsPadding,
} from '../domain/geometry';
import type { LakeMapProps } from '../domain/mapTypes';
import { AsyncState } from '../../../components/AsyncState';
import { tokens } from '../../../theme/tokens';

type PressedFeature = {
  id?: unknown;
  properties?: { id?: unknown } | null;
};

type PressableSourceEvent = {
  stopPropagation?: () => void;
  nativeEvent?: {
    features?: PressedFeature[] | null;
  } | null;
};

/** Resolves the canonical feature ID from a MapLibre GeoJSONSource press event. */
function matchPressedFeatureId<T extends { id: string }>(
  collection: { features: { properties: T }[] },
  event: PressableSourceEvent | undefined | null,
): string | undefined {
  event?.stopPropagation?.();
  const pressedFeatures = event?.nativeEvent?.features;
  if (!Array.isArray(pressedFeatures)) return undefined;
  for (const pressed of pressedFeatures) {
    const rawId = pressed?.properties?.id ?? pressed?.id;
    if (typeof rawId !== 'string') continue;
    const normalizedId = rawId.trim().toLowerCase();
    if (!normalizedId) continue;
    const matched = collection.features.find(
      (item) => item.properties.id.toLowerCase() === normalizedId,
    );
    if (matched) return matched.properties.id;
  }
  return undefined;
}

export function LakeMap({
  feature = null,
  stations,
  estimates,
  observationLocation,
  onSelect,
}: LakeMapProps) {
  const cameraRef = useRef<CameraRef>(null);
  const capturedPoint = useMemo(
    () => capturedLocationFeature(observationLocation),
    [observationLocation],
  );
  const bounds = useMemo(
    () => lakeWithCaptureBounds(feature, capturedPoint),
    [feature, capturedPoint],
  );
  const cameraTarget = useMemo(() => {
    if (bounds) return { bounds };
    if (capturedPoint) {
      return {
        center: capturedPoint.geometry.coordinates as [number, number],
        zoom: 13,
      };
    }
    return {};
  }, [bounds, capturedPoint]);
  const [viewport, setViewport] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const padding = useMemo(() => mapBoundsPadding(viewport), [viewport]);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );

  useEffect(() => {
    if (status !== 'ready' || !viewport) return;
    if (!bounds && !capturedPoint) return;
    let cancelled = false;
    // Wait one frame so Android commits the resized MapView bounds before camera updates run.
    const frameId = requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        if (bounds) {
          void Promise.resolve(
            cameraRef.current?.fitBounds?.(bounds, {
              padding,
              duration: 300,
              easing: 'ease',
            }),
          ).catch(() => {});
        } else if (capturedPoint) {
          void Promise.resolve(
            cameraRef.current?.easeTo?.({
              center: capturedPoint.geometry.coordinates as [number, number],
              zoom: 13,
              padding,
              duration: 300,
              easing: 'ease',
            }),
          ).catch(() => {});
        }
      } catch {
        // Ignore transient ref detachment while the native map remounts.
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
    };
  }, [bounds, capturedPoint, padding, status, viewport]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    const height = Math.round(event.nativeEvent.layout.height);
    if (width <= 0 || height <= 0) return;
    setViewport((current) =>
      current && current.width === width && current.height === height
        ? current
        : { width, height },
    );
  };

  return (
    <View
      testID="lake-map-container"
      style={styles.container}
      onLayout={handleLayout}
    >
      <Map
        key={attempt}
        testID="lake-map"
        style={StyleSheet.absoluteFill}
        mapStyle="https://demotiles.maplibre.org/style.json"
        onDidFinishLoadingMap={() => setStatus('ready')}
        onDidFailLoadingMap={() => setStatus('error')}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{ center: [-72.15, -39.28], zoom: 7 }}
          {...cameraTarget}
          padding={padding}
          duration={500}
        />
        {feature && (
          <>
            <GeoJSONSource
              id="selected-lake"
              data={feature}
              onPress={(event) => {
                event?.stopPropagation?.();
                onSelect?.({ kind: 'lake', id: feature.properties.id });
              }}
            >
              <Layer
                id="lake-fill"
                type="fill"
                paint={{ 'fill-color': '#006879', 'fill-opacity': 0.3 }}
              />
              <Layer
                id="lake-outline"
                type="line"
                paint={{ 'line-color': '#006879', 'line-width': 2 }}
              />
            </GeoJSONSource>
          </>
        )}
        {stations && (
          <GeoJSONSource
            id="stations"
            data={stations}
            onPress={(event) => {
              const id = matchPressedFeatureId(stations, event);
              if (id) onSelect?.({ kind: 'station', id });
            }}
          >
            <Layer
              id="station-markers"
              type="circle"
              paint={{
                'circle-radius': 7,
                'circle-color': '#D85A14',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#FFFFFF',
              }}
            />
          </GeoJSONSource>
        )}
        {estimates && (
          <GeoJSONSource
            id="estimates"
            data={estimates}
            onPress={(event) => {
              const id = matchPressedFeatureId(estimates, event);
              if (id) onSelect?.({ kind: 'estimate', id });
            }}
          >
            <Layer
              id="estimate-markers"
              type="circle"
              paint={{
                'circle-radius': 8,
                'circle-color': '#6A42B8',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#FFFFFF',
              }}
            />
          </GeoJSONSource>
        )}
        {capturedPoint && (
          <GeoJSONSource id="captured-location" data={capturedPoint}>
            <Layer
              id="captured-location-marker"
              type="circle"
              paint={{
                'circle-radius': 9,
                'circle-color': '#2656C7',
                'circle-stroke-width': 3,
                'circle-stroke-color': '#FFFFFF',
              }}
            />
          </GeoJSONSource>
        )}
      </Map>
      {status !== 'ready' && (
        <View testID="lake-map-status" style={styles.notice}>
          <AsyncState
            kind={status}
            message={
              status === 'loading'
                ? 'Cargando mapa…'
                : 'No se pudo cargar el mapa. Comprueba tu conexión.'
            }
            onRetry={() => {
              setStatus('loading');
              setAttempt((value) => value + 1);
            }}
          />
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1 },
  notice: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    padding: 16,
    borderRadius: tokens.radius,
    backgroundColor: tokens.colors.surface,
  },
});
