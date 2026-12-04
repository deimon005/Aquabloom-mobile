const qaPackage = 'com.aquabloom.mobile.qa';
const appPackage = 'com.aquabloom.mobile';

function enabledFor(
  flag: string | undefined,
  applicationPackage?: string,
  platform: 'android' | 'ios' | 'web' = 'android',
) {
  const previous = process.env.EXPO_PUBLIC_AQUABLOOM_QA;
  try {
    if (flag === undefined) delete process.env.EXPO_PUBLIC_AQUABLOOM_QA;
    else process.env.EXPO_PUBLIC_AQUABLOOM_QA = flag;

    jest.doMock('react-native', () => ({
      Platform: { OS: platform },
    }));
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
    jest.dontMock('react-native');
    jest.dontMock('expo-constants');
    if (previous === undefined) delete process.env.EXPO_PUBLIC_AQUABLOOM_QA;
    else process.env.EXPO_PUBLIC_AQUABLOOM_QA = previous;
  }
}

it('enables the fixture only when platform, flag, and package match', () => {
  expect(enabledFor('1', qaPackage, 'android')).toBe(true);
});

it.each([
  [undefined, qaPackage, 'android'],
  ['0', qaPackage, 'android'],
  ['true', qaPackage, 'android'],
  ['1', appPackage, 'android'],
  ['1', undefined, 'android'],
  ['1', qaPackage, 'ios'],
  ['1', qaPackage, 'web'],
] as const)(
  'keeps the fixture disabled for flag %s, package %s, and platform %s',
  (flag, pkg, platform) => {
    expect(enabledFor(flag, pkg, platform)).toBe(false);
  },
);

it('prevents non-QA EAS profiles from switching to the QA Android package', () => {
  const previousFlag = process.env.EXPO_PUBLIC_AQUABLOOM_QA;
  const previousProfile = process.env.EAS_BUILD_PROFILE;
  const baseConfig = {
    name: 'AquaBloom Sur',
    scheme: 'aquabloom',
    android: { package: appPackage },
  };
  try {
    process.env.EXPO_PUBLIC_AQUABLOOM_QA = '1';
    const appConfig = jest.requireActual<
      (context: { config: typeof baseConfig }) => typeof baseConfig
    >('../../../app.config.js');

    for (const profile of ['production', 'preview', 'development']) {
      process.env.EAS_BUILD_PROFILE = profile;
      expect(appConfig({ config: baseConfig }).android.package).toBe(
        appPackage,
      );
    }

    process.env.EAS_BUILD_PROFILE = 'android-qa';
    expect(appConfig({ config: baseConfig })).toMatchObject({
      name: 'AquaBloom QA',
      scheme: 'aquabloom-qa',
      android: { package: qaPackage },
    });

    delete process.env.EAS_BUILD_PROFILE;
    expect(appConfig({ config: baseConfig }).android.package).toBe(qaPackage);
  } finally {
    if (previousFlag === undefined) delete process.env.EXPO_PUBLIC_AQUABLOOM_QA;
    else process.env.EXPO_PUBLIC_AQUABLOOM_QA = previousFlag;
    if (previousProfile === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = previousProfile;
  }
});
