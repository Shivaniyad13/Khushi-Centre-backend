export interface Donation {
  id: string;
  donorName: string;
  email: string;
  phone?: string;
  amount: number;
  currency: string;
  purpose?: string;
  paymentId?: string;
  status: "pending" | "success" | "failed";
  createdAt: string;
}
