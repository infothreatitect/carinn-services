import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { api } from '../../services/api';
import { resolveCityFromLocations } from '../../data/excelRates';
import {
  CityWithRates,
  ConfirmedBookingRecord,
  EnquiryV2,
  QuotationRecord,
  RateCalculationResult,
  WorkflowStatus,
} from '../../types';

interface EnquiryDetailModalProps {
  enquiryId: string | null;
  fallbackEnquiry?: EnquiryV2 | null;
  cities: CityWithRates[];
  onClose: () => void;
  onUpdated: () => void;
}

const WORKFLOW_STATUSES: WorkflowStatus[] = [
  'New',
  'Contacted',
  'Genuine',
  'Quotation Pending',
  'Quotation Sent',
  'Negotiation',
  'Approved',
  'Rejected',
  'Cancelled',
];

export const EnquiryDetailModal: React.FC<EnquiryDetailModalProps> = ({
  enquiryId,
  fallbackEnquiry = null,
  cities,
  onClose,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [enquiry, setEnquiry] = useState<EnquiryV2 | null>(null);
  const [history, setHistory] = useState<
    Array<{
      id: number;
      previousStatus: string | null;
      newStatus: string;
      remarks: string | null;
      followUpDate: string | null;
      changedBy: string;
      changedAt: string;
    }>
  >([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedBookingRecord | null>(null);

  // Genuine & Workflow state
  const [remarks, setRemarks] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [workflowStatus, setWorkflowStatus] = useState<WorkflowStatus>('New');

  // Rate Engine state
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Sedan');
  const [selectedService, setSelectedService] = useState<'Transfer' | 'Transfer 08/80' | 'Point to Point'>('Transfer 08/80');
  const [extraKm, setExtraKm] = useState(0);
  const [extraHours, setExtraHours] = useState(0);
  const [calcResult, setCalcResult] = useState<RateCalculationResult | null>(null);

  const resolveExcelCategory = (value: string): 'Sedan' | 'Innova Crysta' => {
    const lower = value.toLowerCase();
    if (
      lower.includes('crysta') ||
      lower.includes('innova') ||
      lower.includes('ertiga') ||
      lower.includes('suv')
    ) {
      return 'Innova Crysta';
    }
    return 'Sedan';
  };

  const matchCityFromEnquiry = (
    pickupCity?: string | null,
    pickupLocation?: string | null,
    dropLocation?: string | null
  ) => {
    return (
      resolveCityFromLocations(pickupCity, pickupLocation, dropLocation, cities)?.id || ''
    );
  };

  // Quotation adjustments
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [validityDate, setValidityDate] = useState('');

  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDetail = async (id: string) => {
    setLoading(true);
    setActionMsg(null);
    try {
      const data = await api.v2EnquiryDetail(id);
      setEnquiry(data.enquiry);
      setHistory(data.statusHistory);
      setQuotations(data.quotations);
      setConfirmedBooking(data.confirmedBooking);
      setWorkflowStatus(data.enquiry.status);
      setInternalNotes(data.enquiry.internalNotes || '');
      setFollowUpDate(data.enquiry.followUpDate || '');
      const matchedCityId = matchCityFromEnquiry(
        data.enquiry.pickupCity,
        data.enquiry.pickupLocation,
        data.enquiry.dropLocation
      );
      if (matchedCityId) setSelectedCity(matchedCityId);
      setSelectedCategory(data.enquiry.vehicleName || data.enquiry.vehicleCategory || 'Sedan');
      if (
        data.enquiry.serviceType === 'Transfer' ||
        data.enquiry.serviceType === 'Transfer 08/80' ||
        data.enquiry.serviceType === 'Point to Point'
      ) {
        setSelectedService(data.enquiry.serviceType);
      }
      setExtraKm(Number(data.enquiry.extraKm || 0));
      setExtraHours(Number(data.enquiry.extraHours || 0));
    } catch (err) {
      if (fallbackEnquiry && fallbackEnquiry.id === id) {
        setEnquiry(fallbackEnquiry);
        setHistory([]);
        setQuotations([]);
        setConfirmedBooking(null);
        setWorkflowStatus(fallbackEnquiry.status);
        setInternalNotes(fallbackEnquiry.internalNotes || '');
        setFollowUpDate(fallbackEnquiry.followUpDate || '');
        const matchedCityId = matchCityFromEnquiry(
          fallbackEnquiry.pickupCity,
          fallbackEnquiry.pickupLocation,
          fallbackEnquiry.dropLocation
        );
        if (matchedCityId) setSelectedCity(matchedCityId);
        setSelectedCategory(
          fallbackEnquiry.vehicleName || fallbackEnquiry.vehicleCategory || 'Sedan'
        );
        if (
          fallbackEnquiry.serviceType === 'Transfer' ||
          fallbackEnquiry.serviceType === 'Transfer 08/80' ||
          fallbackEnquiry.serviceType === 'Point to Point'
        ) {
          setSelectedService(fallbackEnquiry.serviceType);
        }
        setExtraKm(Number(fallbackEnquiry.extraKm || 0));
        setExtraHours(Number(fallbackEnquiry.extraHours || 0));
        setActionMsg(null);
      } else {
        setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load' });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (enquiryId) loadDetail(enquiryId);
    else {
      setEnquiry(null);
      setCalcResult(null);
    }
  }, [enquiryId]);

  // Dynamic Rate Calculation whenever city/category/service/extra changes
  useEffect(() => {
    if (!selectedCity) {
      setCalcResult(null);
      return;
    }
    let cancelled = false;
    const excelCategory = resolveExcelCategory(selectedCategory);
    api
      .v2CalculateRate({
        cityId: selectedCity,
        vehicleCategory: excelCategory,
        serviceType: selectedService,
        extraKm,
        extraHours,
      })
      .then((res) => {
        if (!cancelled) setCalcResult(res);
      })
      .catch(() => {
        if (cancelled) return;
        const city = cities.find((c) => c.id === selectedCity);
        const rateRow = city
          ? excelCategory === 'Innova Crysta'
            ? city.innovaCrysta
            : city.sedan
          : null;
        if (!city || !rateRow) {
          setCalcResult({ valid: false, error: 'Rate unavailable for selected city.' });
          return;
        }
        const baseRate =
          selectedService === 'Transfer'
            ? rateRow.transferRate
            : selectedService === 'Transfer 08/80'
            ? rateRow.package0880Rate
            : rateRow.pointToPointRate;
        if (baseRate === null || baseRate === undefined) {
          setCalcResult({
            valid: false,
            missingRate: true,
            error: `${selectedService} rate is not configured for ${city.cityName} (${excelCategory}) in the Excel sheet.`,
          });
          return;
        }
        const extraKmRate = Number(rateRow.extraKmRate || 0);
        const extraHourRate = Number(rateRow.extraHourRate || 0);
        const extraKmTotal = extraKm * extraKmRate;
        const extraHoursTotal = extraHours * extraHourRate;
        setCalcResult({
          valid: true,
          cityId: city.id,
          cityName: city.cityName,
          vehicleCategory: excelCategory,
          serviceType: selectedService,
          baseRate,
          extraKm,
          extraKmRate,
          extraKmTotal,
          extraHours,
          extraHourRate,
          extraHoursTotal,
          estimatedTotal: baseRate + extraKmTotal + extraHoursTotal,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCity, selectedCategory, selectedService, extraKm, extraHours]);

  const handleMarkGenuine = async () => {
    if (!enquiry) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await api.v2MarkGenuine(enquiry.id, remarks, followUpDate);
      setActionMsg({ type: 'ok', text: 'Enquiry marked as Genuine.' });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWorkflow = async () => {
    if (!enquiry) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await api.v2UpdateWorkflow(enquiry.id, {
        status: workflowStatus,
        remarks,
        followUpDate,
        internalNotes,
      });
      setActionMsg({ type: 'ok', text: 'Workflow & notes updated.' });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPricing = async () => {
    if (!enquiry || !selectedCity || !calcResult?.valid) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await api.v2ApplyPricing(enquiry.id, {
        cityId: selectedCity,
        vehicleCategory: resolveExcelCategory(selectedCategory),
        serviceType: selectedService,
        extraKm,
        extraHours,
      });
      setActionMsg({ type: 'ok', text: `Estimated pricing ₹${calcResult.estimatedTotal?.toLocaleString('en-IN')} saved.` });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateQuotation = async () => {
    if (!enquiry || !calcResult?.valid || !calcResult.baseRate) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const q = await api.v2CreateQuotation({
        bookingId: enquiry.id,
        pickupCity: calcResult.cityName,
        vehicleCategory: calcResult.vehicleCategory,
        serviceType: calcResult.serviceType,
        baseRate: calcResult.baseRate,
        extraKm: calcResult.extraKm || 0,
        extraKmRate: calcResult.extraKmRate || 0,
        extraHours: calcResult.extraHours || 0,
        extraHourRate: calcResult.extraHourRate || 0,
        additionalCharges,
        discount,
        validityDate,
      });
      setActionMsg({ type: 'ok', text: `Quotation ${q.quotationNumber} generated.` });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleConvertToBooking = async () => {
    if (!enquiry) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const bk = await api.v2ConvertToBooking(enquiry.id);
      setActionMsg({ type: 'ok', text: `Converted to Confirmed Booking ${bk.bookingCode}!` });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Conversion blocked' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(enquiryId)}
      onClose={onClose}
      darkHeader
      size="2xl"
      title={enquiry ? `Enquiry ${enquiry.id}` : 'Loading Enquiry...'}
      subtitle={
        enquiry
          ? `${enquiry.customerName} · ${enquiry.customerMobile} · Status: ${enquiry.status}`
          : undefined
      }
    >
      {loading && !enquiry ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading enquiry details...</div>
      ) : enquiry ? (
        <div className="space-y-6">
          {actionMsg && (
            <div
              className={`px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                actionMsg.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {actionMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{actionMsg.text}</span>
            </div>
          )}

          {/* Top Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-1.5 text-xs">
              <p className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">
                Customer Information
              </p>
              <p className="text-sm font-bold text-[#211A14]">{enquiry.customerName}</p>
              <p className="text-slate-700">{enquiry.customerMobile}</p>
              <p className="text-slate-500 break-all">{enquiry.customerEmail || 'No email'}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-1.5 text-xs">
              <p className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">
                Travel Information
              </p>
              <p className="font-semibold text-[#211A14]">
                City:{' '}
                {resolveCityFromLocations(
                  enquiry.pickupCity,
                  enquiry.pickupLocation,
                  enquiry.dropLocation,
                  cities
                )?.cityName || 'Not Mapped'}
              </p>
              <p className="text-slate-700">
                {enquiry.pickupLocation || 'TBD'} → {enquiry.dropLocation || 'TBD'}
              </p>
              <p className="text-slate-500">
                {enquiry.pickupDate || 'Flexible'} · {enquiry.pickupTime || 'Flexible'} ·{' '}
                {enquiry.journeyType}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-1.5 text-xs">
              <p className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">
                Vehicle & Commercial
              </p>
              <p className="font-semibold text-[#211A14]">
                {enquiry.vehicleName} ({enquiry.vehicleCategory || 'Unassigned'})
              </p>
              <p className="text-slate-700">Service: {enquiry.serviceType || 'Pending'}</p>
              <p className="font-bold text-emerald-700">
                Est: {enquiry.estimatedAmount ? `₹${enquiry.estimatedAmount.toLocaleString('en-IN')}` : 'Not Calculated'}
                {enquiry.finalQuotation ? ` | Quote: ₹${enquiry.finalQuotation.toLocaleString('en-IN')}` : ''}
              </p>
            </div>
          </div>

          {/* Genuine & Workflow Controls */}
          <div className="p-5 rounded-2xl border border-[#E2D6C3] bg-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#C49A65]" />
                <h4 className="font-display font-bold text-base text-[#211A14]">
                  Genuine Verification & Workflow
                </h4>
                {Boolean(enquiry.isGenuine) && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                    Verified Genuine
                  </span>
                )}
              </div>

              {!enquiry.isGenuine && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleMarkGenuine}
                  className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  MARK AS GENUINE
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block text-xs">
                <span className="font-semibold text-slate-600 block mb-1">Workflow Status</span>
                <select
                  value={workflowStatus}
                  onChange={(e) => setWorkflowStatus(e.target.value as WorkflowStatus)}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 text-xs bg-white"
                >
                  {WORKFLOW_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                  {enquiry.status === 'Confirmed' && <option value="Confirmed">Confirmed</option>}
                </select>
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 block mb-1">Follow-up Date</span>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 text-xs bg-white"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 block mb-1">Status Remarks</span>
                <input
                  type="text"
                  placeholder="Call notes / customer feedback"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 text-xs bg-white"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <label className="block text-xs flex-1 w-full">
                <span className="font-semibold text-slate-600 block mb-1">Internal Notes</span>
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 text-xs bg-white resize-none"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveWorkflow}
                className="px-4 py-2.5 rounded-xl bg-[#211A14] text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Save Workflow
              </button>
            </div>
          </div>

          {/* Automatic City-Wise Rate Engine */}
          <div className="p-5 rounded-2xl border border-[#E2D6C3] bg-[#FAF6F0] space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#C49A65]" />
              <h4 className="font-display font-bold text-base text-[#211A14]">
                Automatic City-Wise Rate Engine
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-600 block mb-1">1. Pickup City</span>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                >
                  <option value="">Select City</option>
                  {cities
                    .filter((c) => c.active)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cityName}
                      </option>
                    ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 block mb-1">2. Vehicle Category</span>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                >
                  <optgroup label="Excel Rate Categories">
                    <option value="Sedan">Sedan (Excel Rate)</option>
                    <option value="Innova Crysta">Innova Crysta (Excel Rate)</option>
                    <option value="SUV">SUV — Innova / Ertiga (Excel Crysta Rate)</option>
                  </optgroup>
                  <optgroup label="All Fleet Models">
                    <option value="Maruti Suzuki Dzire">Maruti Suzuki Dzire (Sedan)</option>
                    <option value="Hyundai Verna">Hyundai Verna (Sedan)</option>
                    <option value="Toyota Altis">Toyota Altis (Sedan)</option>
                    <option value="Hyundai Aura">Hyundai Aura (Sedan)</option>
                    <option value="Toyota Innova">Toyota Innova (SUV)</option>
                    <option value="Maruti Ertiga">Maruti Ertiga (SUV)</option>
                    <option value="Toyota Innova Crysta">Toyota Innova Crysta (SUV)</option>
                  </optgroup>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 block mb-1">3. Service Type</span>
                <select
                  value={selectedService}
                  onChange={(e) =>
                    setSelectedService(
                      e.target.value as 'Transfer' | 'Transfer 08/80' | 'Point to Point'
                    )
                  }
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                >
                  <option value="Transfer">Transfer</option>
                  <option value="Transfer 08/80">Transfer 08/80</option>
                  <option value="Point to Point">Point to Point</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 block mb-1">4. Extra KM</span>
                <input
                  type="number"
                  min={0}
                  value={extraKm}
                  onChange={(e) => setExtraKm(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 block mb-1">5. Extra Hours</span>
                <input
                  type="number"
                  min={0}
                  value={extraHours}
                  onChange={(e) => setExtraHours(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                />
              </label>
            </div>

            {calcResult && (
              <div className="p-4 rounded-xl bg-white border border-[#E2D6C3] text-xs">
                {!calcResult.valid ? (
                  <p className="text-amber-700 font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{calcResult.error}</span>
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-slate-600">
                          Base ({calcResult.serviceType}): <strong>₹{calcResult.baseRate?.toLocaleString('en-IN')}</strong>
                          {calcResult.extraKm ? ` + Extra KM (${calcResult.extraKm} × ₹${calcResult.extraKmRate} = ₹${calcResult.extraKmTotal})` : ''}
                          {calcResult.extraHours ? ` + Extra Hrs (${calcResult.extraHours} × ₹${calcResult.extraHourRate} = ₹${calcResult.extraHoursTotal})` : ''}
                        </p>
                        <p className="text-base font-bold text-[#211A14] mt-1">
                          Estimated Total: ₹{calcResult.estimatedTotal?.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleApplyPricing}
                        className="px-4 py-2 rounded-xl bg-[#211A14] text-white font-semibold cursor-pointer"
                      >
                        Apply Pricing to Enquiry
                      </button>
                    </div>

                    {/* Quotation Generator inside Genuine Enquiry */}
                    <div className="pt-3 border-t border-[#E2D6C3] grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                          Additional Charges (₹)
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={additionalCharges}
                          onChange={(e) => setAdditionalCharges(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded-lg border border-[#E2D6C3] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                          Discount (₹)
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={discount}
                          onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded-lg border border-[#E2D6C3] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                          Quotation Validity
                        </span>
                        <input
                          type="date"
                          value={validityDate}
                          onChange={(e) => setValidityDate(e.target.value)}
                          className="w-full rounded-lg border border-[#E2D6C3] px-2.5 py-1.5"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy || !enquiry.isGenuine}
                        onClick={handleGenerateQuotation}
                        className="px-4 py-2 rounded-xl bg-[#C49A65] hover:bg-orange-600 disabled:opacity-45 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Generate Quotation</span>
                      </button>
                    </div>
                    {!enquiry.isGenuine && (
                      <p className="text-[11px] text-amber-700">
                        Mark this enquiry as Genuine above to generate a formal Quotation.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quotations & Convert to Booking */}
          <div className="p-5 rounded-2xl border border-[#E2D6C3] bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-display font-bold text-base text-[#211A14]">
                Quotations & Booking Conversion
              </h4>
              {confirmedBooking ? (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                  Confirmed Booking: {confirmedBooking.bookingCode}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConvertToBooking}
                  className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  CONVERT TO BOOKING
                </button>
              )}
            </div>

            {quotations.length === 0 ? (
              <p className="text-xs text-slate-500">No quotations generated for this enquiry yet.</p>
            ) : (
              <div className="space-y-2">
                {quotations.map((q) => (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#211A14]">{q.quotationNumber}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span>₹{q.finalAmount.toLocaleString('en-IN')}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="font-semibold text-slate-700">{q.status}</span>
                    </div>
                    <div className="flex gap-2">
                      {(['Sent', 'Approved', 'Rejected'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busy || q.status === st}
                          onClick={async () => {
                            await api.v2UpdateQuotationStatus(q.id, st);
                            await loadDetail(enquiry.id);
                            onUpdated();
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#E2D6C3] bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                        >
                          Mark {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Status History */}
          {history.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-2">
              <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                Status & Follow-up History
              </h4>
              <div className="space-y-1.5 text-xs">
                {history.map((h) => (
                  <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                    <span>
                      <strong>{h.newStatus}</strong>
                      {h.previousStatus ? ` (from ${h.previousStatus})` : ''} — {h.remarks}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {h.changedBy} · {new Date(h.changedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
};
