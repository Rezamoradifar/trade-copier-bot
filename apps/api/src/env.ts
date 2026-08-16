import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.API_PORT ?? 4000),
  masterApiKey: required("MASTER_API_KEY"),
  bscscanApiKey: process.env.BSCSCAN_API_KEY ?? "",
  usdtContractAddress: process.env.USDT_CONTRACT_ADDRESS ?? "",
  depositAddress: process.env.DEPOSIT_ADDRESS ?? "",
};
