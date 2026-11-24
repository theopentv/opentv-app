/**
 * Play Console warned that portrait orientation implies a REQUIRED
 * android.hardware.screen.portrait feature, which hides the app from devices
 * without it. Declaring it optional lifts the filter. A plugin because EAS
 * regenerates android/ on every build.
 */
const { withAndroidManifest } = require('expo/config-plugins');

const NAME = 'android.hardware.screen.portrait';

module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    const list = (m['uses-feature'] ??= []);
    const have = list.find((f) => f.$['android:name'] === NAME);
    if (have) have.$['android:required'] = 'false';
    else list.push({ $: { 'android:name': NAME, 'android:required': 'false' } });
    return c;
  });
