import Fastify from "fastify";

import { healthRoutes } from "./routes/health";
import { signalsRoutes } from "./routes/signals";

/** Builds (but does not start) the Fastify app, so tests can inject requests directly. */
export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(healthRoutes);
  app.register(signalsRoutes);

  return app;
}
