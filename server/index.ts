import { startServer } from './app';

const port = Number(process.env.PORT ?? 8787);

startServer({ port })
  .then((server) => {
    console.log(`Hangout server listening on http://127.0.0.1:${server.port} (PORT=${port})`);
    const shutdown = () => {
      void server.close().then(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })
  .catch((error) => {
    console.error('Failed to start Hangout server', error);
    process.exit(1);
  });
