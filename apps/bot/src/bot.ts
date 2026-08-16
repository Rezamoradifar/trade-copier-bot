import { Telegraf } from "telegraf";

import { env } from "./env";
import { registerStartCommand } from "./commands/start";
import { registerStatusCommand } from "./commands/status";
import { registerMystatsCommand } from "./commands/mystats";
import { registerSupportCommand } from "./commands/support";
import { registerAdminCommands } from "./commands/admin";

export function buildBot() {
  const bot = new Telegraf(env.botToken);

  registerStartCommand(bot);
  registerStatusCommand(bot);
  registerMystatsCommand(bot);
  registerSupportCommand(bot);
  registerAdminCommands(bot);

  bot.catch((err, ctx) => {
    console.error(`[bot] unhandled error for update ${ctx.updateType}`, err);
  });

  return bot;
}
