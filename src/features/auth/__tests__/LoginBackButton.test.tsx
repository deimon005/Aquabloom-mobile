import { fireEvent, render, screen } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { LoginBackButton } from '../presentation/LoginBackButton';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));

it.each([true, false])(
  'leaves sign-in safely when previous screen exists: %s',
  async (hasPreviousScreen) => {
    const back = jest.fn();
    const replace = jest.fn();
    jest.mocked(useRouter).mockReturnValue({
      canGoBack: () => hasPreviousScreen,
      back,
      replace,
    } as unknown as ReturnType<typeof useRouter>);
    await render(<LoginBackButton />);

    await fireEvent.press(screen.getByRole('button', { name: 'Volver atrás' }));

    if (hasPreviousScreen) {
      expect(back).toHaveBeenCalledTimes(1);
      expect(replace).not.toHaveBeenCalled();
    } else {
      expect(replace).toHaveBeenCalledWith('/');
      expect(back).not.toHaveBeenCalled();
    }
  },
);
