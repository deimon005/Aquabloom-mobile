module.exports = ({ config }) => {
  const easProfile = process.env.EAS_BUILD_PROFILE;
  if (
    (easProfile && easProfile !== 'android-qa') ||
    process.env.EXPO_PUBLIC_AQUABLOOM_QA !== '1'
  ) {
    return config;
  }
  return {
    ...config,
    name: 'AquaBloom QA',
    scheme: 'aquabloom-qa',
    android: { ...config.android, package: 'com.aquabloom.mobile.qa' },
  };
};
