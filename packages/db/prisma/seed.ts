import { DEFAULT_PLANS } from "@trade-copier/shared";
import { prisma } from "../src/index";

async function main() {
  for (const plan of DEFAULT_PLANS) {
    await prisma.plan.upsert({
      where: { id: plan.id },
      update: {
        name: plan.name,
        priceUsdt: plan.priceUsdt,
        durationDays: plan.durationDays,
        maxFollowerAccounts: plan.maxFollowerAccounts,
      },
      create: {
        id: plan.id,
        name: plan.name,
        priceUsdt: plan.priceUsdt,
        durationDays: plan.durationDays,
        maxFollowerAccounts: plan.maxFollowerAccounts,
      },
    });
  }
  console.log(`Seeded ${DEFAULT_PLANS.length} plans.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
