import { useLocalSearchParams } from 'expo-router';
import { RequireSession } from '../../../../features/auth/presentation/RequireSession';
import { EstimatesScreen } from '../../../../features/scientific/presentation/EstimatesScreen';
export default function EstimatesRoute() {
  const params = useLocalSearchParams<{
    id: string;
    demo?: string;
    include_satellite?: string;
  }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const demo = params.demo === '1' ? '1' : undefined;
  const includeSatellite = params.include_satellite === '1';
  const query = demo
    ? '?demo=1'
    : includeSatellite
      ? '?include_satellite=1'
      : '';
  return (
    <RequireSession returnTo={`/lakes/${id}/estimates${query}`}>
      <EstimatesScreen
        lakeId={id}
        demo={demo}
        includeSatellite={includeSatellite}
      />
    </RequireSession>
  );
}
