import { Cashfree, CFEnvironment } from "cashfree-pg";

export type CashfreeMode = "sandbox" | "production";

let client: Cashfree | undefined;

export function getCashfreeMode(): CashfreeMode {
  const configuredMode = process.env.CASHFREE_ENV?.trim().toLowerCase();
  if (configuredMode === "sandbox" || configuredMode === "production") {
    return configuredMode;
  }
  if (configuredMode) {
    throw new Error("CASHFREE_ENV must be either sandbox or production.");
  }

  return process.env.CASHFREE_SANDBOX?.trim().toLowerCase() === "true"
    ? "sandbox"
    : "production";
}

export function getCashfree(): Cashfree {
  if (client) return client;

  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  if (!appId || !secretKey) {
    throw new Error("Cashfree credentials are not configured on the server.");
  }

  client = new Cashfree(
    getCashfreeMode() === "sandbox"
      ? CFEnvironment.SANDBOX
      : CFEnvironment.PRODUCTION,
    appId,
    secretKey,
  );

  return client;
}