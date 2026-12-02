import { useLocalSearchParams } from 'expo-router';
import { RequireSession } from '../../../../features/auth/presentation/RequireSession';
import { EstimateScreen } from '../../../../features/scientific/presentation/EstimateScreen';
export default function EstimateRoute() {
  const params = useLocalSearchParams<{
    id: string;
    estimateId: string;
    demo?: string;
    include_satellite?: string;
  }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const estimateId =
    typeof params.estimateId === 'string' ? params.estimateId : '';
  const demo = params.demo === '1' ? '1' : undefined;
  const includeSatellite = params.include_satellite === '1';
  const query = demo
    ? '?demo=1'
    : includeSatellite
      ? '?include_satellite=1'
      : '';
  return (
    <RequireSession returnTo={`/lakes/${id}/estimates/${estimateId}${query}`}>
      <EstimateScreen
        lakeId={id}
        estimateId={estimateId}
        demo={demo}
        includeSatellite={includeSatellite}
      />
    </RequireSession>
  );
}
