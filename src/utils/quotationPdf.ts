import { jsPDF } from 'jspdf';
import {
  BookingBillingRecord,
  DriverDutySlipRecord,
  EnquiryV2,
  QuotationRecord,
  WebsiteSettings,
} from '../types';

export function downloadQuotationPdf(q: QuotationRecord, settings: WebsiteSettings) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(11, 13, 16);
  doc.rect(0, 0, pageWidth, 95, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(settings.brandName || 'CARINN SERVICES', 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(233, 211, 179);
  doc.text(`${settings.tagline || 'CARE FOR EVERY RIDE'}  |  ${settings.coverage || 'PAN India'}`, 40, 60);
  doc.text(`Phone: ${settings.phone}  |  Email: ${settings.primaryEmail}`, 40, 75);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('QUOTATION', pageWidth - 40, 42, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(q.quotationNumber, pageWidth - 40, 58, { align: 'right' });
  doc.text(`Date: ${q.createdAt.slice(0, 10)}`, pageWidth - 40, 74, { align: 'right' });

  // Customer & Trip Info
  let y = 125;
  doc.setTextColor(11, 13, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('CUSTOMER & JOURNEY DETAILS', 40, y);

  y += 16;
  doc.setDrawColor(229, 231, 235);
  doc.line(40, y, pageWidth - 40, y);

  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const leftLines = [
    `Customer: ${q.customerName}`,
    `Mobile: ${q.customerMobile}`,
    `Email: ${q.customerEmail || 'N/A'}`,
    `Status: ${q.status}`,
  ];
  const rightLines = [
    `Pickup City: ${q.pickupCity || 'N/A'}`,
    `Route: ${q.pickupLocation || 'TBD'} -> ${q.dropLocation || 'TBD'}`,
    `Journey Date: ${q.journeyDate || 'Flexible'}`,
    `Vehicle / Service: ${q.vehicleCategory} (${q.serviceType})`,
  ];

  leftLines.forEach((line, idx) => doc.text(line, 40, y + idx * 16));
  rightLines.forEach((line, idx) => doc.text(line, 300, y + idx * 16));

  // Commercial Breakdown
  y += 90;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('COMMERCIAL BREAKDOWN', 40, y);
  y += 12;

  doc.setFillColor(248, 249, 250);
  doc.rect(40, y, pageWidth - 80, 24, 'F');
  doc.setFontSize(9.5);
  doc.text('Description', 50, y + 16);
  doc.text('Amount (INR)', pageWidth - 50, y + 16, { align: 'right' });

  y += 38;
  doc.setFont('helvetica', 'normal');
  const rows: Array<[string, number]> = [
    [`Base Rate (${q.pickupCity || 'City'} - ${q.vehicleCategory} - ${q.serviceType})`, q.baseRate],
  ];
  if (q.extraKm > 0) {
    rows.push([`Extra KM (${q.extraKm} km x Rs. ${q.extraKmRate})`, q.extraKm * q.extraKmRate]);
  }
  if (q.extraHours > 0) {
    rows.push([`Extra Hours (${q.extraHours} hrs x Rs. ${q.extraHourRate})`, q.extraHours * q.extraHourRate]);
  }
  if (q.additionalCharges > 0) {
    rows.push(['Additional Charges', q.additionalCharges]);
  }
  if (q.discount > 0) {
    rows.push(['Discount', -q.discount]);
  }

  for (const [label, amt] of rows) {
    doc.text(label, 50, y);
    doc.text(`Rs. ${amt.toLocaleString('en-IN')}`, pageWidth - 50, y, { align: 'right' });
    y += 20;
    doc.setDrawColor(240, 240, 240);
    doc.line(40, y - 8, pageWidth - 40, y - 8);
  }

  // Final Total
  y += 8;
  doc.setFillColor(11, 13, 16);
  doc.rect(40, y, pageWidth - 80, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('FINAL QUOTATION AMOUNT', 52, y + 20);
  doc.setTextColor(255, 90, 31);
  doc.text(`Rs. ${q.finalAmount.toLocaleString('en-IN')}`, pageWidth - 52, y + 20, { align: 'right' });

  // Terms & Validity
  y += 58;
  doc.setTextColor(11, 13, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TERMS & CONDITIONS', 40, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(75, 85, 99);
  const splitTerms = doc.splitTextToSize(q.terms || 'Standard CARINN SERVICES terms apply.', pageWidth - 80);
  doc.text(splitTerms, 40, y);
  if (q.validityDate) {
    doc.text(`Valid Until: ${q.validityDate}`, 40, y + splitTerms.length * 12 + 12);
  }

  doc.save(`${q.quotationNumber}.pdf`);
}

export function exportEnquiriesToCsv(rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = [
    'id',
    'createdAt',
    'customerName',
    'customerMobile',
    'customerEmail',
    'pickupCity',
    'pickupLocation',
    'dropLocation',
    'pickupDate',
    'pickupTime',
    'vehicleCategory',
    'vehicleName',
    'serviceType',
    'estimatedAmount',
    'finalQuotation',
    'status',
  ];
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carinn-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBillingInvoicePdf(
  enquiry: EnquiryV2,
  billing: BookingBillingRecord,
  dutySlips: DriverDutySlipRecord[],
  settings: WebsiteSettings
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Espresso Header Band
  doc.setFillColor(33, 26, 20);
  doc.rect(0, 0, pageWidth, 95, 'F');

  doc.setTextColor(250, 246, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(settings.brandName || 'CARINN SERVICES', 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(233, 211, 179);
  doc.text(`${settings.tagline || 'CARE FOR EVERY RIDE'}  |  ${settings.coverage || 'PAN India'}`, 40, 60);
  doc.text(`Phone: ${settings.phone}  |  Email: ${settings.primaryEmail}`, 40, 75);

  doc.setTextColor(250, 246, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('TRIP INVOICE', pageWidth - 40, 40, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(billing.invoiceNumber, pageWidth - 40, 56, { align: 'right' });
  doc.text(`Date: ${(billing.updatedAt || new Date().toISOString()).slice(0, 10)}`, pageWidth - 40, 72, {
    align: 'right',
  });

  // Customer & Trip Info
  let y = 125;
  doc.setTextColor(33, 26, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('BOOKING & DRIVER DETAILS', 40, y);

  y += 12;
  doc.setDrawColor(226, 214, 195);
  doc.line(40, y, pageWidth - 40, y);

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const leftLines = [
    `Booking ID: ${enquiry.id}`,
    `Customer: ${enquiry.customerName}`,
    `Mobile: ${enquiry.customerMobile}`,
    `Email: ${enquiry.customerEmail || 'N/A'}`,
  ];
  const rightLines = [
    `Route: ${enquiry.pickupLocation || 'TBD'} -> ${enquiry.dropLocation || 'TBD'}`,
    `Travel Date: ${enquiry.pickupDate || 'Flexible'} ${enquiry.pickupTime || ''}`.trim(),
    `Vehicle: ${enquiry.assignedVehicleModel || enquiry.vehicleName} (${enquiry.carRegistrationNumber || 'N/A'})`,
    `Driver: ${enquiry.driverName || 'N/A'}${enquiry.vendorName ? ` (Vendor: ${enquiry.vendorName})` : ''}`,
  ];
  leftLines.forEach((line, idx) => doc.text(line, 40, y + idx * 16));
  rightLines.forEach((line, idx) => doc.text(line, 290, y + idx * 16));

  y += 82;
  if (dutySlips.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('DUTY SLIP SUMMARY', 40, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    dutySlips.slice(0, 3).forEach((s) => {
      doc.text(
        `${s.slipNumber} · ${s.driverName} (${s.vehicleNumber}) · KM: ${s.startKm} -> ${s.endKm} (${s.totalKm} km) · Time: ${s.startTime || '--'} - ${s.endTime || '--'}`,
        40,
        y
      );
      y += 14;
    });
    y += 10;
  }

  // Charges Table
  doc.setFillColor(250, 246, 240);
  doc.rect(40, y, pageWidth - 80, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CHARGE DESCRIPTION', 52, y + 16);
  doc.text('AMOUNT (INR)', pageWidth - 52, y + 16, { align: 'right' });

  y += 38;
  doc.setFont('helvetica', 'normal');
  const chargeRows: Array<[string, number]> = [
    ['Base Charge', billing.baseCharge],
    ['Extra KM Charge', billing.extraKmCharge],
    ['Extra Hour Charge', billing.extraHourCharge],
    ['Toll & Parking', billing.tollParking],
    ['Other Charges', billing.otherCharges],
    ['Tax / GST', billing.taxAmount],
    ['Discount', -billing.discount],
  ];

  chargeRows.forEach(([label, amt]) => {
    if (amt === 0 && label !== 'Base Charge') return;
    doc.text(label, 52, y);
    const formatted = `${amt < 0 ? '-' : ''}Rs. ${Math.abs(amt).toLocaleString('en-IN')}`;
    doc.text(formatted, pageWidth - 52, y, { align: 'right' });
    y += 18;
  });

  y += 6;
  doc.setDrawColor(196, 154, 101);
  doc.line(40, y, pageWidth - 40, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('INVOICE TOTAL', 52, y);
  doc.text(`Rs. ${billing.totalAmount.toLocaleString('en-IN')}`, pageWidth - 52, y, { align: 'right' });

  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Paid Amount: Rs. ${billing.paidAmount.toLocaleString('en-IN')}`, 52, y);
  doc.text(`Payment Status: ${billing.paymentStatus}`, pageWidth - 52, y, { align: 'right' });

  y += 18;
  const balance = Math.max(0, billing.totalAmount - billing.paidAmount);
  doc.setFont('helvetica', 'bold');
  doc.text(`Balance Due: Rs. ${balance.toLocaleString('en-IN')}`, 52, y);

  if (billing.notes) {
    y += 28;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Notes: ${billing.notes}`, 40, y, { maxWidth: pageWidth - 80 });
  }

  doc.save(`${billing.invoiceNumber}.pdf`);
}
