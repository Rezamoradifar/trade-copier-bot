import { buildBot } from "./bot";
import { startPaymentNotifier } from "./lib/paymentNotifier";
import { setBotUsername } from "./lib/botInfo";

async function main() {
  const bot = buildBot();

  const me = await bot.telegram.getMe();
  setBotUsername(me.username);
  console.log(`[bot] connected as @${me.username}`);

  const stopNotifier = startPaymentNotifier(bot);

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
