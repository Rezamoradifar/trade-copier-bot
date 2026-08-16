import { buildBot } from "./bot";
import { startLicenseNotifier } from "./lib/licenseNotifier";

async function main() {
  const bot = buildBot();
  const stopNotifier = startLicenseNotifier(bot);

  process.once("SIGINT", () => {
    stopNotifier();
    bot.stop("SIGINT");
  });
  process.once("SIGTERM", () => {
    stopNotifier();
    bot.stop("SIGTERM");
  });

  // bot.launch() only resolves once the bot stops (it awaits the polling
  // lifecycle) - log before calling it, not after.
  console.log("[bot] launching...");
  await bot.launch();
  console.log("[bot] stopped");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
