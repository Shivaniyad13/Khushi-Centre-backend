import nodemailer from "nodemailer";

const smtpConfigured = Boolean(
  process.env.SMTP_HOST &&
  process.env.SMTP_USER &&
  process.env.SMTP_PASS
);

const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : nodemailer.createTransport({ jsonTransport: true });

async function sendMail(options: Parameters<typeof transporter.sendMail>[0]) {
  if (!smtpConfigured) {
    console.info("[Development mail]", {
      to: options.to,
      subject: options.subject,
    });
    return;
  }
  await transporter.sendMail(options);
}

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

  const logoHref = partner.logoUrl.startsWith("http")
    ? partner.logoUrl
    : `${apiUrl}${partner.logoUrl}`;

  const html = `
    <h2>New Partnership Request</h2>
    <p><b>Name:</b> ${partner.name}</p>
    <p><b>Email:</b> ${partner.email || "-"}</p>
    <p><b>Phone:</b> ${partner.phone || "-"}</p>
    <p><b>Website:</b> ${partner.website || "-"}</p>
    <p><b>Description:</b> ${partner.description || "-"}</p>
    <p><b>Logo:</b> <a href="${logoHref}">${logoHref}</a></p>
    <hr />
    <p>Login to admin panel to approve/reject:</p>
    <a href="${appUrl}/admin/partners">Open Admin Panel</a>
  `;

  await sendMail({
    from: `"Khushi Centre" <${process.env.SMTP_USER}>`,
    to: adminEmail,
    subject: `New Partner Request: ${partner.name}`,
    html,
  });
}

export async function sendArticleAlert(article: {
  title: string;
  authorName: string;
  authorEmail: string;
  category: string;
  excerpt: string;
}) {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@khushicentre.in";
  const appUrl = process.env.CLIENT_URL || "http://localhost:3000";

  await sendMail({
    from: `"Khushi Centre" <${process.env.SMTP_USER}>`,
    to: adminEmail,
    subject: `New Article Submitted for Approval: ${article.title}`,
    html: `
      <h2>New Article Awaiting Approval</h2>
      <p><b>Title:</b> ${article.title}</p>
      <p><b>Author:</b> ${article.authorName}</p>
      <p><b>Email:</b> ${article.authorEmail}</p>
      <p><b>Category:</b> ${article.category}</p>
      <p><b>Excerpt:</b> ${article.excerpt}</p>
      <hr />
      <p><a href="${appUrl}/admin/articles">Review and publish in the Admin Panel</a></p>
    `,
  });
}