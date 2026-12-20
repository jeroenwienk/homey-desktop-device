'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const { setImmediate } = require('node:timers/promises');
const { compileFunction } = require('node:vm');

const { events } = require('../drivers/desktop/events');

// Homey provides the SDK at runtime. Inject the SDK and socket per test.
function loadDesktopModule(name, socket) {
  const filename = require.resolve(`../drivers/desktop/${name}`);
  const localRequire = createRequire(filename);
  const load = compileFunction(
    readFileSync(filename, 'utf8'),
    ['module', 'require'],
    { filename }
  );
  const mod = {};

  load(mod, (id) => {
    if (id === 'homey') {
      return homeyStub;
    }
    if (id === 'socket.io-client') {
      return () => {
        return socket;
      };
    }

    return localRequire(id);
  });

  return mod.exports;
}

const homeyStub = {
  Device: class {
    onDeleted() {}
    onUninit() {}
    log() {}
    getStore() {
      return { address: 'localhost', port: 1234 };
    }
    getStoreValue() {
      return [];
    }
  },
  Driver: class {}
};

async function createDesktop(t) {
  const socket = new EventEmitter();
  socket.disconnect = t.mock.fn();
  socket.volatile = { emit: t.mock.fn() };

  const DesktopDriver = loadDesktopModule('driver', socket);
  const DesktopDevice = loadDesktopModule('device', socket);
  const device = new DesktopDevice();
  device.driver = new DesktopDriver();
  device.homey = device.driver.homey = {
    app: { systemInfo: { cloudId: 'test' }, systemName: 'Homey' },
    cloud: {
      async getHomeyId() {
        return 'test';
      }
    }
  };
  device.error = t.mock.fn();
  device.setStoreValue = t.mock.fn();
  const getArgumentValues = t.mock.fn();
  device.driver.triggerCommanderEvent = { getArgumentValues };

  await device.onInit();

  return { device, socket, getArgumentValues };
}

const syncKeys = ['buttons', 'accelerators', 'displays', 'inputs'];

async function reconnect(socket) {
  socket.emit('connect');
  for (const key of syncKeys) {
    socket.emit(`${key}:sync`, { [key]: [] });
  }

  await setImmediate();
}

test('reconnects sync only while the desktop is paired', async (t) => {
  const { device, socket, getArgumentValues } = await createDesktop(t);

  await reconnect(socket);
  socket.emit('disconnect', 'transport close');
  await reconnect(socket);

  assert.equal(getArgumentValues.mock.callCount(), 2);
  assert.equal(socket.volatile.emit.mock.callCount(), 2);
  assert.equal(
    socket.volatile.emit.mock.calls[0].arguments[0],
    events.ON_COMMAND_ARGUMENT_VALUES
  );
  const keys = device.setStoreValue.mock.calls.map((call) => {
    return call.arguments[0];
  });
  assert.deepEqual(keys, [...syncKeys, ...syncKeys]);
  assert.equal(socket.disconnect.mock.callCount(), 0);

  await device.onDeleted();
  await reconnect(socket);
  await device.onUninit();

  assert.equal(getArgumentValues.mock.callCount(), 2);
  assert.equal(device.setStoreValue.mock.callCount(), 8);
  assert.equal(socket.disconnect.mock.callCount(), 1);
  assert.deepEqual(socket.eventNames(), []);
  assert.equal(device.error.mock.callCount(), 0);
});

test('shutdown stops reconnection even when the desktop is offline', async (t) => {
  const { device, socket } = await createDesktop(t);

  await device.onUninit();

  assert.equal(socket.disconnect.mock.callCount(), 1);
  assert.deepEqual(socket.eventNames(), []);
});

test('connect and sync failures are reported without unhandled rejections', async (t) => {
  const { device, socket, getArgumentValues } = await createDesktop(t);
  const error = new Error('Device not found');
  async function fail() {
    throw error;
  }
  getArgumentValues.mock.mockImplementation(fail);
  device.setStoreValue.mock.mockImplementation(fail);

  await reconnect(socket);

  assert.equal(device.error.mock.callCount(), 5);
  for (const call of device.error.mock.calls) {
    assert.equal(call.arguments[0], error);
  }
});

test('deletion during a Flow lookup prevents a late send', async (t) => {
  const { device, socket } = await createDesktop(t);

  socket.emit('connect');
  await device.onDeleted();
  await setImmediate();

  assert.equal(socket.volatile.emit.mock.callCount(), 0);
  assert.equal(device.error.mock.callCount(), 0);
});
