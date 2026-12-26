import { jsPDF } from 'jspdf';
import { QuotationRecord, WebsiteSettings } from '../types';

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
    'isGenuine',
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
