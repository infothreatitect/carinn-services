import nodemailer from 'nodemailer';
import { dbAll, dbGet, dbRun } from './db.mjs';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function isWhatsAppConfigured() {
  return Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

async function getOutboxEntry(bookingId, channel) {
  return dbGet('SELECT * FROM notification_outbox WHERE bookingId = ? AND channel = ?', [
    bookingId,
    channel,
  ]);
}

async function upsertOutboxEntry({ bookingId, channel, recipient, status, attempts, lastError }) {
  const now = new Date().toISOString();
  await dbRun(
    `INSERT INTO notification_outbox (bookingId, channel, recipient, status, attempts, lastError, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(bookingId, channel) DO UPDATE SET
       recipient = excluded.recipient,
       status = excluded.status,
       attempts = excluded.attempts,
       lastError = excluded.lastError,
       updatedAt = excluded.updatedAt`,
    [bookingId, channel, recipient, status, attempts, lastError || null, now, now]
  );
}

export async function getBookingNotificationStatuses(bookingId) {
  const rows = await dbAll(
    'SELECT channel, recipient, status, attempts, lastError, updatedAt FROM notification_outbox WHERE bookingId = ?',
    [bookingId]
  );
  const byChannel = {};
  for (const row of rows) {
    byChannel[row.channel] = row;
  }
  return byChannel;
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
    `Special Requirements: ${booking.specialRequirements || 'None provided'}`,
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

async function sendSmtpEmail({ to, cc, replyTo, subject, text, html }) {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, status: 'NOT_CONFIGURED', reason: 'SMTP credentials not configured' };
  }
  try {
    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    await transporter.sendMail({
      from,
      to,
      cc,
      ...(replyTo ? { replyTo } : {}),
      subject,
      text,
      html,
    });
    return { sent: true, status: 'SENT' };
  } catch (err) {
    return {
      sent: false,
      status: 'FAILED',
      reason: err instanceof Error ? err.message : 'SMTP delivery error',
    };
  }
}

async function sendWhatsAppCloudAlert(messageText, toNumber, booking = null) {
  const token = process.env.WHATSAPP_CLOUD_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION || 'v22.0';
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim();
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en';

  if (!token || !phoneNumberId) {
    return {
      sent: false,
      status: 'NOT_CONFIGURED',
      reason: 'WhatsApp Cloud API credentials not configured',
    };
  }

  const normalizedTo = String(toNumber || '919323811331').replace(/\D/g, '');
  const payload =
    templateName && booking
      ? {
          messaging_product: 'whatsapp',
          to: normalizedTo,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: booking.id },
                  { type: 'text', text: booking.customerName },
                  { type: 'text', text: booking.customerMobile },
                  { type: 'text', text: `${booking.pickupLocation} to ${booking.dropLocation}` },
                  { type: 'text', text: `${booking.pickupDate} ${booking.pickupTime}` },
                  { type: 'text', text: booking.vehicleName },
                ],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: normalizedTo,
          type: 'text',
          text: { body: messageText },
        };

  try {
    const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let reason = `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) {
        reason = 'WhatsApp token expired or invalid permissions';
      } else if (res.status === 429) {
        reason = 'WhatsApp Cloud API rate limit reached';
      }
      return { sent: false, status: 'FAILED', reason };
    }
    return { sent: true, status: 'SENT' };
  } catch (err) {
    return {
      sent: false,
      status: 'FAILED',
      reason: err instanceof Error ? err.message : 'WhatsApp API error',
    };
  }
}

async function deliverWithOutbox({ bookingId, channel, recipient, sendFn }) {
  const existing = await getOutboxEntry(bookingId, channel);
  if (existing && existing.status === 'SENT') {
    return { sent: true, status: 'SENT', duplicateSkipped: true };
  }

  let attempts = existing ? Number(existing.attempts || 0) : 0;
  let result = { sent: false, status: 'PENDING', reason: '' };
  const maxAttempts = 2;

  for (let i = 0; i < maxAttempts; i++) {
    attempts += 1;
    result = await sendFn();
    if (result.sent || result.status === 'NOT_CONFIGURED') {
      break;
    }
  }

  await upsertOutboxEntry({
    bookingId,
    channel,
    recipient,
    status: result.status,
    attempts,
    lastError: result.sent ? null : result.reason,
  });

  if (!result.sent && result.status === 'FAILED') {
    console.error(
      JSON.stringify({
        type: 'NOTIFICATION_DELIVERY_FAILED',
        timestamp: new Date().toISOString(),
        bookingId,
        channel,
        recipient,
        attempts,
        reason: result.reason,
      })
    );
  }

  return result;
}

function buildBusinessBookingEmail(booking) {
  const notes = booking.specialRequirements?.trim() || 'None provided';
  const subject = `CARINN SERVICES — New Booking Enquiry ${booking.id} (${booking.vehicleName})`;
  const text = [
    `CARINN SERVICES — NEW BOOKING ENQUIRY`,
    `Reference ID: ${booking.id}`,
    `Customer Name: ${booking.customerName}`,
    `Mobile Number: ${booking.customerMobile}`,
    `Email Address: ${booking.customerEmail || 'Not provided'}`,
    `Pickup Location: ${booking.pickupLocation || 'TBD'}`,
    `Drop Location: ${booking.dropLocation || 'TBD'}`,
    `Pickup Date: ${booking.pickupDate || 'Flexible'}`,
    `Pickup Time: ${booking.pickupTime || 'Flexible'}`,
    `Journey Type: ${booking.journeyType}`,
    `Selected Vehicle: ${booking.vehicleName}`,
    `Duty Package: ${booking.packageTitle}`,
    `Special Requirements: ${notes}`,
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#FAF6F0;padding:24px;color:#211A14;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #C49A65;border-radius:16px;overflow:hidden;">
        <div style="background:#211A14;padding:20px 24px;border-bottom:2px solid #C49A65;">
          <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#C49A65;font-weight:700;">CARINN SERVICES · CARE FOR EVERY RIDE</div>
          <h2 style="margin:6px 0 0;color:#FAF6F0;font-size:20px;">New Booking Enquiry</h2>
        </div>
        <div style="padding:24px;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 16px;color:#493323;font-weight:700;">Reference ID: ${escapeHtml(booking.id)}</p>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:6px 0;color:#817466;">Customer Name</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.customerName)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Mobile Number</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.customerMobile)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Email Address</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.customerEmail || 'Not provided')}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Route</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.pickupLocation)} &rarr; ${escapeHtml(booking.dropLocation)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Schedule</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.pickupDate)} at ${escapeHtml(booking.pickupTime)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Journey Type</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.journeyType)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Vehicle</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.vehicleName)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Duty Package</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.packageTitle)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Special Requirements</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(notes)}</td></tr>
          </table>
        </div>
      </div>
    </div>
  `;

  return { subject, text, html };
}

function buildCustomerConfirmationEmail(booking, settings) {
  const phone = settings?.phone || '09323811331';
  const primaryEmail = settings?.primaryEmail || 'carinnservices@gmail.com';
  const subject = `CARINN SERVICES — Booking Enquiry Received ${booking.id}`;
  const text = [
    `Dear ${booking.customerName},`,
    '',
    `Thank you for contacting CARINN SERVICES. Your booking enquiry (${booking.id}) has been received.`,
    '',
    `Enquiry Summary:`,
    `- Reference Number: ${booking.id}`,
    `- Vehicle: ${booking.vehicleName}`,
    `- Journey Type: ${booking.journeyType}`,
    `- Route: ${booking.pickupLocation} -> ${booking.dropLocation}`,
    `- Date & Time: ${booking.pickupDate} ${booking.pickupTime}`,
    `- Duty Package: ${booking.packageTitle}`,
    '',
    `Please note: This is a booking enquiry confirmation, not a final vehicle or tariff confirmation. Our concierge team will contact you shortly to confirm availability and applicable tariff.`,
    '',
    `CARINN SERVICES — Care For Every Ride`,
    `Phone: ${phone} | Email: ${primaryEmail}`,
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#FAF6F0;padding:24px;color:#211A14;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #C49A65;border-radius:16px;overflow:hidden;">
        <div style="background:#211A14;padding:20px 24px;border-bottom:2px solid #C49A65;">
          <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#C49A65;font-weight:700;">CARINN SERVICES · CARE FOR EVERY RIDE</div>
          <h2 style="margin:6px 0 0;color:#FAF6F0;font-size:20px;">Booking Enquiry Received</h2>
        </div>
        <div style="padding:24px;font-size:14px;line-height:1.6;">
          <p>Dear <strong>${escapeHtml(booking.customerName)}</strong>,</p>
          <p>Thank you for contacting <strong>CARINN SERVICES</strong>. We have received your booking enquiry under reference <strong>${escapeHtml(booking.id)}</strong>.</p>
          <div style="background:#FAF6F0;border:1px solid #E9D3B3;border-radius:12px;padding:14px 16px;margin:16px 0;">
            <div><strong>Vehicle:</strong> ${escapeHtml(booking.vehicleName)}</div>
            <div><strong>Journey:</strong> ${escapeHtml(booking.journeyType)} (${escapeHtml(booking.pickupLocation)} &rarr; ${escapeHtml(booking.dropLocation)})</div>
            <div><strong>Schedule:</strong> ${escapeHtml(booking.pickupDate)} at ${escapeHtml(booking.pickupTime)}</div>
            <div><strong>Duty Package:</strong> ${escapeHtml(booking.packageTitle)}</div>
          </div>
          <p style="color:#493323;">Our concierge team will contact you shortly to confirm vehicle availability and applicable tariff. <em>(This email confirms receipt of your enquiry and is not a final booking guarantee.)</em></p>
          <p style="margin-top:20px;font-size:12px;color:#817466;">CARINN SERVICES · Phone: ${escapeHtml(phone)} · Email: ${escapeHtml(primaryEmail)}</p>
        </div>
      </div>
    </div>
  `;

  return { subject, text, html };
}

export async function dispatchBookingNotifications(booking, settings) {
  const whatsappUrl = buildBookingWhatsAppUrl(booking, settings?.whatsappNumber);
  const mailtoUrl = buildBookingMailtoUrl(booking, settings);

  const primaryEmail = settings?.primaryEmail || 'carinnservices@gmail.com';
  const secondaryEmail = settings?.secondaryEmail || 'jmpsvoice@gmail.com';
  const whatsappRecipient =
    process.env.WHATSAPP_RECIPIENT_NUMBER || settings?.whatsappNumber || '919323811331';

  const businessEmail = buildBusinessBookingEmail(booking);
  const whatsappText = [
    'CARINN SERVICES — NEW BOOKING ENQUIRY',
    `Reference ID: ${booking.id}`,
    `Customer: ${booking.customerName}`,
    `Mobile: ${booking.customerMobile}`,
    `Email: ${booking.customerEmail || 'Not provided'}`,
    `Pickup: ${booking.pickupLocation || 'TBD'}`,
    `Drop: ${booking.dropLocation || 'TBD'}`,
    `Date & Time: ${booking.pickupDate || 'Flexible'} ${booking.pickupTime || ''}`.trim(),
    `Journey Type: ${booking.journeyType}`,
    `Vehicle: ${booking.vehicleName}`,
    `Duty Package: ${booking.packageTitle}`,
    booking.specialRequirements?.trim()
      ? `Special Requirements: ${booking.specialRequirements.trim()}`
      : 'Special Requirements: None provided',
  ].join('\n');

  const tasks = [
    deliverWithOutbox({
      bookingId: booking.id,
      channel: 'business_email',
      recipient: `${primaryEmail} (CC: ${secondaryEmail})`,
      sendFn: () =>
        sendSmtpEmail({
          to: primaryEmail,
          cc: secondaryEmail,
          subject: businessEmail.subject,
          text: businessEmail.text,
          html: businessEmail.html,
        }),
    }),
    deliverWithOutbox({
      bookingId: booking.id,
      channel: 'whatsapp',
      recipient: whatsappRecipient,
      sendFn: () => sendWhatsAppCloudAlert(whatsappText, whatsappRecipient, booking),
    }),
  ];

  if (booking.customerEmail?.trim()) {
    const customerEmail = buildCustomerConfirmationEmail(booking, settings);
    tasks.push(
      deliverWithOutbox({
        bookingId: booking.id,
        channel: 'customer_email',
        recipient: booking.customerEmail.trim(),
        sendFn: () =>
          sendSmtpEmail({
            to: booking.customerEmail.trim(),
            subject: customerEmail.subject,
            text: customerEmail.text,
            html: customerEmail.html,
          }),
      })
    );
  }

  const [businessEmailResult, whatsappResult, customerEmailResult] = await Promise.all(tasks);

  return {
    whatsappUrl,
    mailtoUrl,
    emailSent: Boolean(businessEmailResult?.sent),
    customerEmailSent: Boolean(customerEmailResult?.sent),
    whatsappApiSent: Boolean(whatsappResult?.sent),
    businessEmailStatus: businessEmailResult?.status || (isSmtpConfigured() ? 'FAILED' : 'NOT_CONFIGURED'),
    customerEmailStatus: booking.customerEmail?.trim()
      ? customerEmailResult?.status || (isSmtpConfigured() ? 'FAILED' : 'NOT_CONFIGURED')
      : 'NOT_APPLICABLE',
    whatsappStatus: whatsappResult?.status || (isWhatsAppConfigured() ? 'FAILED' : 'NOT_CONFIGURED'),
  };
}

export async function dispatchContactNotifications(contact, settings) {
  const whatsappUrl = buildContactWhatsAppUrl(contact, settings?.whatsappNumber);
  const mailtoUrl = buildContactMailtoUrl(contact, settings);
  const whatsappRecipient =
    process.env.WHATSAPP_RECIPIENT_NUMBER || settings?.whatsappNumber || '919323811331';

  const toEmail = process.env.CONTACT_TO_EMAIL || 'd3007671@gmail.com';
  const ccList = [
    settings?.primaryEmail || 'carinnservices@gmail.com',
    settings?.secondaryEmail || 'jmpsvoice@gmail.com',
  ].filter((addr, idx, arr) => addr && addr !== toEmail && arr.indexOf(addr) === idx);
  const replyTo = contact.email?.trim() || undefined;
  const submittedAt = new Date(contact.createdAt || Date.now()).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });

  const subject = `CARINN SERVICES — New Contact Enquiry ${contact.id}`;
  const text = [
    `CARINN SERVICES — NEW CONTACT ENQUIRY`,
    `Reference ID: ${contact.id}`,
    `Submitted At: ${submittedAt} (${contact.createdAt})`,
    `Full Name: ${contact.name}`,
    `Mobile Number: ${contact.mobile}`,
    `Email Address: ${contact.email || 'Not provided'}`,
    `Message / Requirement: ${contact.message || 'None provided'}`,
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#FAF6F0;padding:24px;color:#211A14;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #C49A65;border-radius:16px;overflow:hidden;">
        <div style="background:#211A14;padding:20px 24px;border-bottom:2px solid #C49A65;">
          <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#C49A65;font-weight:700;">CARINN SERVICES · CARE FOR EVERY RIDE</div>
          <h2 style="margin:6px 0 0;color:#FAF6F0;font-size:20px;">New Contact Enquiry</h2>
        </div>
        <div style="padding:24px;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 16px;color:#493323;font-weight:700;">Reference ID: ${escapeHtml(contact.id)}</p>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:6px 0;color:#817466;width:38%;">Customer Full Name</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(contact.name)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Mobile Number</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(contact.mobile)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Email Address</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(contact.email || 'Not provided')}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;">Submitted At</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(submittedAt)}</td></tr>
            <tr><td style="padding:6px 0;color:#817466;vertical-align:top;">Message / Requirement</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(contact.message || 'None provided')}</td></tr>
          </table>
        </div>
      </div>
    </div>
  `;

  const [emailResult, whatsappApiResult] = await Promise.all([
    deliverWithOutbox({
      bookingId: contact.id,
      channel: 'contact_email',
      recipient: `${toEmail} (CC: ${ccList.join(', ')})`,
      sendFn: () =>
        sendSmtpEmail({
          to: toEmail,
          cc: ccList,
          replyTo,
          subject,
          text,
          html,
        }),
    }),
    sendWhatsAppCloudAlert(text, whatsappRecipient),
  ]);

  return {
    whatsappUrl,
    mailtoUrl,
    emailSent: emailResult.sent,
    whatsappApiSent: whatsappApiResult.sent,
    businessEmailStatus: emailResult.status,
    whatsappStatus: whatsappApiResult.status,
  };
}
