import 'dotenv/config';

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const env = {
  port: num(process.env.PORT, 8080),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/upimesh',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  packetTtl: num(process.env.PACKET_TTL, 5),
  maxPacketAgeMs: num(process.env.MAX_PACKET_AGE_HOURS, 24) * 60 * 60 * 1000,
  clockSkewMs: 5 * 60 * 1000,
};
