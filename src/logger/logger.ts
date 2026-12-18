import { EventEmitter } from 'events';
import type { Logger as YtLogger, LogLevel as YtLogLevel } from 'yt-cast-receiver';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  id: number;
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function parseLogLevel(input?: string): LogLevel {
  const normalized = (input ?? '').toLowerCase();
  if (normalized === 'debug' || normalized === 'info' || normalized === 'warn' || normalized === 'error') {
    return normalized;
  }
  return 'info';
}

export class AppLogger extends EventEmitter {
  private level: LogLevel;
  private entries: LogEntry[] = [];
  private nextId = 1;
  private readonly maxEntries: number;

  constructor(initialLevel?: string, maxEntries = 500) {
    super();
    this.level = parseLogLevel(initialLevel ?? process.env.LOG_LEVEL);
    this.maxEntries = maxEntries;
  }

  getLevel(): LogLevel {
    return this.level;
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  getEntries(limit = 300): LogEntry[] {
    if (limit <= 0 || limit >= this.entries.length) {
      return [...this.entries];
    }
    return this.entries.slice(-limit);
  }

  clear(): void {
    this.entries = [];
  }

  log(level: LogLevel, scope: string, ...args: unknown[]): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[this.level]) {
      return;
    }

    const message = args
      .map((arg) => {
        if (typeof arg === 'string') return arg;
        if (arg instanceof Error) return arg.stack ?? arg.message;
        try {
          return JSON.stringify(arg);
        } catch {
          return String(arg);
        }
      })
      .join(' ');

    const entry: LogEntry = {
      id: this.nextId++,
      timestamp: new Date().toISOString(),
      level,
      scope,
      message,
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }

    const prefix = `[${entry.timestamp}] [${level.toUpperCase().padEnd(5)}] [${scope}]`;
    if (level === 'error') {
      console.error(prefix, message);
    } else if (level === 'warn') {
      console.warn(prefix, message);
    } else {
      console.log(prefix, message);
    }

    this.emit('log', entry);
  }

  debug(scope: string, ...args: unknown[]): void {
    this.log('debug', scope, ...args);
  }

  info(scope: string, ...args: unknown[]): void {
    this.log('info', scope, ...args);
  }

  warn(scope: string, ...args: unknown[]): void {
    this.log('warn', scope, ...args);
  }

  error(scope: string, ...args: unknown[]): void {
    this.log('error', scope, ...args);
  }

  createYtCastLogger(): YtLogger {
    let castLevel: YtLogLevel = this.level;
    const shouldLog = (lvl: LogLevel): boolean => {
      if (castLevel === 'none') return false;
      return LEVEL_WEIGHT[lvl] >= LEVEL_WEIGHT[castLevel as LogLevel];
    };
    return {
      debug: (...msg: unknown[]) => {
        if (shouldLog('debug')) this.debug('Cast', ...msg);
      },
      info: (...msg: unknown[]) => {
        if (shouldLog('info')) this.info('Cast', ...msg);
      },
      warn: (...msg: unknown[]) => {
        if (shouldLog('warn')) this.warn('Cast', ...msg);
      },
      error: (...msg: unknown[]) => {
        if (shouldLog('error')) this.error('Cast', ...msg);
      },
      setLevel: (value: YtLogLevel) => {
        castLevel = value;
      },
    };
  }
}
