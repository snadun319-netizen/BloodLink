const fs = require('node:fs');
const path = require('node:path');

// Native Maps SDK and Firebase credentials are build settings, not browser API keys.
module.exports = ({ config }) => {
  const androidKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const iosKey = process.env.GOOGLE_MAPS_IOS_API_KEY;

  const androidGoogleServices = process.env.GOOGLE_SERVICES_JSON
    || (fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : undefined);
  const iosGoogleServices = process.env.GOOGLE_SERVICE_INFO_PLIST
    || (fs.existsSync(path.join(__dirname, 'GoogleService-Info.plist')) ? './GoogleService-Info.plist' : undefined);

  const existingBgModes = Array.isArray(config.ios?.infoPlist?.UIBackgroundModes)
    ? config.ios.infoPlist.UIBackgroundModes
    : [];
  const bgModes = Array.from(new Set([...existingBgModes, 'remote-notification']));

  const existingBuildProperties = (config.plugins || []).find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-build-properties');
  const buildProperties = existingBuildProperties?.[1] || {};
  const basePlugins = (config.plugins || []).filter(plugin => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    return !['react-native-maps', '@react-native-firebase/app', '@react-native-firebase/messaging', 'expo-notifications', 'expo-build-properties'].includes(name);
  });

  return {
    ...config,
    android: {
      ...config.android,
      package: config.android?.package || 'lk.bloodlink.donor',
      ...(androidGoogleServices ? { googleServicesFile: androidGoogleServices } : {}),
    },
    ios: {
      ...config.ios,
      bundleIdentifier: config.ios?.bundleIdentifier || 'lk.bloodlink.donor',
      ...(iosGoogleServices ? { googleServicesFile: iosGoogleServices } : {}),
      infoPlist: {
        ...config.ios?.infoPlist,
        NSLocationWhenInUseUsageDescription: 'BloodLink uses your foreground position for Directions, or for nearby donor matching when you separately enable sharing in Profile.',
        UIBackgroundModes: bgModes,
      },
    },
    plugins: [
      ...basePlugins,
      ['react-native-maps', {
        ...(androidKey ? { androidGoogleMapsApiKey: androidKey } : {}),
        ...(iosKey ? { iosGoogleMapsApiKey: iosKey } : {}),
      }],
      '@react-native-firebase/app',
      '@react-native-firebase/messaging',
      ['expo-build-properties', { ...buildProperties, ios: { ...buildProperties.ios, useFrameworks: 'static' } }],
      ['expo-notifications', { color: '#961426', defaultChannel: 'bloodlink-requests' }],
    ],
    extra: {
      ...config.extra,
      googleMapsAndroidConfigured: !!androidKey,
      googleMapsIosConfigured: !!iosKey,
      fcmAndroidConfigured: !!androidGoogleServices,
      fcmIosConfigured: !!iosGoogleServices,
    },
  };
};
