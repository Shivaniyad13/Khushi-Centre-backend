import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendPartnerAlert(partner: {
  name: string;
  email?: string;
  phone?: string;
  website?: string;
  description?: string;
  logoUrl: string;
}) {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@khushicentre.in";
  const appUrl = process.env.CLIENT_URL || "http://localhost:3000";
  const apiUrl = process.env.API_URL || "http://localhost:5000";

  const html = `
    <h2>New Partnership Request</h2>
    <p><b>Name:</b> ${partner.name}</p>
    <p><b>Email:</b> ${partner.email || "-"}</p>
    <p><b>Phone:</b> ${partner.phone || "-"}</p>
    <p><b>Website:</b> ${partner.website || "-"}</p>
    <p><b>Description:</b> ${partner.description || "-"}</p>
    <p><b>Logo:</b> <a href="${apiUrl}${partner.logoUrl}">${apiUrl}${partner.logoUrl}</a></p>
    <hr />
    <p>Login to admin panel to approve/reject:</p>
    <a href="${appUrl}/admin/partners">Open Admin Panel</a>
  `;

  await transporter.sendMail({
    from: `"Khushi Centre" <${process.env.SMTP_USER}>`,
    to: adminEmail,
    subject: `New Partner Request: ${partner.name}`,
    html,
  });
}