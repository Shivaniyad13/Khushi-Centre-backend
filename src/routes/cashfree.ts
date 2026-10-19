import { Router, type Request, type Response } from "express";
import { cashfree } from "../lib/cashfree.js";
import { prisma } from "../lib/prisma.js";

const router = Router();
const defaultFrontendUrl = "https://khushicentre.in";

function getHttpsBaseUrl(value?: string): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname === "localhost" ||
      url.hostname.endsWith(".localhost") ||
      url.hostname === "[::1]" ||
      url.hostname.startsWith("127.")
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "response" in err) {
    const response = err.response;
    if (response && typeof response === "object" && "data" in response) {
      const data = response.data;
      if (data && typeof data === "object" && "message" in data) {
        const message = data.message;
        if (typeof message === "string" && message.trim()) return message;
      }
    }
  }

  return err instanceof Error ? err.message : fallback;
}

function phone10(p?: string | null): string {
  const digits = (p || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return "9999999999";
}

router.post("/create-order", async (req: Request, res: Response) => {
  try {
    if (!process.env.CASHFREE_APP_ID || !process.env.CASHFREE_SECRET_KEY) {
      res.status(503).json({ error: "Cashfree payment is not configured on the server." });
      return;
    }

    const { name, email, phone, amount, campaign, message } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      amount?: number | string;
      campaign?: string;
      message?: string;
    };

    if (!name || !name.trim()) {
      res.status(400).json({ error: "Name is required" });
      return;
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 1) {
      res.status(400).json({ error: "Amount must be at least ₹1" });
      return;
    }

    const orderId = `KC_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const customerId = `CUST_${Date.now()}`;
    const configuredFrontendUrl =
      process.env.FRONTEND_URL || process.env.CLIENT_URL;
    const frontendUrl = getHttpsBaseUrl(configuredFrontendUrl);
    const returnBaseUrl = frontendUrl || defaultFrontendUrl;
    if (!frontendUrl) {
      console.warn(
        `FRONTEND_URL must be HTTPS for Cashfree callbacks. Using ${defaultFrontendUrl} instead.`
      );
    }
    const apiUrl = getHttpsBaseUrl(process.env.API_URL);
    const isSandbox = process.env.CASHFREE_SANDBOX === "true";

    const orderReq = {
      order_id: orderId,
      order_amount: numAmount,
      order_currency: "INR",
      customer_details: {
        customer_id: customerId,
        customer_name: name.trim(),
        customer_email: email?.trim() || "noreply@khushicentre.in",
        customer_phone: phone10(phone),
      },
      order_meta: {
        return_url: `${returnBaseUrl}/donate/thank-you?order_id={order_id}`,
        ...(apiUrl
          ? { notify_url: `${apiUrl}/api/cashfree/webhook` }
          : {}),
      },
      order_note: campaign ? `Campaign: ${campaign}` : "Donation",
    };

    // ✅ SDK v6 signature: PGCreateOrder(orderReq) — api version nahi dena
    const cfRes = await cashfree.PGCreateOrder(orderReq);
    const data = cfRes.data as {
      order_id?: string;
      payment_session_id?: string;
    };

    if (!data?.payment_session_id) {
      res.status(500).json({ error: "Cashfree did not return session id" });
      return;
    }

    await prisma.donation.create({
      data: {
        donorName: name.trim(),
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        amount: numAmount,
        currency: "INR",
        purpose: campaign || null,
        campaign: campaign || null,
        message: message?.trim() || null,
        paymentId: orderId,
        status: "pending",
      },
    });

    res.json({
      order_id: orderId,
      payment_session_id: data.payment_session_id,
      mode: isSandbox ? "sandbox" : "production",
    });
  } catch (err) {
    console.error(
      "Cashfree create-order error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    const msg = getErrorMessage(err, "Failed to create order");
    res.status(500).json({ error: msg });
  }
});

router.post("/verify", async (req: Request, res: Response) => {
  try {
    if (!process.env.CASHFREE_APP_ID || !process.env.CASHFREE_SECRET_KEY) {
      res.status(503).json({ error: "Cashfree payment is not configured on the server." });
      return;
    }

    const { order_id } = req.body as { order_id?: string };
    if (!order_id) {
      res.status(400).json({ error: "order_id is required" });
      return;
    }

    // ✅ SDK v6: PGFetchOrder(orderId) — api version nahi dena
    const cfRes = await cashfree.PGFetchOrder(order_id);
    const data = cfRes.data as {
      order_id?: string;
      order_status?: string;
    };

    const status = (data?.order_status || "").toUpperCase();
    let dbStatus = "pending";
    if (status === "PAID") dbStatus = "success";
    else if (status === "EXPIRED" || status === "TERMINATED") dbStatus = "failed";

    const existing = await prisma.donation.findFirst({
      where: { paymentId: order_id },
    });

    if (existing) {
      await prisma.donation.update({
        where: { id: existing.id },
        data: { status: dbStatus },
      });
    }

    res.json({
      success: dbStatus === "success",
      order_status: status,
      donation_id: existing?.id || null,
    });
  } catch (err) {
    console.error("Cashfree verify error:", err);
    const msg = getErrorMessage(err, "Verification failed");
    res.status(500).json({ error: msg });
  }
});

router.post("/webhook", async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      data?: {
        order?: { order_id?: string };
        payment?: { payment_status?: string };
      };
    };
    const orderId = body?.data?.order?.order_id;
    const paymentStatus = body?.data?.payment?.payment_status;

    if (!orderId) {
      res.status(200).json({ ok: true });
      return;
    }

    let dbStatus = "pending";
    if (paymentStatus === "SUCCESS") dbStatus = "success";
    else if (paymentStatus === "FAILED" || paymentStatus === "USER_DROPPED") dbStatus = "failed";

    const existing = await prisma.donation.findFirst({ where: { paymentId: orderId } });
    if (existing) {
      await prisma.donation.update({
        where: { id: existing.id },
        data: { status: dbStatus },
      });
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Cashfree webhook error:", err);
    res.status(200).json({ ok: true });
  }
});

export default router;