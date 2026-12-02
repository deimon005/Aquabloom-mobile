import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const device = process.env.ANDROID_SERIAL ?? 'emulator-5580';
const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
const adb =
  process.env.ADB_PATH ??
  (sdk
    ? path.join(
        sdk,
        'platform-tools',
        process.platform === 'win32' ? 'adb.exe' : 'adb',
      )
    : 'adb');
const cycles = Number(process.env.PROFILE_SMOKE_CYCLES ?? 12);
assert.ok(Number.isInteger(cycles) && cycles >= 2 && cycles <= 30);

function command(...args) {
  return execFileSync(adb, ['-s', device, ...args], {
    encoding: 'utf8',
    timeout: 20_000,
    windowsHide: true,
  }).trim();
}

function pid() {
  try {
    return command('shell', 'pidof', 'com.aquabloom.mobile');
  } catch {
    return '';
  }
}

async function open(route) {
  const result = command(
    'shell',
    'am',
    'start',
    '-W',
    '-a',
    'android.intent.action.VIEW',
    '-d',
    `aquabloom:///${route}`,
    'com.aquabloom.mobile',
  );
  assert.match(result, /Status: ok/);
  await delay(750);
}

assert.equal(
  command('shell', 'getprop', 'sys.boot_completed'),
  '1',
  'Android must finish booting first',
);
await open('');
const initialPid = pid();
assert.ok(initialPid, 'The installed product app must be running');
const results = [];
for (let cycle = 1; cycle <= cycles; cycle++) {
  await open('profile');
  assert.equal(
    pid(),
    initialPid,
    `Profile crashed or restarted the app in cycle ${cycle}`,
  );
  await open('');
  assert.equal(
    pid(),
    initialPid,
    `Returning home restarted the app in cycle ${cycle}`,
  );
  results.push({ cycle, pid: initialPid });
}
const crash = command(
  'logcat',
  '-b',
  'crash',
  '-d',
  '-v',
  'brief',
  '--pid',
  initialPid,
);
assert.doesNotMatch(
  crash,
  /FATAL EXCEPTION|addViewAt: failed|specified child already has a parent/,
);
console.log(
  JSON.stringify(
    {
      checkedAtUtc: new Date().toISOString(),
      device,
      cycles,
      results,
      sameProcess: true,
      fatalCrashes: 0,
      scope:
        'Android warm navigation Home/Profile; no credential entry, server writes or data clearing. This checks native process stability, not authenticated profile content.',
    },
    null,
    2,
  ),
);
