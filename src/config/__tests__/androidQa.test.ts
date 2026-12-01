const qaPackage = 'com.aquabloom.mobile.qa';
const appPackage = 'com.aquabloom.mobile';

function enabledFor(flag: string | undefined, applicationPackage?: string) {
  const previous = process.env.EXPO_PUBLIC_AQUABLOOM_QA;
  try {
    if (flag === undefined) delete process.env.EXPO_PUBLIC_AQUABLOOM_QA;
    else process.env.EXPO_PUBLIC_AQUABLOOM_QA = flag;

    jest.doMock('expo-constants', () => ({
      __esModule: true,
      default: {
        expoConfig: applicationPackage
          ? { android: { package: applicationPackage } }
          : null,
      },
    }));

    let enabled = false;
    jest.isolateModules(() => {
      const qa =
        jest.requireActual<typeof import('../androidQa')>('../androidQa');
      enabled = qa.androidQa;
    });
    return enabled;
  } finally {
    jest.dontMock('expo-constants');
    if (previous === undefined) delete process.env.EXPO_PUBLIC_AQUABLOOM_QA;
    else process.env.EXPO_PUBLIC_AQUABLOOM_QA = previous;
  }
}

it('enables the fixture only when both the flag and package match', () => {
  expect(enabledFor('1', qaPackage)).toBe(true);
});

it.each([
  [undefined, qaPackage],
  ['0', qaPackage],
  ['true', qaPackage],
  ['1', appPackage],
  ['1', undefined],
])('keeps the fixture disabled for flag %s and package %s', (flag, pkg) => {
  expect(enabledFor(flag, pkg)).toBe(false);
});
