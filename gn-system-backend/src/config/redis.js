const Redis = require("ioredis");

let redis;

const createRedisClient = () => {
  if (process.env.REDIS_URL) {
    redis = new Redis(process.env.REDIS_URL);
  } else {
    redis = new Redis({
      host: process.env.REDIS_HOST || "127.0.0.1",
      port: parseInt(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) {
          console.warn("Redis unavailable - queue features will be limited");
          return null; // stop retrying
        }
        return Math.min(times * 200, 2000);
      },
    });
  }

  redis.on("connect", () => console.log("Redis connected"));
  redis.on("error", (err) => {
    // Don't crash the app if Redis is unavailable
    if (err.code === "ECONNREFUSED") {
      console.warn("Redis not running - queue features disabled");
    }
  });

  return redis;
};

module.exports = createRedisClient();
