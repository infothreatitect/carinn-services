import nodemailer from 'nodemailer';

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user, pass },
  });
}

export function buildBookingWhatsAppUrl(booking, whatsappNumber = '919323811331') {
  const lines = [
    'Hello CARINN SERVICES,',
    `Booking Enquiry ID: *${booking.id}*`,
    `Name: ${booking.customerName}`,
    `Phone: ${booking.customerMobile}`,
    `Pickup: ${booking.pickupLocation || 'TBD'}`,
    `Drop: ${booking.dropLocation || 'TBD'}`,
    `Date & Time: ${booking.pickupDate || 'Flexible'} ${booking.pickupTime || ''}`.trim(),
    `Journey: ${booking.journeyType}`,
    `Vehicle: ${booking.vehicleName}`,
    `Package: ${booking.packageTitle}`,
  ];
  if (booking.specialRequirements) {
    lines.push(`Notes: ${booking.specialRequirements}`);
  }
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildBookingMailtoUrl(booking, settings) {
  const primary = settings?.primaryEmail || 'carinnservices@gmail.com';
  const secondary = settings?.secondaryEmail || 'jmpsvoice@gmail.com';
  const subject = `CARINN Booking Enquiry ${booking.id} - ${booking.customerName}`;
  const body = [
    `Booking Enquiry ID: ${booking.id}`,
    `Customer Name: ${booking.customerName}`,
    `Mobile: ${booking.customerMobile}`,
    `Email: ${booking.customerEmail || 'Not provided'}`,
    `Pickup: ${booking.pickupLocation || 'TBD'}`,
    `Drop: ${booking.dropLocation || 'TBD'}`,
    `Date & Time: ${booking.pickupDate || 'Flexible'} ${booking.pickupTime || ''}`.trim(),
    `Journey Type: ${booking.journeyType}`,
    `Vehicle: ${booking.vehicleName}`,
    `Duty Package: ${booking.packageTitle}`,
    `Special Requirements: ${booking.specialRequirements || 'None'}`,
  ].join('\n');

  return `mailto:${primary}?cc=${encodeURIComponent(secondary)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildContactWhatsAppUrl(contact, whatsappNumber = '919323811331') {
  const lines = [
    'Hello CARINN SERVICES,',
    `Contact Enquiry ID: *${contact.id}*`,
    `Name: ${contact.name}`,
    `Phone: ${contact.mobile}`,
    contact.email ? `Email: ${contact.email}` : '',
    contact.message ? `Message: ${contact.message}` : '',
  ].filter(Boolean);
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildContactMailtoUrl(contact, settings) {
  const primary = settings?.primaryEmail || 'carinnservices@gmail.com';
  const secondary = settings?.secondaryEmail || 'jmpsvoice@gmail.com';
  const subject = `CARINN Contact Enquiry ${contact.id} - ${contact.name}`;
  const body = [
    `Contact Enquiry ID: ${contact.id}`,
    `Name: ${contact.name}`,
    `Mobile: ${contact.mobile}`,
    `Email: ${contact.email || 'Not provided'}`,
    `Message: ${contact.message || 'No message'}`,
  ].join('\n');

  return `mailto:${primary}?cc=${encodeURIComponent(secondary)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function sendSmtpEmail({ to, cc, subject, text, html }) {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, reason: 'SMTP not configured' };
  }
  try {
    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    await transporter.sendMail({ from, to, cc, subject, text, html });
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : 'SMTP error' };
  }
}

async function sendWhatsAppCloudAlert(messageText, toNumber) {
  const token = process.env.WHATSAPP_CLOUD_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    return { sent: false, reason: 'WhatsApp Cloud API not configured' };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toNumber,
        type: 'text',
        text: { body: messageText },
      }),
    });
    if (!res.ok) {
      return { sent: false, reason: `HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : 'WhatsApp API error' };
  }
}

export async function dispatchBookingNotifications(booking, settings) {
  const whatsappUrl = buildBookingWhatsAppUrl(booking, settings?.whatsappNumber);
  const mailtoUrl = buildBookingMailtoUrl(booking, settings);

  const subject = `New Booking Enquiry ${booking.id} — ${booking.vehicleName}`;
  const text = [
    `CARINN SERVICES — New Booking Enquiry (${booking.id})`,
    `Customer: ${booking.customerName} (${booking.customerMobile})`,
    `Email: ${booking.customerEmail || 'N/A'}`,
    `Route: ${booking.pickupLocation || 'TBD'} -> ${booking.dropLocation || 'TBD'}`,
    `Schedule: ${booking.pickupDate || 'Flexible'} ${booking.pickupTime || ''}`.trim(),
    `Journey: ${booking.journeyType}`,
    `Vehicle: ${booking.vehicleName}`,
    `Package: ${booking.packageTitle}`,
    `Notes: ${booking.specialRequirements || 'None'}`,
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#FAF6F0;padding:24px;color:#211A14;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #C49A65;border-radius:16px;padding:24px;">
        <h2 style="margin:0 0 8px;color:#211A14;">CARINN SERVICES — Booking Enquiry</h2>
        <p style="margin:0 0 16px;color:#C49A65;font-weight:700;">Reference: ${booking.id}</p>
        <p><strong>Customer:</strong> ${booking.customerName} (${booking.customerMobile})</p>
        <p><strong>Email:</strong> ${booking.customerEmail || 'N/A'}</p>
        <p><strong>Route:</strong> ${booking.pickupLocation || 'TBD'} &rarr; ${booking.dropLocation || 'TBD'}</p>
        <p><strong>Schedule:</strong> ${booking.pickupDate || 'Flexible'} ${booking.pickupTime || ''}</p>
        <p><strong>Journey Type:</strong> ${booking.journeyType}</p>
        <p><strong>Vehicle:</strong> ${booking.vehicleName}</p>
        <p><strong>Package:</strong> ${booking.packageTitle}</p>
        <p><strong>Special Requirements:</strong> ${booking.specialRequirements || 'None'}</p>
      </div>
    </div>
  `;

  const [emailResult, whatsappApiResult] = await Promise.all([
    sendSmtpEmail({
      to: settings?.primaryEmail || 'carinnservices@gmail.com',
      cc: settings?.secondaryEmail || 'jmpsvoice@gmail.com',
      subject,
      text,
      html,
    }),
    sendWhatsAppCloudAlert(text, settings?.whatsappNumber || '919323811331'),
  ]);

  if (emailResult.sent && booking.customerEmail) {
    await sendSmtpEmail({
      to: booking.customerEmail,
      subject: `CARINN SERVICES Enquiry Received — ${booking.id}`,
      text: `Dear ${booking.customerName},\n\nThank you for your enquiry (${booking.id}). Our team will confirm availability and tariff shortly.\n\nCARINN SERVICES — Care For Every Ride`,
      html: `<p>Dear ${booking.customerName},</p><p>Thank you for your booking enquiry (<strong>${booking.id}</strong>) for <strong>${booking.vehicleName}</strong>. Our concierge team will confirm availability and tariff shortly.</p><p><strong>CARINN SERVICES</strong> — Care For Every Ride</p>`,
    });
  }

  return {
    whatsappUrl,
    mailtoUrl,
    emailSent: emailResult.sent,
    whatsappApiSent: whatsappApiResult.sent,
  };
}

export async function dispatchContactNotifications(contact, settings) {
  const whatsappUrl = buildContactWhatsAppUrl(contact, settings?.whatsappNumber);
  const mailtoUrl = buildContactMailtoUrl(contact, settings);

  const subject = `New Contact Enquiry ${contact.id} — ${contact.name}`;
  const text = [
    `CARINN SERVICES — Contact Enquiry (${contact.id})`,
    `Name: ${contact.name}`,
    `Mobile: ${contact.mobile}`,
    `Email: ${contact.email || 'N/A'}`,
    `Message: ${contact.message || 'N/A'}`,
  ].join('\n');

  const [emailResult, whatsappApiResult] = await Promise.all([
    sendSmtpEmail({
      to: settings?.primaryEmail || 'carinnservices@gmail.com',
      cc: settings?.secondaryEmail || 'jmpsvoice@gmail.com',
      subject,
      text,
      html: `<p><strong>CARINN SERVICES — Contact Enquiry (${contact.id})</strong></p><p>Name: ${contact.name}<br/>Mobile: ${contact.mobile}<br/>Email: ${contact.email || 'N/A'}</p><p>Message: ${contact.message || 'N/A'}</p>`,
    }),
    sendWhatsAppCloudAlert(text, settings?.whatsappNumber || '919323811331'),
  ]);

  return {
    whatsappUrl,
    mailtoUrl,
    emailSent: emailResult.sent,
    whatsappApiSent: whatsappApiResult.sent,
  };
}
