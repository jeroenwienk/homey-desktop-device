const assert = require('node:assert/strict');
const { test } = require('node:test');
const { existsSync } = require('node:fs');
const path = require('node:path');

const manifest = require('../apps/homey/.homeybuild/app.json');
const compose = require('../apps/homey/.homeycompose/app.json');
const { dependencies } = require('../apps/homey/package.json');

test('the Homey build retains the app, driver and existing Flow card IDs', () => {
  assert.equal(manifest.id, 'nl.jwienk.desktop-device');
  assert.equal(manifest.version, compose.version);
  assert.ok(manifest.drivers.some((driver) => {
    return driver.id === 'desktop';
  }));

  const existingCards = {
    triggers: [
      'trigger_button',
      'trigger_accelerator',
      'trigger_input_text',
      'trigger_input_number',
      'trigger_command',
      'trigger_commander_event',
    ],
    actions: [
      'action_browser_open',
      'action_path_open',
      'action_display_set',
      'action_notification_show',
      'action_command',
    ],
  };

  for (const [type, ids] of Object.entries(existingCards)) {
    const builtIds = manifest.flow[type].map((card) => {
      return card.id;
    });

    for (const id of ids) {
      assert.ok(builtIds.includes(id), `Missing ${type} card ${id}`);
    }
  }
});

test('the Homey build includes its runtime dependencies locally', () => {
  const modules = path.join(__dirname, '../apps/homey/.homeybuild/node_modules');

  for (const name of ['homey', ...Object.keys(dependencies)]) {
    const packageFile = path.join(modules, name, 'package.json');

    assert.ok(existsSync(packageFile), `Missing packaged module ${name}`);
  }
});
