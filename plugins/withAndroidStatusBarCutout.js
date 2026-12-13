const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * Ensures Android 12-14 devices (including Samsung One UI punch-hole screens
 * like Galaxy S20 FE) draw seamlessly behind the status bar and camera cutout
 * without a solid black letterbox strip or forced dark scrim in light themes.
 */
function withAndroidStatusBarCutout(config) {
  return withAndroidStyles(config, (modConfig) => {
    const parent = AndroidConfig.Styles.getAppThemeGroup();

    modConfig.modResults = AndroidConfig.Styles.assignStylesValue(modConfig.modResults, {
      add: true,
      parent,
      name: 'android:windowLayoutInDisplayCutoutMode',
      value: 'shortEdges',
      targetApi: '28',
    });

    modConfig.modResults = AndroidConfig.Styles.assignStylesValue(modConfig.modResults, {
      add: true,
      parent,
      name: 'android:enforceStatusBarContrast',
      value: 'false',
      targetApi: '29',
    });

    return modConfig;
  });
}

module.exports = withAndroidStatusBarCutout;
