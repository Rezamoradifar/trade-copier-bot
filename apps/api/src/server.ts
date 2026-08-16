import { buildApp } from "./app";
import { env } from "./env";
import { createNoopPaymentWatcher, createBscscanPaymentWatcher } from "./lib/paymentWatcher";

async function main() {
  const app = buildApp();

  const paymentWatcher =
    env.bscscanApiKey && env.depositAddress
      ? createBscscanPaymentWatcher({
          apiKey: env.bscscanApiKey,
          usdtContractAddress: env.usdtContractAddress,
          depositAddress: env.depositAddress,
        })
      : createNoopPaymentWatcher();

  if (!env.bscscanApiKey || !env.depositAddress) {
    app.log.warn(
      "BSCSCAN_API_KEY or DEPOSIT_ADDRESS not set - payments will never auto-confirm.",
    );
  }

  paymentWatcher.start();
  app.addHook("onClose", async () => paymentWatcher.stop());

  await app.listen({ port: env.port, host: "0.0.0.0" });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
