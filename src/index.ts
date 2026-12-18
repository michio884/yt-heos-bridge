import { BridgeController } from './bridge/bridgeController.js';
import { ConfigStore } from './config/configStore.js';
import { AppLogger } from './logger/logger.js';
import { createHttpServer } from './server/httpServer.js';

async function main(): Promise<void> {
  const configStore = new ConfigStore();
  const initialConfig = configStore.get();
  const logger = new AppLogger(initialConfig.logging.level);

  logger.info('Bridge', 'Starte ytm-heos-bridge...');
  logger.info('Bridge', `Datenverzeichnis: ${configStore.getDataDir()}`);

  const bridge = new BridgeController(configStore, logger);
  const httpHandle = createHttpServer(bridge);

  await bridge.start();

  let shuttingDown = false;
  const handleShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Bridge', `Signal ${signal} empfangen — sauberes Herunterfahren...`);

    const forceTimer = setTimeout(() => {
      logger.warn('Bridge', 'Herunterfahren hat zu lange gedauert — erzwinge Beendigung.');
      process.exit(1);
    }, 8000);
    forceTimer.unref();

    try {
      await bridge.shutdown();
      await httpHandle.close();
    } finally {
      clearTimeout(forceTimer);
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => void handleShutdown('SIGTERM'));
  process.on('SIGINT', () => void handleShutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fataler Fehler beim Start von ytm-heos-bridge:', err);
  process.exit(1);
});
