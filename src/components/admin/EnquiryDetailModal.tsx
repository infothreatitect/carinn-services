import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  Printer,
  Receipt,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { api } from '../../services/api';
import { INITIAL_SETTINGS } from '../../data/brandData';
import { resolveCityFromLocations } from '../../data/excelRates';
import { downloadBillingInvoicePdf } from '../../utils/quotationPdf';
import {
  BookingBillingRecord,
  CityWithRates,
  ConfirmedBookingRecord,
  DriverDutySlipRecord,
  EnquiryV2,
  QuotationRecord,
  RateCalculationResult,
  WebsiteSettings,
  WorkflowStatus,
} from '../../types';

interface EnquiryDetailModalProps {
  enquiryId: string | null;
  fallbackEnquiry?: EnquiryV2 | null;
  initialTab?: DetailTab;
  cities: CityWithRates[];
  settings?: WebsiteSettings;
  onClose: () => void;
  onUpdated: () => void;
}

const WORKFLOW_STATUSES: WorkflowStatus[] = [
  'New',
  'Contacted',
  'Quotation sent/pending',
  'Confirm',
  'Approved',
  'Rejected',
];

type DetailTab = 'workflow' | 'assignment' | 'billing' | 'history';

const FLEET_MODELS = [
  'Maruti Suzuki Dzire',
  'Hyundai Verna',
  'Toyota Altis',
  'Hyundai Aura',
  'Toyota Innova',
  'Maruti Ertiga',
  'Toyota Innova Crysta',
];

export const EnquiryDetailModal: React.FC<EnquiryDetailModalProps> = ({
  enquiryId,
  fallbackEnquiry = null,
  initialTab = 'workflow',
  cities,
  settings = INITIAL_SETTINGS,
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
  const [billing, setBilling] = useState<BookingBillingRecord | null>(null);
  const [dutySlips, setDutySlips] = useState<DriverDutySlipRecord[]>([]);
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [billingStep, setBillingStep] = useState<'duty-slip' | 'invoice'>('duty-slip');

  // Workflow & Follow-Up state
  const [remarks, setRemarks] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [workflowStatus, setWorkflowStatus] = useState<WorkflowStatus>('New');

  // Driver Assignment state
  const [vendorName, setVendorName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [assignedVehicleModel, setAssignedVehicleModel] = useState('');
  const [carRegistrationNumber, setCarRegistrationNumber] = useState('');

  // Billing state
  const [baseCharge, setBaseCharge] = useState(0);
  const [extraKmCharge, setExtraKmCharge] = useState(0);
  const [extraHourCharge, setExtraHourCharge] = useState(0);
  const [tollParking, setTollParking] = useState(0);
  const [otherCharges, setOtherCharges] = useState(0);
  const [billingDiscount, setBillingDiscount] = useState(0);
  const [taxAmount, setTaxAmount] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<'Pending' | 'Partial' | 'Paid'>('Pending');
  const [billingNotes, setBillingNotes] = useState('');
  const [billPreviewOpen, setBillPreviewOpen] = useState(false);

  // Driver Duty Slip state
  const [slipDriverName, setSlipDriverName] = useState('');
  const [slipVehicleNumber, setSlipVehicleNumber] = useState('');
  const [startKm, setStartKm] = useState(0);
  const [endKm, setEndKm] = useState(0);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [driverSignature, setDriverSignature] = useState('');
  const [driverVerified, setDriverVerified] = useState(false);
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentData, setAttachmentData] = useState('');
  const [slipRemarks, setSlipRemarks] = useState('');
  const [viewingSlip, setViewingSlip] = useState<DriverDutySlipRecord | null>(null);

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
      setBilling(data.billing || null);
      setDutySlips(data.dutySlips || []);
      setWorkflowStatus(data.enquiry.status);
      setInternalNotes(data.enquiry.internalNotes || '');
      setFollowUpDate(data.enquiry.followUpDate || '');
      setVendorName(data.enquiry.vendorName || '');
      setDriverName(data.enquiry.driverName || '');
      setDriverMobile(data.enquiry.driverMobile || '');
      setAssignedVehicleModel(data.enquiry.assignedVehicleModel || data.enquiry.vehicleName || '');
      setCarRegistrationNumber(data.enquiry.carRegistrationNumber || '');
      setSlipDriverName(data.enquiry.driverName || '');
      setSlipVehicleNumber(data.enquiry.carRegistrationNumber || '');
      if (data.billing) {
        setBaseCharge(Number(data.billing.baseCharge || 0));
        setExtraKmCharge(Number(data.billing.extraKmCharge || 0));
        setExtraHourCharge(Number(data.billing.extraHourCharge || 0));
        setTollParking(Number(data.billing.tollParking || 0));
        setOtherCharges(Number(data.billing.otherCharges || 0));
        setBillingDiscount(Number(data.billing.discount || 0));
        setTaxAmount(Number(data.billing.taxAmount || 0));
        setPaidAmount(Number(data.billing.paidAmount || 0));
        setPaymentStatus(data.billing.paymentStatus || 'Pending');
        setBillingNotes(data.billing.notes || '');
      } else {
        setBaseCharge(Number(data.enquiry.finalQuotation || data.enquiry.estimatedAmount || 0));
        setExtraKmCharge(0);
        setExtraHourCharge(0);
        setTollParking(0);
        setOtherCharges(0);
        setBillingDiscount(0);
        setTaxAmount(0);
        setPaidAmount(0);
        setPaymentStatus('Pending');
        setBillingNotes('');
      }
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
    if (enquiryId) {
      setActiveTab(initialTab);
      setBillingStep('duty-slip');
      setBillPreviewOpen(false);
      loadDetail(enquiryId);
    } else {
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

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    const cleanDriver = driverName.trim();
    const cleanMobile = driverMobile.trim();
    const mobileDigits = cleanMobile.replace(/\D/g, '');
    const cleanModel = assignedVehicleModel.trim();
    const cleanReg = carRegistrationNumber.trim().toUpperCase().replace(/\s+/g, ' ');

    if (cleanDriver.length < 2) {
      setActionMsg({ type: 'err', text: 'Driver name is required.' });
      return;
    }
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      setActionMsg({ type: 'err', text: 'Valid driver contact number (10–15 digits) is required.' });
      return;
    }
    if (!cleanModel) {
      setActionMsg({ type: 'err', text: 'Car model / name is required.' });
      return;
    }
    if (!/^[A-Z]{2}[-\s]?[0-9]{1,2}[-\s]?[A-Z]{1,3}[-\s]?[0-9]{1,4}$/.test(cleanReg)) {
      setActionMsg({
        type: 'err',
        text: 'Valid vehicle registration number is required (e.g. MH 01 AB 1234).',
      });
      return;
    }

    setBusy(true);
    setActionMsg(null);
    try {
      await api.v2AssignDriverVendor(enquiry.id, {
        assignmentType: 'Assign Driver',
        vendorName: vendorName.trim(),
        driverName: cleanDriver,
        driverMobile: cleanMobile,
        assignedVehicleModel: cleanModel,
        carRegistrationNumber: cleanReg,
      });
      setActionMsg({ type: 'ok', text: 'Driver assignment saved successfully.' });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save assignment' });
    } finally {
      setBusy(false);
    }
  };

  const calculatedInvoiceTotal = Math.max(
    0,
    baseCharge + extraKmCharge + extraHourCharge + tollParking + otherCharges + taxAmount - billingDiscount
  );

  const handleSaveBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const savedBilling = await api.v2SaveBilling(enquiry.id, {
        baseCharge,
        extraKmCharge,
        extraHourCharge,
        tollParking,
        otherCharges,
        discount: billingDiscount,
        taxAmount,
        paidAmount,
        paymentStatus,
        notes: billingNotes,
      });
      downloadBillingInvoicePdf(enquiry, savedBilling, dutySlips, settings);
      setActionMsg({ type: 'ok', text: `Billing saved (${savedBilling.invoiceNumber}) & PDF downloaded.` });
      await loadDetail(enquiry.id);
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save billing' });
    } finally {
      setBusy(false);
    }
  };

  const handleSlipFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setActionMsg({ type: 'err', text: 'Duty slip attachment must be under 2 MB.' });
      return;
    }
    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateDutySlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    if (!slipDriverName.trim()) {
      setActionMsg({ type: 'err', text: 'Driver name is required for the duty slip.' });
      return;
    }
    if (!slipVehicleNumber.trim()) {
      setActionMsg({ type: 'err', text: 'Vehicle registration number is required for the duty slip.' });
      return;
    }
    if (endKm < startKm) {
      setActionMsg({ type: 'err', text: 'End KM cannot be less than Start KM.' });
      return;
    }
    setBusy(true);
    setActionMsg(null);
    try {
      await api.v2CreateDutySlip(enquiry.id, {
        driverName: slipDriverName.trim(),
        vehicleNumber: slipVehicleNumber.trim().toUpperCase(),
        startKm,
        endKm,
        startTime,
        endTime,
        driverVerified,
        driverSignature: driverSignature.trim(),
        attachmentName,
        attachmentData,
        remarks: slipRemarks.trim(),
      });
      setActionMsg({ type: 'ok', text: 'Driver Duty Slip saved. Proceeding to Billing Section.' });
      setStartKm(0);
      setEndKm(0);
      setStartTime('');
      setEndTime('');
      setDriverSignature('');
      setDriverVerified(false);
      setAttachmentName('');
      setAttachmentData('');
      setSlipRemarks('');
      await loadDetail(enquiry.id);
      setBillingStep('invoice');
      onUpdated();
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create duty slip' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDutySlip = async (slipId: string) => {
    if (!enquiry) return;
    setBusy(true);
    try {
      await api.v2DeleteDutySlip(slipId);
      setActionMsg({ type: 'ok', text: 'Driver Duty Slip removed.' });
      if (viewingSlip?.id === slipId) setViewingSlip(null);
      await loadDetail(enquiry.id);
    } catch (err) {
      setActionMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete slip' });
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
              {enquiry.driverName && (
                <div className="pt-1.5 mt-1.5 border-t border-[#E2D6C3] text-[11px] text-[#211A14]">
                  <span className="font-semibold text-emerald-700">Assigned Driver:</span>{' '}
                  {enquiry.vendorName ? `Vendor: ${enquiry.vendorName} · ` : ''}
                  {enquiry.driverName} ({enquiry.driverMobile}) · {enquiry.assignedVehicleModel} [
                  <span className="font-bold">{enquiry.carRegistrationNumber}</span>]
                </div>
              )}
            </div>
          </div>

          {/* Workflow Section Tabs */}
          <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3]">
            {(
              [
                ['workflow', 'Workflow & Rates', ClipboardList],
                ['assignment', 'Driver Assignment', Car],
                ['billing', 'Billing & Duty Slips', Receipt],
                ['history', `Status & Follow-Up History (${history.length})`, Clock],
              ] as const
            ).map(([tabId, label, Icon]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  activeTab === tabId
                    ? 'bg-[#211A14] text-[#FAF6F0] shadow-sm'
                    : 'text-[#493323] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#C49A65]" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'workflow' && (
            <div className="space-y-5">
              {/* Workflow & Follow-Up Controls */}
              <div className="p-5 rounded-2xl border border-[#E2D6C3] bg-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-[#C49A65]" />
                    <h4 className="font-display font-bold text-base text-[#211A14]">
                      Booking Workflow & Follow-Up
                    </h4>
                  </div>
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
                        disabled={busy}
                        onClick={handleGenerateQuotation}
                        className="px-4 py-2 rounded-xl bg-[#C49A65] hover:bg-orange-600 disabled:opacity-45 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Generate Quotation</span>
                      </button>
                    </div>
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
            </div>
          )}

          {/* TAB 2: DRIVER ASSIGNMENT */}
          {activeTab === 'assignment' && (
            <form
              onSubmit={handleSaveAssignment}
              className="p-5 rounded-2xl border border-[#E2D6C3] bg-white space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#C49A65]" />
                  <h4 className="font-display font-bold text-base text-[#211A14]">
                    Driver Assignment
                  </h4>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="block sm:col-span-2">
                  <span className="font-semibold text-slate-600 block mb-1">
                    Vendor Name
                  </span>
                  <input
                    type="text"
                    placeholder="Enter vendor / fleet partner name (optional)"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 block mb-1">
                    Driver Name *
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="Enter driver name"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 block mb-1">
                    Driver Contact Number *
                  </span>
                  <input
                    type="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={driverMobile}
                    onChange={(e) => setDriverMobile(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 block mb-1">
                    Car Model / Name *
                  </span>
                  <input
                    type="text"
                    required
                    list="carinn-fleet-models"
                    placeholder="Select or type car model"
                    value={assignedVehicleModel}
                    onChange={(e) => setAssignedVehicleModel(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  />
                  <datalist id="carinn-fleet-models">
                    {FLEET_MODELS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 block mb-1">
                    Car Registration Number *
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MH 01 AB 1234"
                    value={carRegistrationNumber}
                    onChange={(e) => setCarRegistrationNumber(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white uppercase"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {enquiry.driverName ? (
                  <p className="text-xs text-emerald-700 font-semibold">
                    Current: {enquiry.vendorName ? `Vendor: ${enquiry.vendorName} · ` : ''}
                    {enquiry.driverName} ({enquiry.driverMobile}) · {enquiry.assignedVehicleModel} [
                    {enquiry.carRegistrationNumber}]
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">No driver assigned yet.</p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2.5 rounded-xl bg-[#211A14] hover:bg-[#493323] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Assign Driver
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: BILLING & DRIVER DUTY SLIPS */}
          {activeTab === 'billing' && (
            <div className="space-y-4">
              {/* 2-Step Sub-Flow: Step 1 Driver Duty Slip -> Step 2 Billing Section */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBillingStep('duty-slip')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      billingStep === 'duty-slip'
                        ? 'bg-[#211A14] text-[#FAF6F0]'
                        : 'text-[#493323] hover:bg-white'
                    }`}
                  >
                    1. Driver Duty Slip ({dutySlips.length})
                  </button>
                  <span className="text-xs text-[#817466]">→</span>
                  <button
                    type="button"
                    onClick={() => setBillingStep('invoice')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      billingStep === 'invoice'
                        ? 'bg-[#211A14] text-[#FAF6F0]'
                        : 'text-[#493323] hover:bg-white'
                    }`}
                  >
                    2. Billing Section (Invoice)
                  </button>
                </div>
                {billingStep === 'duty-slip' ? (
                  <button
                    type="button"
                    onClick={() => setBillingStep('invoice')}
                    className="px-3 py-1.5 rounded-xl border border-[#C49A65] text-[#493323] hover:bg-[#C49A65]/15 text-xs font-semibold cursor-pointer"
                  >
                    Go to Billing Section →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBillingStep('duty-slip')}
                    className="px-3 py-1.5 rounded-xl border border-[#E2D6C3] text-[#493323] hover:bg-white text-xs font-semibold cursor-pointer"
                  >
                    ← Back to Driver Duty Slip
                  </button>
                )}
              </div>

              {/* STEP 2: Billing Section */}
              {billingStep === 'invoice' && (
              <form
                onSubmit={handleSaveBilling}
                className="p-5 rounded-2xl border border-[#E2D6C3] bg-white space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-[#C49A65]" />
                    <h4 className="font-display font-bold text-base text-[#211A14]">
                      Trip Billing & Invoice
                    </h4>
                  </div>
                  {billing && (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FAF6F0] border border-[#E2D6C3] text-[#211A14]">
                      Invoice: {billing.invoiceNumber}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Base Charge (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={baseCharge}
                      onChange={(e) => setBaseCharge(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Extra KM (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={extraKmCharge}
                      onChange={(e) => setExtraKmCharge(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Extra Hours (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={extraHourCharge}
                      onChange={(e) => setExtraHourCharge(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Toll & Parking (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={tollParking}
                      onChange={(e) => setTollParking(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Other Charges (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={otherCharges}
                      onChange={(e) => setOtherCharges(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Discount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={billingDiscount}
                      onChange={(e) => setBillingDiscount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Tax / GST (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={taxAmount}
                      onChange={(e) => setTaxAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Paid Amount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
                  <label className="block">
                    <span className="font-semibold text-slate-600 block mb-1">Payment Status</span>
                    <select
                      value={paymentStatus}
                      onChange={(e) =>
                        setPaymentStatus(e.target.value as 'Pending' | 'Partial' | 'Paid')
                      }
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Partial">Partial</option>
                      <option value="Paid">Paid</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="font-semibold text-slate-600 block mb-1">Billing Notes</span>
                    <input
                      type="text"
                      placeholder="Invoice / payment remarks"
                      value={billingNotes}
                      onChange={(e) => setBillingNotes(e.target.value)}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                  </label>
                </div>

                <div className="pt-3 border-t border-[#E2D6C3] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      Balance Due: ₹{Math.max(0, calculatedInvoiceTotal - paidAmount).toLocaleString('en-IN')}
                    </p>
                    <p className="text-base font-bold text-[#211A14]">
                      Invoice Total: ₹{calculatedInvoiceTotal.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBillPreviewOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2D6C3] bg-[#FAF6F0] text-[#211A14] hover:bg-[#E9D3B3]/40 text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#C49A65]" />
                      <span>{billPreviewOpen ? 'Hide Preview' : 'Bill Preview'}</span>
                    </button>
                    {billing && (
                      <button
                        type="button"
                        onClick={() => downloadBillingInvoicePdf(enquiry, billing, dutySlips, settings)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#C49A65] text-[#493323] hover:bg-[#C49A65]/15 text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#C49A65]" />
                        <span>Print / Save PDF</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2.5 rounded-xl bg-[#211A14] hover:bg-[#493323] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {billPreviewOpen && (
                  <div className="mt-4 rounded-2xl border-2 border-[#C49A65] bg-white overflow-hidden shadow-md text-xs">
                    {/* Branded Invoice Header */}
                    <div className="bg-[#211A14] text-[#FAF6F0] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-display font-bold text-base tracking-wide">
                          {settings.brandName || 'CARINN SERVICES'}
                        </p>
                        <p className="text-[10px] tracking-[0.18em] uppercase text-[#E9D3B3]">
                          {settings.tagline || 'CARE FOR EVERY RIDE'} · {settings.coverage || 'PAN India'}
                        </p>
                        <p className="text-[11px] text-[#FAF6F0]/75 mt-0.5">
                          {settings.phone} · {settings.primaryEmail}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#C49A65]">
                          {billing ? 'Trip Invoice' : 'Bill Preview (Draft)'}
                        </p>
                        <p className="font-bold text-sm">{billing?.invoiceNumber || 'DRAFT-PREVIEW'}</p>
                        <p className="text-[11px] text-[#E9D3B3]">
                          Date: {(billing?.updatedAt || new Date().toISOString()).slice(0, 10)}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 space-y-4">
                      {/* Customer & Trip Summary */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3]">
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Customer & Booking
                          </p>
                          <p className="font-bold text-[#211A14]">
                            {enquiry.customerName} ({enquiry.id})
                          </p>
                          <p className="text-slate-600">{enquiry.customerMobile}</p>
                          <p className="text-slate-600 break-all">{enquiry.customerEmail || '—'}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Journey & Vehicle
                          </p>
                          <p className="font-semibold text-[#211A14]">
                            {enquiry.pickupLocation || 'TBD'} → {enquiry.dropLocation || 'TBD'}
                          </p>
                          <p className="text-slate-600">
                            {enquiry.pickupDate || 'Flexible'} {enquiry.pickupTime || ''}
                          </p>
                          <p className="text-slate-600">
                            {enquiry.assignedVehicleModel || enquiry.vehicleName}
                            {enquiry.carRegistrationNumber ? ` [${enquiry.carRegistrationNumber}]` : ''}
                            {enquiry.driverName ? ` · Driver: ${enquiry.driverName}` : ''}
                          </p>
                        </div>
                      </div>

                      {/* Duty Slip Summary */}
                      {dutySlips.length > 0 && (
                        <div className="p-3 rounded-xl border border-[#E2D6C3] space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Duty Slip Summary
                          </p>
                          {dutySlips.map((s) => (
                            <p key={s.id} className="text-slate-700">
                              <strong>{s.slipNumber}</strong> · {s.driverName} ({s.vehicleNumber}) · KM:{' '}
                              {s.startKm} → {s.endKm} ({s.totalKm} km) · {s.startTime || '—'} to{' '}
                              {s.endTime || '—'}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Charges Breakdown */}
                      <div className="border border-[#E2D6C3] rounded-xl overflow-hidden">
                        <div className="bg-[#FAF6F0] px-3 py-2 font-bold text-[#211A14] flex justify-between border-b border-[#E2D6C3]">
                          <span>Charge Description</span>
                          <span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-[#E2D6C3]/60">
                          {(
                            [
                              ['Base Charge', baseCharge],
                              ['Extra KM Charge', extraKmCharge],
                              ['Extra Hour Charge', extraHourCharge],
                              ['Toll & Parking', tollParking],
                              ['Other Charges', otherCharges],
                              ['Tax / GST', taxAmount],
                              ['Discount', -billingDiscount],
                            ] as Array<[string, number]>
                          )
                            .filter(([label, amt]) => amt !== 0 || label === 'Base Charge')
                            .map(([label, amt]) => (
                              <div key={label} className="px-3 py-2 flex justify-between text-slate-700">
                                <span>{label}</span>
                                <span className="font-semibold">
                                  {amt < 0 ? '-' : ''}₹{Math.abs(amt).toLocaleString('en-IN')}
                                </span>
                              </div>
                            ))}
                        </div>
                        <div className="bg-[#FAF6F0] px-3 py-2.5 border-t border-[#C49A65]/40 space-y-1">
                          <div className="flex justify-between font-bold text-sm text-[#211A14]">
                            <span>Invoice Total</span>
                            <span>₹{calculatedInvoiceTotal.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex justify-between text-slate-600">
                            <span>Paid Amount</span>
                            <span>₹{paidAmount.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex justify-between font-bold text-amber-800">
                            <span>Balance Due ({paymentStatus})</span>
                            <span>
                              ₹{Math.max(0, calculatedInvoiceTotal - paidAmount).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      </div>

                      {billingNotes && (
                        <p className="text-[11px] text-slate-600">
                          <strong>Notes:</strong> {billingNotes}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const previewRecord = billing || {
                              id: 'PREVIEW',
                              bookingId: enquiry.id,
                              invoiceNumber: 'DRAFT-PREVIEW',
                              baseCharge,
                              extraKmCharge,
                              extraHourCharge,
                              tollParking,
                              otherCharges,
                              discount: billingDiscount,
                              taxAmount,
                              totalAmount: calculatedInvoiceTotal,
                              paidAmount,
                              paymentStatus,
                              notes: billingNotes,
                              updatedBy: 'admin',
                              updatedAt: new Date().toISOString(),
                            };
                            downloadBillingInvoicePdf(enquiry, previewRecord, dutySlips, settings);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </form>
              )}

              {/* STEP 1: Driver Duty Slips Section */}
              {billingStep === 'duty-slip' && (
              <div className="p-5 rounded-2xl border border-[#E2D6C3] bg-[#FAF6F0] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-[#C49A65]" />
                    <h4 className="font-display font-bold text-base text-[#211A14]">
                      Driver Duty Slips
                    </h4>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {dutySlips.length} slip(s) attached
                  </span>
                </div>

                <form onSubmit={handleCreateDutySlip} className="p-4 rounded-xl bg-white border border-[#E2D6C3] space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">Driver Name *</span>
                      <input
                        type="text"
                        required
                        value={slipDriverName}
                        onChange={(e) => setSlipDriverName(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">Vehicle Number *</span>
                      <input
                        type="text"
                        required
                        value={slipVehicleNumber}
                        onChange={(e) => setSlipVehicleNumber(e.target.value.toUpperCase())}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 uppercase"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">Driver Signature / Name</span>
                      <input
                        type="text"
                        placeholder="Signed by driver"
                        value={driverSignature}
                        onChange={(e) => setDriverSignature(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">Start KM</span>
                      <input
                        type="number"
                        min={0}
                        value={startKm}
                        onChange={(e) => setStartKm(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">End KM</span>
                      <input
                        type="number"
                        min={0}
                        value={endKm}
                        onChange={(e) => setEndKm(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                      />
                    </label>
                    <div className="flex flex-col justify-end">
                      <div className="rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] px-3 py-2 font-semibold text-[#211A14]">
                        Total KM: {Math.max(0, endKm - startKm)} km
                      </div>
                    </div>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">Start Time</span>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">End Time</span>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-600 block mb-1">
                        Attach Slip (Image / PDF)
                      </span>
                      <label className="flex items-center gap-2 rounded-xl border border-dashed border-[#C49A65] px-3 py-2 cursor-pointer hover:bg-[#FAF6F0]">
                        <Upload className="w-3.5 h-3.5 text-[#C49A65] shrink-0" />
                        <span className="truncate text-slate-600">
                          {attachmentName || 'Choose file (max 2MB)'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={handleSlipFileChange}
                          className="hidden"
                        />
                      </label>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={driverVerified}
                        onChange={(e) => setDriverVerified(e.target.checked)}
                        className="rounded border-[#C49A65]"
                      />
                      <span className="font-semibold text-slate-700">Driver Verified</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Duty slip remarks (optional)"
                      value={slipRemarks}
                      onChange={(e) => setSlipRemarks(e.target.value)}
                      className="flex-1 min-w-[180px] rounded-xl border border-[#E2D6C3] px-3 py-2"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold cursor-pointer"
                    >
                      Save Duty Slip & Go to Billing
                    </button>
                  </div>
                </form>

                {dutySlips.length > 0 && (
                  <div className="space-y-2">
                    {dutySlips.map((slip) => (
                      <div
                        key={slip.id}
                        className="p-3 rounded-xl bg-white border border-[#E2D6C3] flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#211A14]">
                            {slip.slipNumber} · {slip.driverName} ({slip.vehicleNumber})
                          </p>
                          <p className="text-slate-600">
                            KM: {slip.startKm} → {slip.endKm} ({slip.totalKm} km) · Time:{' '}
                            {slip.startTime || '—'} to {slip.endTime || '—'}
                            {slip.driverVerified ? ' · Driver Verified' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingSlip(slip)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2D6C3] hover:bg-[#FAF6F0] font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#C49A65]" />
                            <span>View Slip</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteDutySlip(slip.id)}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete Duty Slip"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {viewingSlip && (
                  <div className="p-4 rounded-xl bg-white border-2 border-[#C49A65] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-[#211A14]">
                        Duty Slip Preview — {viewingSlip.slipNumber}
                      </p>
                      <button
                        type="button"
                        onClick={() => setViewingSlip(null)}
                        className="text-slate-500 hover:text-[#211A14] font-semibold cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <p>
                      Driver: <strong>{viewingSlip.driverName}</strong> | Vehicle:{' '}
                      <strong>{viewingSlip.vehicleNumber}</strong> | Signature:{' '}
                      <strong>{viewingSlip.driverSignature || 'N/A'}</strong>
                    </p>
                    <p>
                      Reading: {viewingSlip.startKm} km → {viewingSlip.endKm} km (Total{' '}
                      {viewingSlip.totalKm} km) | Timing: {viewingSlip.startTime || '—'} –{' '}
                      {viewingSlip.endTime || '—'}
                    </p>
                    {viewingSlip.attachmentData && (
                      <div className="pt-2">
                        {viewingSlip.attachmentData.startsWith('data:image/') ? (
                          <img
                            src={viewingSlip.attachmentData}
                            alt={viewingSlip.attachmentName || 'Duty slip attachment'}
                            className="max-h-64 rounded-lg border border-[#E2D6C3]"
                          />
                        ) : (
                          <a
                            href={viewingSlip.attachmentData}
                            download={viewingSlip.attachmentName || `${viewingSlip.slipNumber}.pdf`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#211A14] text-white font-semibold"
                          >
                            Download {viewingSlip.attachmentName || 'Duty Slip'}
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}
            </div>
          )}

          {/* TAB 4: UNIFIED STATUS & FOLLOW-UP HISTORY */}
          {activeTab === 'history' && (
            <div className="p-5 rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-sm text-[#211A14]">
                  Status & Follow-Up History
                </h4>
                <span className="text-[11px] text-slate-500">
                  Unified chronological audit & follow-up timeline
                </span>
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No status changes or follow-up logs recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs max-h-96 overflow-y-auto pr-1">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl bg-white border border-[#E2D6C3] flex flex-wrap items-start justify-between gap-2 text-slate-700"
                    >
                      <div className="space-y-0.5">
                        <p>
                          <strong className="text-[#211A14]">{h.newStatus}</strong>
                          {h.previousStatus && h.previousStatus !== h.newStatus
                            ? ` (from ${h.previousStatus})`
                            : ''}
                          {h.followUpDate ? (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              Follow-Up: {h.followUpDate}
                            </span>
                          ) : null}
                        </p>
                        {h.remarks && <p className="text-slate-600">{h.remarks}</p>}
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {h.changedBy} · {new Date(h.changedAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
};
