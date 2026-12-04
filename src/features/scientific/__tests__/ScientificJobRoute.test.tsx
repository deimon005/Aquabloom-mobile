import { render, screen } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import JobRoute from '../../../app/scientific/jobs/[jobId]';

const mockStopObserver = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: jest.fn(),
  useLocalSearchParams: () => ({
    jobId: '44444444-4444-4444-8444-444444444444',
  }),
}));

jest.mock('../../auth/presentation/RequireSession', () => ({
  RequireSession: ({ children }: import('react').PropsWithChildren) => children,
}));

jest.mock('../presentation/ScientificJobScreen', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  const { Text } = jest.requireActual(
    'react-native',
  ) as typeof import('react-native');
  return {
    ScientificJobScreen: () => {
      useEffect(() => () => mockStopObserver(), []);
      return <Text>Trabajo activo</Text>;
    },
  };
});

beforeEach(() => jest.clearAllMocks());

it('unmounts the job observer on blur even if the route stays mounted', async () => {
  jest.mocked(useIsFocused).mockReturnValue(true);
  const view = await render(<JobRoute />);
  expect(screen.getByText('Trabajo activo')).toBeTruthy();

  jest.mocked(useIsFocused).mockReturnValue(false);
  await view.rerender(<JobRoute />);
  expect(screen.queryByText('Trabajo activo')).toBeNull();
  expect(mockStopObserver).toHaveBeenCalledTimes(1);
});
