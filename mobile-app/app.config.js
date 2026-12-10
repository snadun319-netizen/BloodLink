// Native Maps SDK credentials are build settings, not browser API keys.
module.exports = ({ config }) => {
  const androidKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const iosKey = process.env.GOOGLE_MAPS_IOS_API_KEY;
  return {
    ...config,
    android: { ...config.android, package: config.android?.package || 'lk.bloodlink.donor' },
    ios: { ...config.ios, bundleIdentifier: config.ios?.bundleIdentifier || 'lk.bloodlink.donor',
      infoPlist: { ...config.ios?.infoPlist, NSLocationWhenInUseUsageDescription: 'BloodLink can use your location to help you find nearby blood banks when you choose to share it.' } },
    plugins: [...(config.plugins || []).filter(plugin => (Array.isArray(plugin) ? plugin[0] : plugin) !== 'react-native-maps'),
      ['react-native-maps', { ...(androidKey ? { androidGoogleMapsApiKey: androidKey } : {}), ...(iosKey ? { iosGoogleMapsApiKey: iosKey } : {}) }]],
    extra: { ...config.extra, googleMapsAndroidConfigured: !!androidKey, googleMapsIosConfigured: !!iosKey },
  };
};
