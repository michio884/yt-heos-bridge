import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ConfigStore } from '../src/config/configStore.js';
import { HeosClient, parseHeosMessageParams } from '../src/heos/client.js';
import { AppLogger } from '../src/logger/logger.js';

test('ConfigStore persists updates and cookies cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytm-heos-test-'));
  try {
    const store = new ConfigStore(tmpDir);
    assert.equal(store.get().audio.mode, 'continuous');
    assert.equal(store.get().audio.codec, 'flac');

    store.update({
      heos: { host: '192.168.1.99', playerPid: 12345, playerName: 'Denon X2600H' },
      audio: { mode: 'standard', codec: 'mp3' },
    });

    const reloaded = new ConfigStore(tmpDir);
    assert.equal(reloaded.get().heos.host, '192.168.1.99');
    assert.equal(reloaded.get().heos.playerPid, 12345);
    assert.equal(reloaded.get().audio.mode, 'standard');
    assert.equal(reloaded.get().audio.codec, 'mp3');

    assert.equal(reloaded.hasCookies(), false);
    reloaded.saveCookies('# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tabc\n');
    assert.equal(reloaded.hasCookies(), true);
    reloaded.deleteCookies();
    assert.equal(reloaded.hasCookies(), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseHeosMessageParams parses key=value pairs', () => {
  const parsed = parseHeosMessageParams('pid=12345&level=42&mute=off');
  assert.deepEqual(parsed, { pid: '12345', level: '42', mute: 'off' });
});

test('HeosClient handles \\r\\n JSON framing, command-under-process, and change events', async () => {
  const logger = new AppLogger('error');
  const receivedCommands: string[] = [];

  const server = net.createServer((socket) => {
    let buf = '';
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf-8');
      let idx = buf.indexOf('\r\n');
      while (idx !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        receivedCommands.push(line);

        if (line.startsWith('heos://system/register_for_change_events')) {
          socket.write(
            JSON.stringify({
              heos: { command: 'system/register_for_change_events', result: 'success', message: 'enable=on' },
            }) + '\r\n',
          );
        } else if (line.startsWith('heos://player/get_players')) {
          // Simulate HEOS "command under process" followed by actual payload
          socket.write(
            JSON.stringify({
              heos: { command: 'player/get_players', result: 'success', message: 'command under process' },
            }) + '\r\n',
          );
          socket.write(
            JSON.stringify({
              heos: { command: 'player/get_players', result: 'success', message: '' },
              payload: [
                {
                  name: 'Denon AVR-X2600H',
                  pid: -123456,
                  model: 'AVR-X2600H',
                  version: '3.0.0',
                  ip: '127.0.0.1',
                },
              ],
            }) + '\r\n',
          );
        } else if (line.startsWith('heos://player/set_volume')) {
          socket.write(
            JSON.stringify({
              heos: { command: 'player/set_volume', result: 'success', message: 'pid=-123456&level=55' },
            }) + '\r\n',
          );
          // Emit unsolicited volume change event
          socket.write(
            JSON.stringify({
              heos: { command: 'event/player_volume_changed', message: 'pid=-123456&level=55.0&mute=off' },
            }) + '\r\n',
          );
        }
        idx = buf.indexOf('\r\n');
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as net.AddressInfo;

  const client = new HeosClient(logger);
  const volumeEvents: Array<{ pid: number; level: number; muted: boolean }> = [];
  client.on('volumeChanged', (ev) => volumeEvents.push(ev));

  try {
    await client.connect('127.0.0.1', addr.port);
    const players = await client.getPlayers();
    assert.equal(players.length, 1);
    assert.equal(players[0].name, 'Denon AVR-X2600H');
    assert.equal(players[0].pid, -123456);

    await client.setVolume(-123456, 55);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(volumeEvents.length, 1);
    assert.deepEqual(volumeEvents[0], { pid: -123456, level: 55, muted: false });
  } finally {
    client.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
