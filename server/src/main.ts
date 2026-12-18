import { buildApp } from './app.js';
import { config } from './config.js';
import { logger } from './lib/logger.js';

const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
logger.info('api.started', { port: config.port, aiProvider: config.ai.provider, clamav: !!config.clamav, ocr: !!config.tesseractBin });
