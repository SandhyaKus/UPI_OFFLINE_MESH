import mongoose from 'mongoose';
import { env } from './env.js';
import Account from '../models/Account.js';
import Transaction from '../models/Transaction.js';

export async function connectDb(uri = env.mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  // Make sure the unique indexes exist BEFORE we accept traffic. The unique
  // index on Transaction.packetHash is the database-level idempotency guard.
  await Promise.all([Account.init(), Transaction.init()]);
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
