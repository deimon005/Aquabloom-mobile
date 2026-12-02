import { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppButton } from '../../../components/AppButton';
import { AsyncState } from '../../../components/AsyncState';
import { Screen } from '../../../components/Screen';
import { resolveResponsiveLayout } from '../../../theme/responsive';
import { tokens } from '../../../theme/tokens';
import { LakeCard } from './LakeCard';
import type { LakeFilters } from '../domain/types';
import { useLakes } from '../application/useLakes';
import {
  hasValidLakeSearch,
  minLakeSearchLength,
} from '../application/lakeFilters';
import { OfflineNotice } from '../../offline/presentation/OfflineNotice';
import { catalogError } from './catalogError';
import { isCatalogStartupError } from '../application/catalogRecovery';

const initialFilters: LakeFilters = { page: 1, page_size: 20 };

function readableCatalogError(error: unknown) {
  if (error instanceof Error && error.message.includes('EXPO_PUBLIC_API_URL')) {
    return error.message;
  }
  if (isCatalogStartupError(error)) {
    return 'La API no respondió a tiempo o sigue iniciando. Puedes reintentar sin cerrar la aplicación.';
  }
  return catalogError(error, 'el catálogo');
}

export function CatalogScreen() {
  const { fontScale, width } = useWindowDimensions();
  const layout = resolveResponsiveLayout(width, fontScale);
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [filters, setFilters] = useState<LakeFilters>(initialFilters);
  const lakes = useLakes(filters);

  const applyFilters = () => {
    if (!hasValidLakeSearch(search)) {
      setSearchError(
        `Ingresa al menos ${minLakeSearchLength} caracteres para buscar por nombre.`,
      );
      return;
    }
    setSearchError(null);
    setFilters({
      search,
      region,
      page: 1,
      page_size: initialFilters.page_size,
    });
  };
  const clearFilters = () => {
    setSearch('');
    setRegion('');
    setSearchError(null);
    setFilters(initialFilters);
  };
  const hasFilters = Boolean(filters.search?.trim() || filters.region?.trim());
  const requestedPage = filters.page ?? 1;
  const canReset = hasFilters || Boolean(searchError) || requestedPage > 1;
  const currentPage = lakes.data?.page ?? requestedPage;
  const pageSize = lakes.data?.page_size ?? initialFilters.page_size ?? 20;
  const totalPages = Math.max(
    1,
    Math.ceil((lakes.data?.total ?? 0) / Math.max(1, pageSize)),
  );
  const showPagination = totalPages > 1 || currentPage > 1;

  return (
    <Screen
      title="Catálogo de lagos"
      subtitle="Explora los lagos y sus estaciones de monitoreo."
    >
      <View
        accessibilityRole="search"
        style={[styles.filters, layout.isCompact && styles.compactFilters]}
      >
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Buscar en el catálogo
        </Text>
        <TextInput
          accessibilityLabel="Nombre del lago"
          accessibilityHint="Filtra el catálogo por nombre (mínimo 3 caracteres)"
          autoCapitalize="words"
          onChangeText={(value) => {
            setSearch(value);
            if (searchError && hasValidLakeSearch(value)) {
              setSearchError(null);
            }
          }}
          onSubmitEditing={applyFilters}
          placeholder="Ej. Villarrica"
          returnKeyType="search"
          style={styles.input}
          value={search}
        />
        {searchError ? (
          <Text accessibilityRole="alert" style={styles.filterError}>
            {searchError}
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel="Región"
          accessibilityHint="Filtra el catálogo por región"
          autoCapitalize="words"
          onChangeText={setRegion}
          onSubmitEditing={applyFilters}
          placeholder="Ej. La Araucanía"
          returnKeyType="search"
          style={styles.input}
          value={region}
        />
        <View style={[styles.actions, layout.stackActions && styles.stack]}>
          <AppButton
            onPress={applyFilters}
            style={layout.stackActions && styles.fullWidth}
          >
            Aplicar filtros
          </AppButton>
          {canReset ? (
            <AppButton
              onPress={clearFilters}
              style={layout.stackActions && styles.fullWidth}
              variant="secondary"
            >
              Limpiar
            </AppButton>
          ) : null}
        </View>
      </View>

      {lakes.isOffline && !lakes.isError && !lakes.isPlaceholderData ? (
        <OfflineNotice savedAt={lakes.savedAt} />
      ) : null}
      {lakes.isPending || lakes.isPlaceholderData ? (
        <AsyncState
          kind="loading"
          message={
            isCatalogStartupError(lakes.failureReason)
              ? 'Esperando respuesta de la API. Estamos reintentando el catálogo…'
              : lakes.isPlaceholderData
                ? 'Buscando lagos con los nuevos filtros…'
                : 'Cargando catálogo de lagos…'
          }
        />
      ) : lakes.isError ? (
        <AsyncState
          kind="error"
          message={readableCatalogError(lakes.error)}
          retrying={lakes.isFetching}
          onRetry={() => void lakes.refetch({ cancelRefetch: false })}
        />
      ) : !lakes.data || lakes.data.items.length === 0 ? (
        <AsyncState
          kind="empty"
          message={
            hasFilters || requestedPage > 1
              ? 'No encontramos lagos para los filtros seleccionados. Puedes limpiarlos y volver a buscar.'
              : 'No hay lagos disponibles en el catálogo.'
          }
        />
      ) : (
        <View style={styles.results}>
          <View style={styles.resultsHeading} accessibilityLiveRegion="polite">
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {lakes.data.total} {lakes.data.total === 1 ? 'lago' : 'lagos'}
            </Text>
            {lakes.isFetching ? (
              <ActivityIndicator
                accessibilityLabel="Actualizando catálogo"
                color={tokens.colors.primary}
                size="small"
              />
            ) : null}
          </View>
          {lakes.data.items.map((lake) => (
            <LakeCard
              key={lake.id}
              lake={lake}
              style={layout.columns === 2 ? styles.wideCard : styles.singleCard}
            />
          ))}
          {showPagination ? (
            <View
              style={[styles.pagination, layout.stackActions && styles.stack]}
            >
              <AppButton
                disabled={currentPage <= 1 || lakes.isFetching}
                onPress={() =>
                  setFilters((current) => ({
                    ...current,
                    page: Math.max(1, currentPage - 1),
                  }))
                }
                style={layout.stackActions && styles.fullWidth}
                variant="secondary"
              >
                Anterior
              </AppButton>
              <Text
                accessibilityLiveRegion="polite"
                style={styles.paginationLabel}
              >
                Página {currentPage} de {totalPages}
              </Text>
              <AppButton
                disabled={currentPage >= totalPages || lakes.isFetching}
                onPress={() =>
                  setFilters((current) => ({
                    ...current,
                    page: currentPage + 1,
                  }))
                }
                style={layout.stackActions && styles.fullWidth}
                variant="secondary"
              >
                Siguiente
              </AppButton>
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: {
    gap: tokens.spacing.sm,
    padding: tokens.spacing.md,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius,
    backgroundColor: tokens.colors.surface,
    ...tokens.shadow,
  },
  compactFilters: { padding: tokens.spacing.sm },
  sectionTitle: {
    color: tokens.colors.heading,
    fontSize: 18,
    fontWeight: '700',
  },
  input: {
    minHeight: 48,
    paddingHorizontal: tokens.spacing.md,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radiusSmall,
    backgroundColor: tokens.colors.background,
    color: tokens.colors.text,
  },
  filterError: {
    color: tokens.colors.error,
    fontSize: 14,
    fontWeight: '600',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm },
  stack: { flexDirection: 'column' },
  fullWidth: { width: '100%' },
  results: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.spacing.md,
  },
  resultsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  singleCard: { width: '100%' },
  wideCard: { flexBasis: '47%', flexGrow: 1, minWidth: 280 },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.sm,
    width: '100%',
  },
  paginationLabel: {
    color: tokens.colors.text,
    fontWeight: '600',
    textAlign: 'center',
  },
});
