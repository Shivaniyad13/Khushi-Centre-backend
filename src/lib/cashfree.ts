import { Cashfree, CFEnvironment } from "cashfree-pg";

const isSandbox = process.env.CASHFREE_SANDBOX === "true";

export const cashfree = new Cashfree(
  isSandbox ? CFEnvironment.SANDBOX : CFEnvironment.PRODUCTION,
  process.env.CASHFREE_APP_ID!,
  process.env.CASHFREE_SECRET_KEY!
);