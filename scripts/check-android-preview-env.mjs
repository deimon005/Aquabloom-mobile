import { Buffer } from 'node:buffer';

function isHttpsBase(value) {
  const base = value?.trim() ?? '';
  if (!/^https:\/\//i.test(base) || /[?#]/.test(base)) return false;
  try {
    const url = new URL(base);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isPublicSupabaseKey(value) {
  const key = value?.trim() ?? '';
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false;

  const [header, payload] = key.split('.');
  try {
    const { alg } = JSON.parse(Buffer.from(header, 'base64url').toString());
    const { role } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return alg === 'HS256' && role === 'anon';
  } catch {
    return false;
  }
}

if (
  process.env.EAS_BUILD_PLATFORM === 'android' &&
  process.env.EAS_BUILD_PROFILE === 'preview'
) {
  const problems = [];
  for (const name of ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_SUPABASE_URL']) {
    if (!isHttpsBase(process.env[name]))
      problems.push(
        `${name} debe ser una URL HTTPS sin credenciales, consulta ni fragmento.`,
      );
  }
  if (!isPublicSupabaseKey(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY))
    problems.push(
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY debe ser una clave publicable o anon.',
    );
  if (process.env.EXPO_PUBLIC_AQUABLOOM_QA === '1')
    problems.push('El perfil preview no debe activar el modo Android QA.');

  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(
      'Configuración pública HTTPS del APK Android preview verificada.',
    );
  }
}
