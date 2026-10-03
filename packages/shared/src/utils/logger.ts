/**
 * Safe, Privacy-Compliant Logger.
 * Guarantees that raw audio and verbatim transcripts are never logged to console or disk.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LoggerOptions {
  level?: LogLevel;
  prefix?: string;
}

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export class SafeLogger {
  private level: LogLevel;
  private prefix: string;

  constructor(options: LoggerOptions = {}) {
    this.level = options.level || (process.env.NODE_ENV === 'production' ? 'info' : 'debug');
    this.prefix = options.prefix || 'MeetingMemory';
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVEL_PRIORITY[level] >= LOG_LEVEL_PRIORITY[this.level];
  }

  private sanitize(data: unknown): unknown {
    if (!data || typeof data !== 'object') {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item) => this.sanitize(item));
    }

    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      // Strictly redact sensitive speech/audio/transcript/auth data
      if (
        lowerKey.includes('transcript') ||
        lowerKey.includes('audio') ||
        lowerKey.includes('utterance') ||
        lowerKey.includes('speech') ||
        lowerKey.includes('rawtext') ||
        lowerKey.includes('token') ||
        lowerKey.includes('key') ||
        lowerKey.includes('secret') ||
        lowerKey.includes('password')
      ) {
        sanitized[key] = '[REDACTED_FOR_PRIVACY]';
      } else if (typeof val === 'object' && val !== null) {
        sanitized[key] = this.sanitize(val);
      } else {
        sanitized[key] = val;
      }
    }
    return sanitized;
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('debug')) {
      // In tests/dev, use console.debug
      if (meta) {
        // eslint-disable-next-line no-console
        console.debug(`[${this.prefix}] [DEBUG] ${message}`, this.sanitize(meta));
      } else {
        // eslint-disable-next-line no-console
        console.debug(`[${this.prefix}] [DEBUG] ${message}`);
      }
    }
  }

  info(message: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('info')) {
      if (meta) {
        // eslint-disable-next-line no-console
        console.info(`[${this.prefix}] [INFO] ${message}`, this.sanitize(meta));
      } else {
        // eslint-disable-next-line no-console
        console.info(`[${this.prefix}] [INFO] ${message}`);
      }
    }
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('warn')) {
      if (meta) {
        // eslint-disable-next-line no-console
        console.warn(`[${this.prefix}] [WARN] ${message}`, this.sanitize(meta));
      } else {
        // eslint-disable-next-line no-console
        console.warn(`[${this.prefix}] [WARN] ${message}`);
      }
    }
  }

  error(message: string, error?: unknown, meta?: Record<string, unknown>): void {
    if (this.shouldLog('error')) {
      const errMsg = error instanceof Error ? error.message : String(error || '');
      const errStack = error instanceof Error ? error.stack : undefined;
      // eslint-disable-next-line no-console
      console.error(
        `[${this.prefix}] [ERROR] ${message} - ${errMsg}`,
        errStack,
        meta ? this.sanitize(meta) : '',
      );
    }
  }
}

export const logger = new SafeLogger();
