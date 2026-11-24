// node plugins/with-optional-portrait.test.js  (jest only scans src/)
const assert = require('node:assert');
const plugin = require('./with-optional-portrait');

// withAndroidManifest queues the mod on config.mods; run it over a sample manifest.
const run = async (manifest) => {
  const out = plugin({ name: 'x', slug: 'x' });
  const r = await out.mods.android.manifest({ ...out, modResults: { manifest }, modRequest: {} });
  return r.modResults.manifest['uses-feature'];
};

(async () => {
  const f = 'android.hardware.screen.portrait';
  assert.deepStrictEqual(await run({}), [{ $: { 'android:name': f, 'android:required': 'false' } }]);
  const again = await run({ 'uses-feature': [{ $: { 'android:name': f, 'android:required': 'true' } }] });
  assert.strictEqual(again.length, 1);
  assert.strictEqual(again[0].$['android:required'], 'false');
  console.log('ok');
})();
