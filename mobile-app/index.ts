import { Platform } from 'react-native';
import { registerRootComponent } from 'expo';

import App from './App';
import { registerBackgroundPushHandler } from './src/services/pushNotifications';

if (Platform.OS === 'web') {
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (
      first.startsWith('Cannot record touch move without a touch start.') ||
      first.startsWith('Cannot record touch end without a touch start.')
    ) {
      return;
    }
    originalWarn(...args);
  };
}

registerBackgroundPushHandler();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
