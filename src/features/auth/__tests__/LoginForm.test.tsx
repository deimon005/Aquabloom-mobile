import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { LoginForm } from '../presentation/LoginForm';

async function fillLogin(email: string, password: string) {
  await fireEvent.changeText(
    screen.getByLabelText('Correo electrónico'),
    email,
  );
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
}

it('does not submit when the required credentials are empty', async () => {
  const onSubmit = jest.fn(async () => undefined);
  await render(<LoginForm onSubmit={onSubmit} />);

  await fireEvent.press(screen.getByText('Iniciar sesión'));

  expect(
    await screen.findByText('Ingresa tu correo electrónico.'),
  ).toBeTruthy();
  expect(screen.getByText('Ingresa tu contraseña.')).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
});

it('rejects an invalid email before authenticating', async () => {
  const onSubmit = jest.fn(async () => undefined);
  await render(<LoginForm onSubmit={onSubmit} />);
  await fillLogin('correo-invalido', 'clave-de-prueba');

  await fireEvent.press(screen.getByText('Iniciar sesión'));

  expect(
    await screen.findByText('Ingresa un correo electrónico válido.'),
  ).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
});

it('submits normalized credentials and continues after authentication', async () => {
  const onSubmit = jest.fn(async () => undefined);
  const onAuthenticated = jest.fn();
  await render(
    <LoginForm onAuthenticated={onAuthenticated} onSubmit={onSubmit} />,
  );
  await fillLogin('  franco@example.com  ', 'clave-de-prueba');

  await fireEvent.press(screen.getByText('Iniciar sesión'));

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith({
      email: 'franco@example.com',
      password: 'clave-de-prueba',
    }),
  );
  expect(onAuthenticated).toHaveBeenCalledTimes(1);
});

it('shows an actionable failure and does not continue', async () => {
  const onSubmit = jest.fn(async () => {
    throw Object.assign(new Error('Invalid login credentials'), {
      code: 'invalid_credentials',
    });
  });
  const onAuthenticated = jest.fn();
  await render(
    <LoginForm onAuthenticated={onAuthenticated} onSubmit={onSubmit} />,
  );
  await fillLogin('franco@example.com', 'clave-incorrecta');

  await fireEvent.press(screen.getByText('Iniciar sesión'));

  expect(
    await screen.findByText('El correo o la contraseña son incorrectos.'),
  ).toBeTruthy();
  expect(onAuthenticated).not.toHaveBeenCalled();
});

it('prompts for a second factor on MFA_REQUIRED, validates length, and retries with secondFactor', async () => {
  const onSubmit = jest
    .fn()
    .mockRejectedValueOnce(
      Object.assign(new Error('Second factor required'), {
        code: 'MFA_REQUIRED',
        status: 401,
      }),
    )
    .mockRejectedValueOnce(
      Object.assign(new Error('Invalid second factor'), {
        code: 'INVALID_SECOND_FACTOR',
        status: 401,
      }),
    )
    .mockResolvedValueOnce(undefined);
  const onAuthenticated = jest.fn();

  await render(
    <LoginForm onAuthenticated={onAuthenticated} onSubmit={onSubmit} />,
  );
  await fillLogin('franco@example.com', 'clave-de-prueba');
  await fireEvent.press(screen.getByText('Iniciar sesión'));

  expect(
    await screen.findByText(
      'Ingresa tu código de verificación (TOTP o código de recuperación) para continuar.',
    ),
  ).toBeTruthy();
  const codeInput = screen.getByLabelText('Código de verificación');

  await fireEvent.changeText(codeInput, '12345');
  await fireEvent.press(screen.getByText('Iniciar sesión'));
  expect(
    await screen.findByText(
      'Ingresa un código de verificación de al menos 6 caracteres.',
    ),
  ).toBeTruthy();
  expect(onSubmit).toHaveBeenCalledTimes(1);

  await fireEvent.changeText(codeInput, '000000');
  await fireEvent.press(screen.getByText('Iniciar sesión'));
  expect(
    await screen.findByText(
      'El código de verificación es incorrecto. Inténtalo nuevamente.',
    ),
  ).toBeTruthy();
  expect(onAuthenticated).not.toHaveBeenCalled();

  await fireEvent.changeText(codeInput, ' 123456 ');
  await fireEvent.press(screen.getByText('Iniciar sesión'));
  await waitFor(() =>
    expect(onSubmit).toHaveBeenLastCalledWith({
      email: 'franco@example.com',
      password: 'clave-de-prueba',
      secondFactor: '123456',
    }),
  );
  expect(onAuthenticated).toHaveBeenCalledTimes(1);
});

it('resets the second factor step when the user changes email', async () => {
  const onSubmit = jest.fn().mockRejectedValueOnce(
    Object.assign(new Error('Second factor required'), {
      code: 'MFA_REQUIRED',
      status: 401,
    }),
  );
  await render(<LoginForm onSubmit={onSubmit} />);
  await fillLogin('mfa@example.com', 'clave-de-prueba');
  await fireEvent.press(screen.getByText('Iniciar sesión'));
  expect(await screen.findByLabelText('Código de verificación')).toBeTruthy();

  await fireEvent.changeText(
    screen.getByLabelText('Correo electrónico'),
    'other@example.com',
  );
  expect(screen.queryByLabelText('Código de verificación')).toBeNull();
});
