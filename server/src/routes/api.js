import { Router } from 'express';
import * as c from '../controllers/apiController.js';

// Express 4 does not catch rejected promises from async handlers on its own.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.get('/server-key', wrap(c.getServerKey));
router.get('/accounts', wrap(c.getAccounts));
router.get('/transactions', wrap(c.getTransactions));
router.get('/mesh/state', wrap(c.getMeshState));

router.post('/demo/send', wrap(c.demoSend));
router.post('/demo/reset-accounts', wrap(c.demoResetAccounts));
router.post('/mesh/gossip', wrap(c.meshGossip));
router.post('/mesh/flush', wrap(c.meshFlush));
router.post('/mesh/reset', wrap(c.meshReset));
router.post('/bridge/ingest', wrap(c.bridgeIngest));

export default router;
