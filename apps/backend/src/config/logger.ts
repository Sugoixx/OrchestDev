import { env } from './env';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

// Type for log data - can be any JSON-serializable value
// Using unknown for flexibility while maintaining type safety
type LogData = unknown;

const colors = {
  reset: '\x1b[0m',
  debug: '\x1b[36m',    // Cyan
  info: '\x1b[32m',     // Green
  warn: '\x1b[33m',     // Yellow
  error: '\x1b[31m',    // Red
};

function formatTimestamp(): string {
  return new Date().toISOString();
}

function log(level: LogLevel, message: string, data?: LogData): void {
  const timestamp = formatTimestamp();
  const color = colors[level] as string;
  const prefix = `${color}[${level.toUpperCase()}]${colors.reset}`;

  if (data) {
    // Special handling for Error objects
    if (data instanceof Error) {
      console.log(`${timestamp} ${prefix} ${message}`, {
        message: data.message,
        stack: data.stack,
        name: data.name
      });
    } else {
      console.log(`${timestamp} ${prefix} ${message}`, data);
    }
  } else {
    console.log(`${timestamp} ${prefix} ${message}`);
  }
}

export const logger = {
  debug: (message: string, data?: LogData) => {
    if (env.NODE_ENV === 'development') {
      log('debug', message, data);
    }
  },
  info: (message: string, data?: LogData) => log('info', message, data),
  warn: (message: string, data?: LogData) => log('warn', message, data),
  error: (message: string, data?: LogData) => log('error', message, data),
};

export default logger;
