const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * Prevents Android 10+ / Xiaomi MIUI Force Dark from automatically inverting
 * the app's own light themes when system dark mode is enabled.
 */
function withDisableForceDark(config) {
  return withAndroidStyles(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Styles.assignStylesValue(modConfig.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:forceDarkAllowed',
      value: 'false',
      targetApi: '29',
    });
    return modConfig;
  });
}

module.exports = withDisableForceDark;
