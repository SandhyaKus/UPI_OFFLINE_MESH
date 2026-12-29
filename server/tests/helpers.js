import { connectDb, disconnectDb } from '../src/config/db.js';
import Account from '../src/models/Account.js';
import Transaction from '../src/models/Transaction.js';
import { resetAccounts } from '../src/services/demoService.js';
import { idempotencyService } from '../src/services/idempotencyService.js';

export const TEST_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/upimesh_test';

export async function setupDb() {
  await connectDb(TEST_URI);
}
export async function cleanDb() {
  await Promise.all([Account.deleteMany({}), Transaction.deleteMany({})]);
  await resetAccounts();
  idempotencyService.clear();
}
export async function teardownDb() {
  await Promise.all([Account.deleteMany({}), Transaction.deleteMany({})]);
  await disconnectDb();
}
export const balanceOf = async (vpa) => (await Account.findOne({ vpa })).balancePaise / 100;
