/**
 * Structured logger with OpenTelemetry trace correlation and real metrics.
 *
 * - `format: 'json'` (default in production) emits one JSON object per line —
 *   ready for Loki / CloudWatch / Datadog — including `trace_id` / `span_id`
 *   of the active span, so logs and traces link up.
 * - `format: 'pretty'` (default elsewhere) prints `[scope] message context`.
 * - `metric()` records to an OTel histogram (a no-op until the SDK starts).
 */
import { metrics, trace } from '@opentelemetry/api';

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';

export type LogEntry = {
  level: LogLevel;
  scope: string;
  message: string;
  timestamp: number;
  context?: Record<string, unknown>;
};

export type Metric = {
  name: string;
  value: number;
  unit?: string;
  tags?: Record<string, string>;
  timestamp: number;
};

export type LoggerOptions = {
  /** Minimum level to emit. Default `LOG_LEVEL` or `info` (`debug` outside production). */
  level?: LogLevel;
  /** Output format. Default `json` in production, `pretty` otherwise. */
  format?: 'json' | 'pretty';
  /** Static fields merged into every JSON line (service, region, version…). */
  base?: Record<string, unknown>;
};

export interface Logger {
  log(entry: Omit<LogEntry, 'scope'> & { scope?: string }): void;
  metric(metric: Metric): void;
  trace(message: string, context?: Record<string, unknown>): void;
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
  /** A logger whose JSON lines carry extra fields (e.g. a request id). */
  child(fields: Record<string, unknown>): Logger;
}

const LEVELS: Record<LogLevel, number> = { trace: 10, debug: 20, info: 30, warn: 40, error: 50 };

function serializeError(value: unknown): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
      cause: serializeError(value.cause),
    };
  }
  return value;
}

export function createLogger(scope: string, options: LoggerOptions = {}): Logger {
  const production = process.env.NODE_ENV === 'production';
  const envLevel = process.env.LOG_LEVEL as LogLevel | undefined;
  const min =
    LEVELS[
      options.level ?? (envLevel && envLevel in LEVELS ? envLevel : production ? 'info' : 'debug')
    ];
  const format = options.format ?? (production ? 'json' : 'pretty');
  const base = options.base ?? {};
  const meter = metrics.getMeter(`substrate.${scope}`);
  const histograms = new Map<string, ReturnType<typeof meter.createHistogram>>();

  const emit = (entry: LogEntry, fields: Record<string, unknown>) => {
    if (LEVELS[entry.level] < min) return;
    const sink =
      entry.level === 'error'
        ? console.error
        : entry.level === 'warn'
          ? console.warn
          : console.info;

    if (format === 'pretty') {
      sink(`[${scope}]`, entry.message, entry.context ?? '');
      return;
    }

    const span = trace.getActiveSpan()?.spanContext();
    const context = entry.context
      ? Object.fromEntries(Object.entries(entry.context).map(([k, v]) => [k, serializeError(v)]))
      : undefined;
    sink(
      JSON.stringify({
        time: new Date(entry.timestamp).toISOString(),
        level: entry.level,
        scope,
        msg: entry.message,
        ...base,
        ...fields,
        ...(span ? { trace_id: span.traceId, span_id: span.spanId } : {}),
        ...context,
      }),
    );
  };

  const make = (fields: Record<string, unknown>): Logger => {
    const at = (level: LogLevel) => (message: string, context?: Record<string, unknown>) =>
      emit(
        { level, scope, message, timestamp: Date.now(), ...(context ? { context } : {}) },
        fields,
      );
    return {
      log: (e) => emit({ ...e, scope }, fields),
      metric: (m) => {
        let histogram = histograms.get(m.name);
        if (!histogram) {
          histogram = meter.createHistogram(m.name, m.unit ? { unit: m.unit } : {});
          histograms.set(m.name, histogram);
        }
        histogram.record(m.value, m.tags);
        if (format === 'pretty' && LEVELS.debug >= min) {
          console.debug(`[metric:${scope}]`, m.name, m.value, m.unit ?? '', m.tags ?? '');
        }
      },
      trace: at('trace'),
      debug: at('debug'),
      info: at('info'),
      warn: at('warn'),
      error: at('error'),
      child: (more) => make({ ...fields, ...more }),
    };
  };

  return make({});
}
