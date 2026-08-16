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

  await bot.launch();
  console.log("[bot] launched");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
