import { Link, router, useIsFocused } from 'expo-router';
import { Screen } from '../../../components/Screen';
import { AppButton } from '../../../components/AppButton';
import { AsyncState } from '../../../components/AsyncState';
import { isCatalogId } from '../../../domain/catalogId';
import { useScientificJob } from '../application/useScientific';
import {
  demoJobIds,
  scientificApiEnabled,
  scientificJobSource,
} from '../application/scientificSource';
import { scientificJobStatuses } from '../domain/job';
import { ScientificNotice } from './ScientificNotice';
import {
  canRetryScientific,
  scientificError,
  jobLabels,
} from './scientificPresentation';
import { JobState } from './JobState';

export function ScientificJobScreen({
  jobId,
  demo,
  organizationId,
}: {
  jobId: string;
  demo?: string;
  organizationId?: string;
}) {
  const isFocused = useIsFocused();
  const source = scientificJobSource(demo, organizationId);
  const query = useScientificJob(jobId, source, organizationId, {
    focused: isFocused,
  });
  return (
    <Screen title="Estado de trabajo científico">
      <ScientificNotice
        source={source}
        disabledReason={
          source === 'disabled' && scientificApiEnabled
            ? 'organization'
            : 'config'
        }
      />
      {!isCatalogId(jobId) ? (
        <AsyncState
          kind="error"
          message="El identificador del trabajo no es válido."
        />
      ) : source === 'disabled' ? (
        <>
          <AsyncState
            kind="empty"
            message={
              !scientificApiEnabled
                ? 'La consulta científica remota está deshabilitada en esta configuración.'
                : 'La consulta remota de trabajos científicos requiere un contexto de organización autorizado.'
            }
          />
          <AppButton
            onPress={() =>
              router.replace({
                pathname: '/scientific/jobs/[jobId]',
                params: { jobId: demoJobIds[1], demo: '1' },
              })
            }
          >
            Ver trabajo de demostración
          </AppButton>
        </>
      ) : query.isPaused &&
        !query.data &&
        (!query.isError || canRetryScientific(query.error)) ? (
        <AsyncState
          kind="empty"
          message="Sin conexión. La consulta del trabajo continuará al recuperar internet."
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
      ) : query.isPending || !query.data ? (
        <AsyncState kind="loading" message="Cargando trabajo…" />
      ) : (
        <>
          {query.isPaused ? (
            <AsyncState
              kind="empty"
              message="Sin conexión. El estado mostrado corresponde a la última consulta."
            />
          ) : null}
          <JobState job={query.data} />
          <AppButton
            disabled={query.isFetching || query.isPaused}
            accessibilityHint="Consulta de nuevo el trabajo existente sin iniciarlo"
            onPress={() => void query.refetch()}
          >
            Actualizar estado del trabajo
          </AppButton>
        </>
      )}
      {source === 'demo'
        ? scientificJobStatuses.map((status, index) => (
            <AppButton
              key={status}
              variant="secondary"
              onPress={() =>
                router.replace({
                  pathname: '/scientific/jobs/[jobId]',
                  params: { jobId: demoJobIds[index], demo: '1' },
                })
              }
            >
              Ejemplo: {jobLabels[status]}
            </AppButton>
          ))
        : null}
      <Link href="/catalog">Volver al catálogo</Link>
    </Screen>
  );
}
