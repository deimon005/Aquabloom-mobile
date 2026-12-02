import { useLocalSearchParams } from 'expo-router';
import { RequireSession } from '../../../features/auth/presentation/RequireSession';
import { ScientificJobScreen } from '../../../features/scientific/presentation/ScientificJobScreen';
export default function JobRoute() {
  const params = useLocalSearchParams<{ jobId: string; demo?: string }>();
  const jobId = typeof params.jobId === 'string' ? params.jobId : '';
  const demo = params.demo === '1' ? '1' : undefined;
  return (
    <RequireSession
      returnTo={`/scientific/jobs/${jobId}${demo ? '?demo=1' : ''}`}
    >
      <ScientificJobScreen jobId={jobId} demo={demo} />
    </RequireSession>
  );
}
