import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { isAdminTelegramId } from "../lib/users";
import { formatUsd } from "../lib/format";

const USAGE =
  "استفاده:\n" +
  "/addproduct نام|توضیحات|قیمت|channel_invite|<آیدی کانال>\n" +
  "یا\n" +
  "/addproduct نام|توضیحات|قیمت|digital_content|<متن یا لینک>";

export function registerAdminShopCommands(bot: Telegraf) {
  bot.command("addproduct", async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const raw = ctx.message.text.split(" ").slice(1).join(" ").trim();
    const parts = raw.split("|").map((p) => p.trim());
    if (parts.length !== 5) {
      await ctx.reply(USAGE);
      return;
    }

    const [name, description, priceRaw, deliveryType, deliveryValue] = parts;
    const priceUsdt = Number(priceRaw);
    if (!name || !description || !Number.isFinite(priceUsdt) || priceUsdt <= 0) {
      await ctx.reply(USAGE);
      return;
    }
    if (deliveryType !== "channel_invite" && deliveryType !== "digital_content") {
      await ctx.reply(USAGE);
      return;
    }
    if (!deliveryValue) {
      await ctx.reply(USAGE);
      return;
    }

    const product = await prisma.product.create({
      data: {
        name,
        description,
        priceUsdt,
        deliveryType,
        deliveryChannelId: deliveryType === "channel_invite" ? deliveryValue : null,
        deliveryContent: deliveryType === "digital_content" ? deliveryValue : null,
      },
    });

    await ctx.reply(`محصول ساخته شد: ${product.name} (${product.id})`);
  });

  bot.command("products", async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const products = await prisma.product.findMany({ orderBy: { createdAt: "desc" } });
    if (products.length === 0) {
      await ctx.reply("هنوز محصولی ثبت نشده.");
      return;
    }

    const lines = products.map(
      (p) => `${p.active ? "✅" : "🚫"} ${p.name} — ${formatUsd(p.priceUsdt)} USDT (${p.id})`,
    );
    await ctx.reply(["محصولات:", "", ...lines].join("\n"));
  });

  bot.command("toggleproduct", async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const id = ctx.message.text.split(" ").slice(1).join(" ").trim();
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) {
      await ctx.reply("استفاده: /toggleproduct <شناسه محصول>");
      return;
    }

    const newActive = !product.active;
    await prisma.product.update({ where: { id }, data: { active: newActive } });
    await ctx.reply(`محصول ${product.name} الان ${newActive ? "فعال" : "غیرفعال"} شد.`);
  });
}
