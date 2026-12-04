import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { RequireSession } from '../../../features/auth/presentation/RequireSession';
import { ScientificJobScreen } from '../../../features/scientific/presentation/ScientificJobScreen';

export default function JobRoute() {
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ jobId: string; demo?: string }>();
  const jobId = typeof params.jobId === 'string' ? params.jobId : '';
  const demo = params.demo === '1' ? '1' : undefined;
  // Unmount the query observer on blur to stop polling and abort in-flight requests.
  if (!focused) return null;
  return (
    <RequireSession
      returnTo={`/scientific/jobs/${jobId}${demo ? '?demo=1' : ''}`}
    >
      <ScientificJobScreen jobId={jobId} demo={demo} />
    </RequireSession>
  );
}
