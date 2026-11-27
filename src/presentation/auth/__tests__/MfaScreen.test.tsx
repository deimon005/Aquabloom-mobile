import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { MfaScreen } from '../MfaScreen';
import { useAppServices } from '../../shared/services/AppServicesProvider';
import { useCurrentUser } from '../useCurrentUser';

jest.mock('../../shared/services/AppServicesProvider');
jest.mock('../useCurrentUser');
jest.mock('expo-screen-capture', () => ({
  usePreventScreenCapture: jest.fn(),
}));
jest.mock('expo-router', () => ({
  Redirect: jest.fn(() => null),
  useLocalSearchParams: () => ({}),
}));

it('requires owner initiation, confirmation and acknowledgement of recovery codes', async () => {
  const codes = Array.from({ length: 10 }, (_, i) => `synthetic-recovery-${i}`);
  const mfa = {
    startEnrollment: jest.fn(async () => ({
      secret: 'SYNTHETICKEY',
      account: 'owner@example.test',
    })),
    confirmEnrollment: jest.fn(async () => ({ recoveryCodes: codes })),
    finishEnrollment: jest.fn(async () => undefined),
  };
  jest.mocked(useAppServices).mockReturnValue({ auth: { mfa } } as never);
  jest.mocked(useCurrentUser).mockReturnValue({
    user: null,
    mfaRequired: true,
    signOut: jest.fn(),
  } as never);
  await render(<MfaScreen />);
  expect(mfa.startEnrollment).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Vincular mi autenticador'));
  expect(await screen.findByText('SYNTHETICKEY')).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText('Código de seis dígitos'),
    '123456',
  );
  await fireEvent.press(screen.getByText('Confirmar autenticador'));
  expect(await screen.findByText(codes[0])).toBeTruthy();
  expect(screen.queryByText('SYNTHETICKEY')).toBeNull();
  await fireEvent.press(screen.getByText('Continuar'));
  expect(mfa.finishEnrollment).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('checkbox'));
  await fireEvent.press(screen.getByText('Continuar'));
  await waitFor(() => expect(mfa.finishEnrollment).toHaveBeenCalledTimes(1));
});
