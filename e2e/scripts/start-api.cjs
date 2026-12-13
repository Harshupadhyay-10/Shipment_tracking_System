// Boots the real Express API against a throwaway in-memory MongoDB.
// Each Playwright web server runs its own copy on its own PORT, so every test
// suite gets an isolated database and its own rate-limiter counters.
const path = require("path");
const { MongoMemoryServer } = require("mongodb-memory-server");

(async () => {
  const mongo = await MongoMemoryServer.create();

  // Test-only values. They are set before server.js loads, so dotenv never
  // overrides them with anything from a developer's local .env file.
  process.env.MONGO_URI = mongo.getUri("gobetween_e2e");
  process.env.JWT_SECRET = "e2e-jwt-secret";
  process.env.SETUP_SECRET = "e2e-setup-secret";
  process.env.BREVO_API_KEY = "e2e-not-a-real-key";
  process.env.BREVO_SENDER_EMAIL = "noreply@example.test";
  process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5174";

  require(path.resolve(__dirname, "../../server/server.js"));

  const shutdown = async () => {
    await mongo.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
})().catch((err) => {
  console.error("Failed to start e2e API:", err);
  process.exit(1);
});
