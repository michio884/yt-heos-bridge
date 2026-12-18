import net from 'net';
import { EventEmitter } from 'events';
import type { AppLogger } from '../logger/logger.js';
import type {
  HeosConnectionStatus,
  HeosMessageEnvelope,
  HeosPlayer,
  HeosPlayState,
  HeosStateEvent,
  HeosVolumeState,
} from './types.js';

interface PendingCommand {
  commandKey: string;
  resolve: (msg: HeosMessageEnvelope) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export function parseHeosMessageParams(message?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!message) return result;
  for (const part of message.split('&')) {
    const eq = part.indexOf('=');
    if (eq === -1) {
      if (part.trim()) result[part.trim()] = '';
      continue;
    }
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    result[k] = v;
  }
  return result;
}

export class HeosClient extends EventEmitter {
  private readonly logger: AppLogger;
  private host = '';
  private port = 1255;
  private socket: net.Socket | null = null;
  private buffer = '';
  private status: HeosConnectionStatus = 'disconnected';
  private lastError: string | null = null;
  private shouldReconnect = false;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private pending: PendingCommand[] = [];

  constructor(logger: AppLogger) {
    super();
    this.logger = logger;
  }

  getStatus(): { status: HeosConnectionStatus; host: string; port: number; lastError: string | null } {
    return {
      status: this.status,
      host: this.host,
      port: this.port,
      lastError: this.lastError,
    };
  }

  isConnected(): boolean {
    return this.status === 'connected' && this.socket !== null && !this.socket.destroyed;
  }

  async connect(host: string, port = 1255): Promise<void> {
    const trimmed = host.trim();
    if (!trimmed) {
      this.disconnect();
      return;
    }

    this.disconnect();
    this.host = trimmed;
    this.port = port;
    this.shouldReconnect = true;
    this.reconnectAttempts = 0;
    await this.openSocket();
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.clearTimers();
    this.rejectAllPending(new Error('HEOS-Verbindung getrennt'));
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.destroy();
      this.socket = null;
    }
    this.buffer = '';
    this.setStatus('disconnected', null);
  }

  private setStatus(status: HeosConnectionStatus, error: string | null): void {
    const changed = this.status !== status || this.lastError !== error;
    this.status = status;
    this.lastError = error;
    if (changed) {
      this.emit('status', this.getStatus());
    }
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private rejectAllPending(err: Error): void {
    while (this.pending.length > 0) {
      const item = this.pending.shift()!;
      clearTimeout(item.timer);
      item.reject(err);
    }
  }

  private openSocket(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.host) {
        resolve();
        return;
      }

      this.clearTimers();
      this.setStatus('connecting', null);
      this.logger.info('HEOS', `Verbinde zu HEOS-Receiver ${this.host}:${this.port}...`);

      const socket = new net.Socket();
      this.socket = socket;
      socket.setKeepAlive(true, 15000);
      socket.setNoDelay(true);

      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      const connectTimeout = setTimeout(() => {
        if (this.status === 'connecting') {
          this.logger.warn('HEOS', `Verbindungs-Timeout zu ${this.host}:${this.port}`);
          socket.destroy(new Error('Verbindungs-Timeout'));
        }
      }, 6000);

      socket.on('connect', () => {
        clearTimeout(connectTimeout);
        this.reconnectAttempts = 0;
        this.setStatus('connected', null);
        this.logger.info('HEOS', `Verbunden mit ${this.host}:${this.port}`);
        this.startHeartbeat();
        void this.registerChangeEvents();
        this.emit('connected');
        done();
      });

      socket.on('data', (chunk) => {
        this.handleData(chunk.toString('utf-8'));
      });

      socket.on('error', (err) => {
        clearTimeout(connectTimeout);
        this.logger.warn('HEOS', `TCP-Fehler (${this.host}:${this.port}): ${err.message}`);
        this.setStatus('error', err.message);
        done();
      });

      socket.on('close', () => {
        clearTimeout(connectTimeout);
        this.clearTimers();
        this.rejectAllPending(new Error('HEOS TCP-Verbindung geschlossen'));
        if (this.socket === socket) {
          this.socket = null;
        }
        if (this.shouldReconnect) {
          if (this.status !== 'error') {
            this.setStatus('disconnected', 'Verbindung getrennt');
          }
          this.scheduleReconnect();
        } else {
          this.setStatus('disconnected', null);
        }
        done();
      });

      socket.connect(this.port, this.host);
    });
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect || !this.host || this.reconnectTimer) {
      return;
    }
    this.reconnectAttempts += 1;
    const delayMs = Math.min(2000 * Math.pow(1.5, this.reconnectAttempts - 1), 15000);
    this.logger.info('HEOS', `Erneuter Verbindungsversuch in ${Math.round(delayMs / 1000)}s...`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.openSocket();
    }, delayMs);
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = setInterval(() => {
      if (!this.isConnected()) return;
      this.sendCommand('system/heart_beat').catch((err) => {
        this.logger.warn('HEOS', `Heartbeat fehlgeschlagen: ${(err as Error).message}`);
        this.socket?.destroy();
      });
    }, 30000);
  }

  private async registerChangeEvents(): Promise<void> {
    try {
      await this.sendCommand('system/register_for_change_events', { enable: 'on' });
      this.logger.debug('HEOS', 'HEOS Change-Events aktiviert');
    } catch (err) {
      this.logger.warn('HEOS', `Change-Events konnten nicht aktiviert werden: ${(err as Error).message}`);
    }
  }

  private handleData(data: string): void {
    this.buffer += data;
    let newlineIndex = this.buffer.indexOf('\r\n');
    while (newlineIndex !== -1) {
      const line = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 2);
      if (line.length > 0) {
        this.processLine(line);
      }
      newlineIndex = this.buffer.indexOf('\r\n');
    }
  }

  private processLine(line: string): void {
    let parsed: HeosMessageEnvelope;
    try {
      parsed = JSON.parse(line) as HeosMessageEnvelope;
    } catch {
      this.logger.debug('HEOS', `Nicht-JSON-Zeile ignoriert: ${line}`);
      return;
    }

    if (!parsed?.heos?.command) {
      return;
    }

    const command = parsed.heos.command;
    const message = parsed.heos.message ?? '';

    this.logger.debug('HEOS', `← ${command} [${parsed.heos.result ?? 'event'}] ${message}`);

    // Handle unsolicited HEOS events
    if (command.startsWith('event/')) {
      this.handleEvent(command, message);
      return;
    }

    // Ignore intermediate "command under process" responses
    if (message.includes('command under process')) {
      return;
    }

    // Match against pending request
    const idx = this.pending.findIndex((item) => item.commandKey === command);
    if (idx !== -1) {
      const [item] = this.pending.splice(idx, 1);
      clearTimeout(item.timer);
      if (parsed.heos.result === 'fail') {
        item.reject(new Error(`HEOS-Befehl ${command} fehlgeschlagen: ${message}`));
      } else {
        item.resolve(parsed);
      }
    }
  }

  private handleEvent(command: string, message: string): void {
    const params = parseHeosMessageParams(message);
    if (command === 'event/player_volume_changed') {
      const pid = Number.parseInt(params.pid ?? '', 10);
      const level = Number.parseFloat(params.level ?? '');
      const muted = params.mute === 'on';
      if (Number.isFinite(pid) && Number.isFinite(level)) {
        const event: HeosVolumeState = { pid, level: Math.round(level), muted };
        this.emit('volumeChanged', event);
      }
    } else if (command === 'event/player_state_changed') {
      const pid = Number.parseInt(params.pid ?? '', 10);
      const state = params.state as HeosPlayState;
      if (Number.isFinite(pid) && (state === 'play' || state === 'pause' || state === 'stop')) {
        const event: HeosStateEvent = { pid, state };
        this.emit('stateChanged', event);
      }
    } else if (command === 'event/players_changed') {
      this.emit('playersChanged');
    }
  }

  sendCommand(
    command: string,
    params?: Record<string, string | number>,
    timeoutMs = 8000,
  ): Promise<HeosMessageEnvelope> {
    if (!this.isConnected() || !this.socket) {
      return Promise.reject(new Error('Nicht mit HEOS-Receiver verbunden'));
    }

    let query = '';
    if (params && Object.keys(params).length > 0) {
      query =
        '?' +
        Object.entries(params)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join('&');
    }

    const fullLine = `heos://${command}${query}\r\n`;
    this.logger.debug('HEOS', `→ heos://${command}${query}`);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.pending.findIndex((p) => p.timer === timer);
        if (idx !== -1) this.pending.splice(idx, 1);
        reject(new Error(`HEOS-Befehl ${command} Zeitüberschreitung`));
      }, timeoutMs);

      this.pending.push({
        commandKey: command,
        resolve,
        reject,
        timer,
      });

      this.socket!.write(fullLine, (err) => {
        if (err) {
          clearTimeout(timer);
          const idx = this.pending.findIndex((p) => p.timer === timer);
          if (idx !== -1) this.pending.splice(idx, 1);
          reject(err);
        }
      });
    });
  }

  async getPlayers(): Promise<HeosPlayer[]> {
    const res = await this.sendCommand('player/get_players');
    if (Array.isArray(res.payload)) {
      return res.payload as HeosPlayer[];
    }
    return [];
  }

  async playStream(pid: number, url: string): Promise<void> {
    this.logger.info('HEOS', `Starte Stream auf Player ${pid}: ${url}`);
    await this.sendCommand('browse/play_stream', { pid, url });
  }

  async setPlayState(pid: number, state: HeosPlayState): Promise<void> {
    this.logger.debug('HEOS', `Setze Play-State für ${pid}: ${state}`);
    await this.sendCommand('player/set_play_state', { pid, state });
  }

  async getPlayState(pid: number): Promise<HeosPlayState> {
    const res = await this.sendCommand('player/get_play_state', { pid });
    const params = parseHeosMessageParams(res.heos.message);
    const state = params.state;
    if (state === 'play' || state === 'pause' || state === 'stop') {
      return state;
    }
    return 'stop';
  }

  async setVolume(pid: number, level: number): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(level)));
    await this.sendCommand('player/set_volume', { pid, level: clamped });
  }

  async getVolume(pid: number): Promise<number> {
    const res = await this.sendCommand('player/get_volume', { pid });
    const params = parseHeosMessageParams(res.heos.message);
    const level = Number.parseInt(params.level ?? '0', 10);
    return Number.isFinite(level) ? level : 0;
  }

  async setMute(pid: number, muted: boolean): Promise<void> {
    await this.sendCommand('player/set_mute', { pid, state: muted ? 'on' : 'off' });
  }

  async getMute(pid: number): Promise<boolean> {
    const res = await this.sendCommand('player/get_mute', { pid });
    const params = parseHeosMessageParams(res.heos.message);
    return params.state === 'on';
  }
}
