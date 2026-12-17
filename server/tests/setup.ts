import { afterAll, afterEach, beforeAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

// Tests never touch the real database, Zernio or LinkedIn.
process.env.JWT_SECRET = "test-jwt-secret";
process.env.TOKEN_ENCRYPTION_KEY = "0".repeat(64);
process.env.ZERNIO_API_KEY = "test-zernio-key";

let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
