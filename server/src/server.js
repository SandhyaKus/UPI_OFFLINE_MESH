import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';
import { startIdempotencyEviction } from './services/idempotencyService.js';
import { seedAccounts } from './services/demoService.js';

async function main() {
  await connectDb();
  await seedAccounts();
  startIdempotencyEviction();

  createApp().listen(env.port, () => {
    console.log(`UpiMeshApplication started: http://localhost:${env.port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err.message);
  console.error('Is MongoDB running and is MONGO_URI correct?');
  process.exit(1);
});
