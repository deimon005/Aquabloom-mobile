import { Button, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Screen } from '../../../components/Screen';
import { AsyncState } from '../../../components/AsyncState';
import { api } from '../../../infrastructure/http/api';
import { environment } from '../../../config/env';

import { androidQa } from '../../../config/androidQa';

const healthResponse = z.object({ status: z.enum(['ok', 'degraded']) });

export function HealthScreen() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      if (!api) throw new Error('Configura EXPO_PUBLIC_API_URL.');
      const result = healthResponse.safeParse(await api('/health', { signal }));
      if (!result.success) {
        throw new Error('La API devolvió un estado de salud inválido.');
      }
      if (result.data.status === 'degraded') {
        throw new Error('La API informa un servicio degradado.');
      }
      return result.data;
    },
    enabled: !!api,
  });
  return (
    <Screen title="AquaBloom Sur">
      {androidQa && (
        <Text>AquaBloom QA · Catálogo y sesión con datos sintéticos</Text>
      )}
      {!environment.success ? (
        <AsyncState
          kind="error"
          message="Revisa las URL y la configuración pública de Supabase en .env.local."
        />
      ) : !api ? (
        <AsyncState
          kind="empty"
          message="Configura EXPO_PUBLIC_API_URL en .env.local para comprobar la API."
        />
      ) : health.isPaused ? (
        <AsyncState
          kind="empty"
          message="La consulta está pausada hasta recuperar la conexión."
        />
      ) : health.isPending ? (
        <AsyncState kind="loading" message="Comprobando API…" />
      ) : health.isError ? (
        <AsyncState
          kind="error"
          message={health.error.message}
          onRetry={() => void health.refetch()}
        />
      ) : (
        <>
          <Text accessibilityLiveRegion="polite">API disponible</Text>
          <Button
            title="Comprobar nuevamente"
            onPress={() => void health.refetch()}
          />
        </>
      )}
    </Screen>
  );
}
