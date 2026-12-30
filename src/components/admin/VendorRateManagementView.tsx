import React, { useEffect, useState } from 'react';
import { Building2, Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api } from '../../services/api';
import { CityWithRates, VendorRateRecord } from '../../types';
import { Modal } from '../ui/Modal';

interface VendorRateManagementViewProps {
  cities: CityWithRates[];
}

export const VendorRateManagementView: React.FC<VendorRateManagementViewProps> = ({ cities }) => {
  const [items, setItems] = useState<VendorRateRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorRateRecord | null>(null);
  const [vendorName, setVendorName] = useState('');
  const [cityName, setCityName] = useState('');
  const [vehicleCategory, setVehicleCategory] = useState('Sedan');
  const [serviceType, setServiceType] = useState('Transfer 08/80');
  const [baseRate, setBaseRate] = useState(0);
  const [extraKmRate, setExtraKmRate] = useState(0);
  const [extraHourRate, setExtraHourRate] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importVendorName, setImportVendorName] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const loadRates = async () => {
    setLoading(true);
    try {
      const data = await api.v2VendorRates(search);
      setItems(data);
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load vendor rates' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRates();
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setVendorName('');
    setCityName(cities[0]?.cityName || 'Mumbai');
    setVehicleCategory('Sedan');
    setServiceType('Transfer 08/80');
    setBaseRate(0);
    setExtraKmRate(0);
    setExtraHourRate(0);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (item: VendorRateRecord) => {
    setEditing(item);
    setVendorName(item.vendorName);
    setCityName(item.cityName);
    setVehicleCategory(item.vehicleCategory);
    setServiceType(item.serviceType);
    setBaseRate(Number(item.baseRate || 0));
    setExtraKmRate(Number(item.extraKmRate || 0));
    setExtraHourRate(Number(item.extraHourRate || 0));
    setNotes(item.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        vendorName: vendorName.trim(),
        cityName: cityName.trim(),
        vehicleCategory,
        serviceType,
        baseRate,
        extraKmRate,
        extraHourRate,
        notes: notes.trim(),
      };
      if (editing) {
        await api.v2UpdateVendorRate(editing.id, payload);
        setBanner({ type: 'ok', text: `Updated vendor rate for ${payload.vendorName}.` });
      } else {
        await api.v2CreateVendorRate(payload);
        setBanner({ type: 'ok', text: `Added vendor rate for ${payload.vendorName}.` });
      }
      setModalOpen(false);
      await loadRates();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save vendor rate' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: VendorRateRecord) => {
    setBanner(null);
    try {
      await api.v2DeleteVendorRate(item.id);
      setBanner({ type: 'ok', text: `Removed vendor rate for ${item.vendorName}.` });
      await loadRates();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete vendor rate' });
    }
  };

  const handleDownloadTemplate = () => {
    const csv = [
      'Vendor Name,City,Vehicle Category,Service Type,Base Rate,Extra KM Rate,Extra Hour Rate,Notes',
      'Carinn Fleet Partner,Mumbai,Sedan,Transfer 08/80,2500,18,250,Toll & parking extra',
      'Carinn Fleet Partner,Pune,Innova Crysta,Transfer 08/80,3800,24,350,',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vendor-rates-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      setBanner({ type: 'err', text: 'Please select an Excel (.xlsx, .xls) or CSV file.' });
      return;
    }
    setImporting(true);
    setBanner(null);
    try {
      const buf = await importFile.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      const res = await api.v2ImportVendorRates(base64, importFile.name, importVendorName.trim());
      setBanner({
        type: 'ok',
        text: `Imported ${res.importedCount} vendor rate(s)${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''
        }.`,
      });
      setImportOpen(false);
      setImportFile(null);
      setImportVendorName('');
      await loadRates();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Import failed' });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#211A14]">
            Vendor Rate Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage city-wise fleet partner & vendor tariffs for Sedan, SUV, and Innova Crysta duties.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E2D6C3] bg-white hover:bg-[#FAF6F0] text-[#211A14] text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#C49A65]" />
            <span>Import Excel / CSV</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Vendor Rate</span>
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

      <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search vendor, city, vehicle, service..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-[#E2D6C3] pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">{items.length} vendor rate(s)</span>
      </div>

      <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Vendor Name</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Vehicle Category</th>
                <th className="px-4 py-3">Service Type</th>
                <th className="px-4 py-3">Base Rate</th>
                <th className="px-4 py-3">Extra KM</th>
                <th className="px-4 py-3">Extra Hour</th>
                <th className="px-4 py-3">Notes</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D6C3]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Loading vendor rates...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No vendor rates configured yet. Click "Add Vendor Rate" to create one.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF6F0]">
                    <td className="px-4 py-3 font-bold text-[#211A14]">
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#C49A65]" />
                        {item.vendorName}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{item.cityName}</td>
                    <td className="px-4 py-3">{item.vehicleCategory}</td>
                    <td className="px-4 py-3">{item.serviceType}</td>
                    <td className="px-4 py-3 font-bold text-emerald-700">
                      ₹{Number(item.baseRate || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">₹{Number(item.extraKmRate || 0).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3">₹{Number(item.extraHourRate || 0).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 text-slate-500 max-w-[180px] truncate">{item.notes || '—'}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2D6C3] hover:bg-white font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3 text-[#C49A65]" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="inline-flex items-center p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete Vendor Rate"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Vendor Rate' : 'Add Vendor Rate'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block sm:col-span-2">
              <span className="font-semibold text-slate-600 block mb-1">Vendor Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Carinn Fleet Partner"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">City *</span>
              <input
                type="text"
                required
                list="carinn-vendor-cities"
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
              <datalist id="carinn-vendor-cities">
                {cities.map((c) => (
                  <option key={c.id} value={c.cityName} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Vehicle Category *</span>
              <select
                value={vehicleCategory}
                onChange={(e) => setVehicleCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
              >
                <option value="Sedan">Sedan</option>
                <option value="Innova Crysta">Innova Crysta</option>
                <option value="SUV">SUV</option>
              </select>
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Service Type *</span>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
              >
                <option value="Transfer">Transfer</option>
                <option value="Transfer 08/80">Transfer 08/80</option>
                <option value="Point to Point">Point to Point</option>
                <option value="Outstation">Outstation</option>
              </select>
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Base Rate (₹) *</span>
              <input
                type="number"
                min={0}
                required
                value={baseRate}
                onChange={(e) => setBaseRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Extra KM Rate (₹)</span>
              <input
                type="number"
                min={0}
                value={extraKmRate}
                onChange={(e) => setExtraKmRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Extra Hour Rate (₹)</span>
              <input
                type="number"
                min={0}
                value={extraHourRate}
                onChange={(e) => setExtraHourRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="font-semibold text-slate-600 block mb-1">Notes</span>
              <input
                type="text"
                placeholder="Optional vendor terms or driver allowance"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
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
              {saving ? 'Saving...' : 'Save Vendor Rate'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Vendor Rates (Excel / CSV)"
        size="md"
      >
        <form onSubmit={handleImportSubmit} className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] space-y-2">
            <p className="text-slate-700">
              Upload an <strong>.xlsx</strong>, <strong>.xls</strong>, or <strong>.csv</strong> file with columns:{' '}
              <code>Vendor Name</code>, <code>City</code>, <code>Vehicle Category</code>,{' '}
              <code>Service Type</code>, <code>Base Rate</code>, <code>Extra KM Rate</code>,{' '}
              <code>Extra Hour Rate</code>, <code>Notes</code>.
            </p>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-[#493323] font-semibold underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#C49A65]" />
              <span>Download Sample CSV Template</span>
            </button>
          </div>

          <label className="block">
            <span className="font-semibold text-slate-600 block mb-1">
              Default Vendor Name (used if column is missing)
            </span>
            <input
              type="text"
              placeholder="e.g. Carinn Fleet Partner"
              value={importVendorName}
              onChange={(e) => setImportVendorName(e.target.value)}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-600 block mb-1">Select Excel / CSV File *</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              required
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
            />
          </label>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E2D6C3] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing || !importFile}
              className="px-4 py-2 rounded-xl bg-[#211A14] hover:bg-[#493323] disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              {importing ? 'Importing...' : 'Import Vendor Rates'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
