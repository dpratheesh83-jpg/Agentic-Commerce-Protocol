import { createApp } from './app.js';
import { config } from './config.js';
import { CommerceStore } from './store.js';

const store = new CommerceStore();
const app = createApp(store);

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Acme API listening on http://0.0.0.0:${config.port}`);
  console.log('Payments are simulated; no external credentials are required.');
});

function shutdown(signal: string) {
  console.log(`Received ${signal}; closing API server`);
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
