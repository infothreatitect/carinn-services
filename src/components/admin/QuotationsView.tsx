import React, { useEffect, useState } from 'react';
import { Download, Eye, Printer } from 'lucide-react';
import { api } from '../../services/api';
import { QuotationRecord, WebsiteSettings } from '../../types';
import { Modal } from '../ui/Modal';
import { downloadQuotationPdf } from '../../utils/quotationPdf';
import { BrandLogo } from '../BrandLogo';

interface QuotationsViewProps {
  settings: WebsiteSettings;
  onRefreshDashboard?: () => void;
}

export const QuotationsView: React.FC<QuotationsViewProps> = ({ settings, onRefreshDashboard }) => {
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<QuotationRecord | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.v2Quotations();
      setQuotations(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-[#211A14]">Quotations</h1>
        <p className="text-xs text-slate-500 mt-1">
          Quotations generated from Genuine Enquiries. Download branded PDFs or update approval status.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">Quotation #</th>
                <th className="px-4 py-3">Enquiry ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">City & Service</th>
                <th className="px-4 py-3">Final Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D6C3]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading quotations...
                  </td>
                </tr>
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No quotations generated yet. Open a Genuine Enquiry to generate a quotation.
                  </td>
                </tr>
              ) : (
                quotations.map((q) => (
                  <tr key={q.id}>
                    <td className="px-4 py-3 font-bold text-[#211A14]">{q.quotationNumber}</td>
                    <td className="px-4 py-3 text-slate-600">{q.bookingId}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#211A14]">{q.customerName}</p>
                      <p className="text-slate-500">{q.customerMobile}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{q.pickupCity || 'N/A'}</p>
                      <p className="text-slate-500">
                        {q.vehicleCategory} · {q.serviceType}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-700">
                      ₹{q.finalAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800">
                        {q.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreview(q)}
                          className="p-1.5 rounded-lg border border-[#E2D6C3] hover:bg-slate-50 cursor-pointer"
                          title="Preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadQuotationPdf(q, settings)}
                          className="p-1.5 rounded-lg border border-[#E2D6C3] hover:bg-slate-50 cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5 text-[#C49A65]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quotation Preview Modal */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? `Quotation ${preview.quotationNumber}` : 'Quotation'}
        size="lg"
        footer={
          preview && (
            <>
              {(['Sent', 'Approved', 'Rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={preview.status === st}
                  onClick={async () => {
                    const updated = await api.v2UpdateQuotationStatus(preview.id, st);
                    setPreview(updated);
                    await load();
                    onRefreshDashboard?.();
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E2D6C3] bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold cursor-pointer"
                >
                  Mark {st}
                </button>
              ))}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2D6C3] bg-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={() => downloadQuotationPdf(preview, settings)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            </>
          )
        }
      >
        {preview && (
          <div className="space-y-5 text-xs">
            <div className="p-5 rounded-2xl bg-[#211A14] text-white flex flex-wrap items-center justify-between gap-4">
              <BrandLogo variant="dark" size="md" showWordmark />
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-widest text-[#C49A65] font-bold">
                  Quotation
                </p>
                <p className="text-lg font-bold">{preview.quotationNumber}</p>
                <p className="text-white/60">Date: {preview.createdAt.slice(0, 10)}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Billed To</p>
                <p className="font-bold text-sm text-[#211A14]">{preview.customerName}</p>
                <p>{preview.customerMobile}</p>
                <p className="text-slate-500">{preview.customerEmail || 'N/A'}</p>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Journey</p>
                <p className="font-semibold">
                  {preview.pickupCity} — {preview.vehicleCategory} ({preview.serviceType})
                </p>
                <p>
                  {preview.pickupLocation} → {preview.dropLocation}
                </p>
                <p className="text-slate-500">Journey Date: {preview.journeyDate || 'Flexible'}</p>
              </div>
            </div>

            <div className="border border-[#E2D6C3] rounded-xl overflow-hidden">
              <div className="bg-[#FAF6F0] px-4 py-2.5 font-bold flex justify-between">
                <span>Item</span>
                <span>Amount</span>
              </div>
              <div className="divide-y divide-[#E2D6C3] px-4">
                <div className="py-2.5 flex justify-between">
                  <span>Base Rate ({preview.serviceType})</span>
                  <strong>₹{preview.baseRate.toLocaleString('en-IN')}</strong>
                </div>
                {preview.extraKm > 0 && (
                  <div className="py-2.5 flex justify-between">
                    <span>
                      Extra KM ({preview.extraKm} × ₹{preview.extraKmRate})
                    </span>
                    <strong>₹{(preview.extraKm * preview.extraKmRate).toLocaleString('en-IN')}</strong>
                  </div>
                )}
                {preview.extraHours > 0 && (
                  <div className="py-2.5 flex justify-between">
                    <span>
                      Extra Hours ({preview.extraHours} × ₹{preview.extraHourRate})
                    </span>
                    <strong>
                      ₹{(preview.extraHours * preview.extraHourRate).toLocaleString('en-IN')}
                    </strong>
                  </div>
                )}
                {preview.additionalCharges > 0 && (
                  <div className="py-2.5 flex justify-between">
                    <span>Additional Charges</span>
                    <strong>₹{preview.additionalCharges.toLocaleString('en-IN')}</strong>
                  </div>
                )}
                {preview.discount > 0 && (
                  <div className="py-2.5 flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <strong>-₹{preview.discount.toLocaleString('en-IN')}</strong>
                  </div>
                )}
              </div>
              <div className="bg-[#211A14] text-white px-4 py-3 flex justify-between font-bold text-sm">
                <span>Final Quotation Amount</span>
                <span className="text-[#C49A65]">₹{preview.finalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] text-slate-600 space-y-1">
              <p className="font-bold text-[#211A14]">Terms & Conditions</p>
              <p>{preview.terms}</p>
              {preview.validityDate && <p>Valid Until: {preview.validityDate}</p>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
