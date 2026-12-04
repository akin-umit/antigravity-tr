const test = require('node:test');
const assert = require('node:assert/strict');
const { scanBundle, translateUiProperties } = require('../src/scanner');

test('scans UI keys, computed keys, assignments and templates without matching comments', () => {
  const bundle = [
    'const example = \'{title: "Example"}\';',
    '// {title: "Comment"}',
    'const ui = { label: "Run", \'aria-label\': \'Retry\', [key]: "Panel",',
    '  loadingAction: `Checking ${format({description: "Temp"})}`, subtitle: `Welcome` };',
  ].join('\n');
  const found = scanBundle(bundle).candidates;
  assert.deepEqual(found.map(({ text }) => text), [
    '{title: "Example"}', 'Run', 'Retry', 'Panel', 'Checking {0}', 'Temp', 'Welcome',
  ]);
  assert.equal(found[3].computed, true);
  assert.equal(found[0].context, 'expression');
  assert.deepEqual(found[4].expressionSlots, [0]);
  assert.equal(bundle.slice(found[2].start, found[2].end), "\'Retry\'");
});

test('preserves compared labels and states while translating mapped computed values', () => {
  const bundle = [
    'ui.label === "On";',
    '"Power" !== ui["title"];',
    'ui["action"] === "Create";',
    'ui.loading === "Waiting";',
    'const labels = { label: "On", title: "Power", action: "Create", loading: "Waiting",',
    '  [key]: "Unknown", header: "Go" };',
  ].join('\n');
  assert.deepEqual([...scanBundle(bundle).protectedPairs], ['On', 'Power', 'Create', 'Waiting']);
  const dictionary = Object.fromEntries(['On', 'Power', 'Create', 'Waiting', 'Unknown', 'Go'].map(value => [value, 'tr ' + value]));
  assert.equal(translateUiProperties(bundle, dictionary), bundle.replace('[key]: "Unknown"', '[key]: "tr Unknown"').replace('header: "Go"', 'header: "tr Go"'));
});

test('normalizes template expressions while preserving numbered placeholders and source expressions', () => {
  const bundle = 'const labels = { title: `Hello ${user.name} ({0})`, message: "Value {0}" };';
  assert.equal(scanBundle(bundle).candidates[0].text, 'Hello {1} ({0})');
  assert.equal(translateUiProperties(bundle, {
    'Hello ${user.name} ({0})': 'Merhaba ${user.name} ({0})',
    'Value {0}': 'Değer {1}',
  }), bundle.replace('Hello', 'Merhaba'));
  assert.equal(translateUiProperties(bundle, {
    'Hello ${user.name} ({0})': 'Merhaba ${other.name} ({0})',
  }), bundle);

  const dynamic = 'const label = `Update to ${version} is ready — click to restart`;';
  assert.equal(scanBundle(dynamic).candidates[0].text, 'Update to {0} is ready — click to restart');
  assert.equal(translateUiProperties(dynamic, {
    'Update to {0} is ready — click to restart': 'Güncelleme {0} için hazır — yeniden başlatmak üzere tıklayın',
  }), dynamic);
  const dynamicUi = 'const labels = { label: `Update to ${version} is ready — click to restart` };';
  assert.equal(translateUiProperties(dynamicUi, {
    'Update to {0} is ready — click to restart': 'Güncelleme {0} için hazır — yeniden başlatmak üzere tıklayın',
  }), 'const labels = { label: `Güncelleme ${version} için hazır — yeniden başlatmak üzere tıklayın` };');
});
