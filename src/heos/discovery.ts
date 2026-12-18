import dgram from 'dgram';
import type { AppLogger } from '../logger/logger.js';
import type { HeosDiscoveredDevice } from './types.js';

const SSDP_ADDRESS = '239.255.255.250';
const SSDP_PORT = 1900;
const HEOS_ST = 'urn:schemas-denon-com:device:ACT-Denon:1';

function parseSsdpHeaders(raw: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const lines = raw.split(/\r?\n/);
  for (const line of lines.slice(1)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    headers[key] = val;
  }
  return headers;
}

function extractXmlTag(xml: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i');
  const match = xml.match(regex);
  return match ? match[1].trim() : null;
}

async function fetchDeviceInfo(location: string): Promise<{ friendlyName?: string; modelName?: string }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(location, { signal: controller.signal });
      if (!res.ok) return {};
      const xml = await res.text();
      return {
        friendlyName: extractXmlTag(xml, 'friendlyName') ?? undefined,
        modelName: extractXmlTag(xml, 'modelName') ?? undefined,
      };
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return {};
  }
}

export async function discoverHeosDevices(
  logger: AppLogger,
  timeoutMs = 3000,
): Promise<HeosDiscoveredDevice[]> {
  return new Promise((resolve) => {
    const found = new Map<string, { ip: string; location?: string; usn?: string }>();
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

    let closed = false;
    const finish = async () => {
      if (closed) return;
      closed = true;
      try {
        socket.close();
      } catch {
        // ignore
      }

      const devices: HeosDiscoveredDevice[] = await Promise.all(
        Array.from(found.values()).map(async (entry) => {
          const info = entry.location ? await fetchDeviceInfo(entry.location) : {};
          return {
            ip: entry.ip,
            friendlyName: info.friendlyName ?? `HEOS Gerät (${entry.ip})`,
            modelName: info.modelName ?? 'Denon / Marantz HEOS',
            location: entry.location,
            usn: entry.usn,
          };
        }),
      );

      logger.info('HEOS', `SSDP-Suche abgeschlossen: ${devices.length} Gerät(e) gefunden.`);
      resolve(devices);
    };

    socket.on('error', (err) => {
      logger.warn('HEOS', `SSDP-Socket-Fehler: ${err.message}`);
      void finish();
    });

    socket.on('message', (msg, rinfo) => {
      const text = msg.toString('utf-8');
      const headers = parseSsdpHeaders(text);
      const st = headers['st'] ?? '';
      const usn = headers['usn'] ?? '';
      if (!st.includes('ACT-Denon') && !usn.includes('ACT-Denon')) {
        return;
      }
      if (!found.has(rinfo.address)) {
        found.set(rinfo.address, {
          ip: rinfo.address,
          location: headers['location'],
          usn: headers['usn'],
        });
        logger.debug('HEOS', `HEOS-Gerät per SSDP entdeckt: ${rinfo.address}`);
      }
    });

    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
        const query = [
          'M-SEARCH * HTTP/1.1',
          `HOST: ${SSDP_ADDRESS}:${SSDP_PORT}`,
          'MAN: "ssdp:discover"',
          'MX: 2',
          `ST: ${HEOS_ST}`,
          '',
          '',
        ].join('\r\n');
        const payload = Buffer.from(query, 'utf-8');
        socket.send(payload, 0, payload.length, SSDP_PORT, SSDP_ADDRESS);
        // Send a second probe after 400ms to reduce UDP packet loss
        setTimeout(() => {
          if (!closed) {
            try {
              socket.send(payload, 0, payload.length, SSDP_PORT, SSDP_ADDRESS);
            } catch {
              // ignore
            }
          }
        }, 400);
      } catch (err) {
        logger.warn('HEOS', `SSDP M-SEARCH fehlgeschlagen: ${(err as Error).message}`);
      }
    });

    setTimeout(() => {
      void finish();
    }, timeoutMs);
  });
}
