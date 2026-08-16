import { buildApp } from "./app";
import { env } from "./env";
import { createNoopPaymentWatcher } from "./lib/paymentWatcher";

async function main() {
  const app = buildApp();
  const paymentWatcher = createNoopPaymentWatcher();

  paymentWatcher.start();
  app.addHook("onClose", async () => paymentWatcher.stop());

  await app.listen({ port: env.port, host: "0.0.0.0" });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
