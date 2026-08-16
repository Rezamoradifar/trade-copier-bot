import { Telegraf } from "telegraf";

import { env } from "./env";
import { registerStartCommand } from "./commands/start";
import { registerStatusCommand } from "./commands/status";
import { registerMystatsCommand } from "./commands/mystats";
import { registerSupportCommand } from "./commands/support";
import { registerAdminCommands } from "./commands/admin";
import { registerReferralCommands } from "./commands/referral";
import { registerShopCommands } from "./commands/shop";
import { registerAdminShopCommands } from "./commands/adminShop";
import { registerContentCommand } from "./commands/content";
import { registerAdminUtilCommands } from "./commands/adminUtils";

export function buildBot() {
  const bot = new Telegraf(env.botToken);

  registerAdminUtilCommands(bot);
  registerStartCommand(bot);
  registerStatusCommand(bot);
  registerMystatsCommand(bot);
  registerSupportCommand(bot);
  registerAdminCommands(bot);
  registerReferralCommands(bot);
  registerShopCommands(bot);
  registerAdminShopCommands(bot);
  registerContentCommand(bot);

  bot.catch((err, ctx) => {
    console.error(`[bot] unhandled error for update ${ctx.updateType}`, err);
  });

  return bot;
}
