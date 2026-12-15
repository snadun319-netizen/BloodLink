import net from 'node:net';
import { HttpError } from '../transaction';

const DEFAULT_SCAN_TIMEOUT_MS = 15000;
const DEFAULT_MAX_SCAN_BYTES = 5 * 1024 * 1024;

export interface ScanOptions {
  host?: string;
  port?: number;
  timeoutMs?: number;
  maxBytes?: number;
  required?: boolean;
}

export function isScanRequired(override?: boolean): boolean {
  if (override !== undefined) return override;
  return process.env.NODE_ENV === 'production' || process.env.CLAMAV_REQUIRED === 'true';
}

export function scannerConfig(options?: ScanOptions) {
  const host = options?.host ?? process.env.CLAMAV_HOST;
  const port = options?.port ?? Number(process.env.CLAMAV_PORT || 3310);
  const timeoutMs = options?.timeoutMs ?? Number(process.env.CLAMAV_TIMEOUT_MS || DEFAULT_SCAN_TIMEOUT_MS);
  const maxBytes = options?.maxBytes ?? Number(process.env.CLAMAV_MAX_BYTES || DEFAULT_MAX_SCAN_BYTES);
  return { host, port, timeoutMs, maxBytes, required: isScanRequired(options?.required) };
}

export function assertScannerConfigured(options?: ScanOptions): void {
  const cfg = scannerConfig(options);
  if (cfg.required && !cfg.host) {
    throw new Error('CLAMAV_HOST must be configured when malware scanning is required');
  }
  if (cfg.host && (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535)) {
    throw new Error('CLAMAV_PORT must be a valid TCP port');
  }
}

export async function pingScanner(options?: ScanOptions): Promise<{ status: 'ok' | 'disabled' | 'unavailable' }> {
  const cfg = scannerConfig(options);
  if (!cfg.host) {
    return { status: cfg.required ? 'unavailable' : 'disabled' };
  }
  if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
    return { status: 'unavailable' };
  }
  return new Promise(resolve => {
    const socket = net.createConnection({ host: cfg.host!, port: cfg.port });
    let settled = false;
    let reply = '';
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ status: ok ? 'ok' : 'unavailable' });
    };
    socket.setTimeout(Math.min(5000, cfg.timeoutMs), () => finish(false));
    socket.once('error', () => finish(false));
    socket.once('connect', () => {
      socket.write(Buffer.from('zPING\0'));
    });
    socket.on('data', chunk => {
      reply += chunk.toString('utf8');
      if (reply.length > 64) return finish(false);
      if (reply === 'PONG\0') return finish(true);
    });
    socket.once('end', () => finish(false));
  });
}

// ClamAV INSTREAM protocol. Documents never need a public URL or temporary file.
export async function scanDocument(content: Buffer, options?: ScanOptions): Promise<{ scanned: boolean }> {
  const cfg = scannerConfig(options);
  if (!Buffer.isBuffer(content) || content.length === 0) {
    throw new HttpError(400, 'A non-empty verification document is required');
  }
  if (content.length > cfg.maxBytes) {
    throw new HttpError(413, 'Document exceeds maximum malware scan size');
  }
  if (!cfg.host) {
    if (cfg.required) throw new HttpError(503, 'Document scanning is not configured');
    return { scanned: false };
  }
  if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
    throw new HttpError(503, 'Document scanning is not configured');
  }
  const timeoutMs = Number.isFinite(cfg.timeoutMs) && cfg.timeoutMs >= 50 ? cfg.timeoutMs : DEFAULT_SCAN_TIMEOUT_MS;

  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection({ host: cfg.host!, port: cfg.port });
    let result = '';
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve();
    };

    socket.setTimeout(timeoutMs, () => {
      console.error('ClamAV scan timed out');
      finish(new HttpError(503, 'Document scanning timed out'));
    });
    socket.once('error', () => {
      console.error('ClamAV scanner unavailable');
      finish(new HttpError(503, 'Document scanning is unavailable'));
    });
    socket.once('connect', () => {
      socket.write(Buffer.from('zINSTREAM\0'));
      for (let offset = 0; offset < content.length; offset += 65536) {
        const chunk = content.subarray(offset, offset + 65536);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
    socket.on('data', data => {
      result += data.toString('utf8');
      if (result.length > 4096) return finish(new HttpError(503, 'Invalid document scanner response'));
      if (!result.includes('\0')) return;
      if (/ FOUND\0/.test(result)) {
        console.warn('ClamAV rejected infected upload');
        return finish(new HttpError(400, 'The document failed malware scanning'));
      }
      if (result === 'stream: OK\0') return finish();
      console.error('ClamAV returned unexpected scan status');
      finish(new HttpError(503, 'Document scanning failed'));
    });
    socket.once('end', () => {
      if (!settled) finish(new HttpError(503, 'Incomplete document scanner response'));
    });
    socket.once('close', () => {
      if (!settled) finish(new HttpError(503, 'Document scanning connection closed'));
    });
  });

  return { scanned: true };
}
