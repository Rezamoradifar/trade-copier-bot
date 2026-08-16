/**
 * `bot.launch()` doesn't resolve until the bot stops (it awaits the whole polling
 * lifecycle), so `bot.botInfo` can't be relied on as "ready by startup" the way you'd
 * expect - it's set internally before polling starts, but nothing awaits that moment.
 * Fetching `getMe()` once, explicitly, before calling launch() avoids depending on that
 * internal timing.
 */
let cachedUsername: string | undefined;

export function setBotUsername(username: string) {
  cachedUsername = username;
}

export function getBotUsername(): string {
  if (!cachedUsername) throw new Error("Bot username not set yet - call setBotUsername() before use.");
  return cachedUsername;
}
