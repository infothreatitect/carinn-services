import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api } from '../../services/api';
import {
  INITIAL_VENDOR_TARIFF_ROWS,
  VENDOR_TARIFF_META,
  VendorTariffRow,
} from '../../data/vendorTariffData';
import { Modal } from '../ui/Modal';

export const VendorTariffView: React.FC = () => {
  const [rows, setRows] = useState<VendorTariffRow[]>(INITIAL_VENDOR_TARIFF_ROWS);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorTariffRow | null>(null);
  const [form, setForm] = useState<Omit<VendorTariffRow, 'id'>>({
    srNo: 62,
    city: '',
    vehicleType: 'Dzire/Etios',
    localFullDay: '',
    localExtraKm: '',
    localExtraHrs: '',
    localNightCharge: '300',
    outstationFullDay: '',
    outstationPerKm: '',
    driverAllowance: '300',
    remarks: '',
  });
  const [saving, setSaving] = useState(false);

  const loadTariff = async () => {
    setLoading(true);
    try {
      let data = await api.v2VendorTariffList();
      if (data.length === 0) {
        const seeded = await api.v2VendorTariffSeed(INITIAL_VENDOR_TARIFF_ROWS);
        if (Array.isArray(seeded.rows) && seeded.rows.length > 0) {
          data = seeded.rows as VendorTariffRow[];
        }
      }
      if (data.length > 0) {
        setRows(data);
      }
    } catch {
      setRows(INITIAL_VENDOR_TARIFF_ROWS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTariff();
  }, []);

  const uniqueCities = useMemo(
    () => Array.from(new Set(rows.map((r) => r.city))).sort((a, b) => a.localeCompare(b)),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (cityFilter && r.city !== cityFilter) return false;
      if (!q) return true;
      return (
        r.city.toLowerCase().includes(q) ||
        r.vehicleType.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q) ||
        String(r.srNo).includes(q)
      );
    });
  }, [rows, search, cityFilter]);

  const openCreate = () => {
    setEditing(null);
    const maxSr = rows.reduce((m, r) => Math.max(m, r.srNo), 0);
    setForm({
      srNo: maxSr + 1,
      city: '',
      vehicleType: 'Dzire/Etios',
      localFullDay: '2400',
      localExtraKm: '15',
      localExtraHrs: '180',
      localNightCharge: '300',
      outstationFullDay: '4500',
      outstationPerKm: '15',
      driverAllowance: '300',
      remarks: '',
    });
    setModalOpen(true);
  };

  const openEdit = (row: VendorTariffRow) => {
    setEditing(row);
    setForm({
      srNo: row.srNo,
      city: row.city,
      vehicleType: row.vehicleType,
      localFullDay: row.localFullDay,
      localExtraKm: row.localExtraKm,
      localExtraHrs: row.localExtraHrs,
      localNightCharge: row.localNightCharge,
      outstationFullDay: row.outstationFullDay,
      outstationPerKm: row.outstationPerKm,
      driverAllowance: row.driverAllowance,
      remarks: row.remarks,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      if (editing) {
        await api.v2VendorTariffUpdate(editing.id, form);
        setBanner({ type: 'ok', text: `Updated ${form.city} (${form.vehicleType}).` });
      } else {
        await api.v2VendorTariffCreate(form);
        setBanner({ type: 'ok', text: `Added ${form.city} (${form.vehicleType}).` });
      }
      setModalOpen(false);
      await loadTariff();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save row' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: VendorTariffRow) => {
    setBanner(null);
    try {
      await api.v2VendorTariffDelete(row.id);
      setBanner({ type: 'ok', text: `Deleted ${row.city} — ${row.vehicleType}.` });
      await loadTariff();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete row' });
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      const res = await api.v2VendorTariffImport(base64);
      setBanner({ type: 'ok', text: `Imported ${res.importedCount} vendor tariff rows from ${file.name}.` });
      await loadTariff();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Excel import failed' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header matching attached Excel sheet */}
      <div className="rounded-2xl bg-[#211A14] text-[#FAF6F0] p-5 border border-[#C49A65]/30 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C49A65]">
            {VENDOR_TARIFF_META.title}
          </p>
          <h1 className="font-display font-bold text-xl sm:text-2xl mt-0.5 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#C49A65]" />
            <span>{VENDOR_TARIFF_META.vendorName}</span>
          </h1>
          <p className="text-xs text-[#E9D3B3]/80 mt-1">{VENDOR_TARIFF_META.address}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#C49A65]" />
            <span>Import Excel (.xlsx)</span>
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportExcel} />
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Tariff Row</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search city, vehicle type, remarks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-[#E2D6C3] pl-9 pr-3 py-2"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
          >
            <option value="">All Cities ({uniqueCities.length})</option>
            {uniqueCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <span className="text-slate-500 font-semibold">
          Showing {filteredRows.length} of {rows.length} tariff rows
        </span>
      </div>

      {/* Excel-Structured Pan India Tariff Table */}
      <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
        <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 text-[10px] uppercase">
              <tr className="bg-[#211A14] text-[#FAF6F0]">
                <th rowSpan={2} className="px-3 py-2.5 border-r border-white/10">
                  Sr. No.
                </th>
                <th rowSpan={2} className="px-3 py-2.5 border-r border-white/10">
                  Useage City
                </th>
                <th rowSpan={2} className="px-3 py-2.5 border-r border-white/10 min-w-[190px]">
                  Type Of Vehicle
                </th>
                <th colSpan={4} className="px-3 py-2 text-center bg-[#493323] border-r border-white/10">
                  LOCAL DUTY
                </th>
                <th colSpan={3} className="px-3 py-2 text-center bg-[#3B2B1E] border-r border-white/10">
                  OUTSTATION DUTY
                </th>
                <th rowSpan={2} className="px-3 py-2.5 border-r border-white/10 min-w-[180px]">
                  Remarks
                </th>
                <th rowSpan={2} className="px-3 py-2.5 text-right">
                  Actions
                </th>
              </tr>
              <tr className="bg-[#FAF6F0] text-[#211A14] border-b border-[#E2D6C3]">
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Full Day (8Hrs/80 Km)</th>
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Extra Km</th>
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Extra Hrs.</th>
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Night Charge (10PM–6AM)</th>
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Full Day (300 KM/Day)</th>
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Outstation Per/km</th>
                <th className="px-3 py-2 border-r border-[#E2D6C3]">Driver Allowance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D6C3]">
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                    Loading Pan-India vendor tariff sheet...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                    No tariff rows match the filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF6F0]">
                    <td className="px-3 py-2.5 font-semibold text-slate-500">{row.srNo}</td>
                    <td className="px-3 py-2.5 font-bold text-[#211A14] whitespace-nowrap">
                      {row.city}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#493323]">{row.vehicleType}</td>
                    <td className="px-3 py-2.5 font-semibold text-emerald-700">
                      {row.localFullDay || '—'}
                    </td>
                    <td className="px-3 py-2.5">{row.localExtraKm || '—'}</td>
                    <td className="px-3 py-2.5">{row.localExtraHrs || '—'}</td>
                    <td className="px-3 py-2.5">{row.localNightCharge || '—'}</td>
                    <td className="px-3 py-2.5 font-semibold text-[#211A14]">
                      {row.outstationFullDay || '—'}
                    </td>
                    <td className="px-3 py-2.5">{row.outstationPerKm || '—'}</td>
                    <td className="px-3 py-2.5">{row.driverAllowance || '—'}</td>
                    <td className="px-3 py-2.5 text-slate-600">{row.remarks || '—'}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2D6C3] hover:bg-white cursor-pointer"
                        title="Edit row"
                      >
                        <Pencil className="w-3 h-3 text-[#C49A65]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row)}
                        className="inline-flex items-center p-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete row"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Notes from Excel */}
      <div className="rounded-2xl bg-[#FAF6F0] border border-[#E2D6C3] p-4 space-y-1.5 text-xs">
        <p className="font-bold text-[#211A14] uppercase tracking-wider text-[11px]">Notes :-</p>
        {VENDOR_TARIFF_META.notes.map((n) => (
          <p key={n} className="text-slate-700">
            &gt; {n}
          </p>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Tariff — ${editing.city}` : 'Add Vendor Tariff Row'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Sr. No.</span>
              <input
                type="number"
                min={1}
                value={form.srNo}
                onChange={(e) => setForm({ ...form, srNo: Number(e.target.value) || 1 })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Useage City *</span>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Type Of Vehicle *</span>
              <input
                type="text"
                required
                value={form.vehicleType}
                onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Local Full Day (8Hrs/80 Km)</span>
              <input
                type="text"
                value={form.localFullDay}
                onChange={(e) => setForm({ ...form, localFullDay: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Local Extra Km</span>
              <input
                type="text"
                value={form.localExtraKm}
                onChange={(e) => setForm({ ...form, localExtraKm: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Local Extra Hrs.</span>
              <input
                type="text"
                value={form.localExtraHrs}
                onChange={(e) => setForm({ ...form, localExtraHrs: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Night Charge (10PM–6AM)</span>
              <input
                type="text"
                value={form.localNightCharge}
                onChange={(e) => setForm({ ...form, localNightCharge: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Outstation Full Day (300 KM)</span>
              <input
                type="text"
                value={form.outstationFullDay}
                onChange={(e) => setForm({ ...form, outstationFullDay: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Outstation Per/km</span>
              <input
                type="text"
                value={form.outstationPerKm}
                onChange={(e) => setForm({ ...form, outstationPerKm: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Driver Allowance</span>
              <input
                type="text"
                value={form.driverAllowance}
                onChange={(e) => setForm({ ...form, driverAllowance: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="font-semibold text-slate-600 block mb-1">Remarks</span>
              <input
                type="text"
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E2D6C3] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#211A14] hover:bg-[#493323] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
