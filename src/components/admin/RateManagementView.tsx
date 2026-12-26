import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Pencil,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { api } from '../../services/api';
import { EXCEL_CITIES_FALLBACK } from '../../data/excelRates';
import { CityRateRecord, CityWithRates } from '../../types';
import { Modal } from '../ui/Modal';

export const RateManagementView: React.FC = () => {
  const [cities, setCities] = useState<CityWithRates[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Sedan' | 'Innova Crysta'>('All');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add City modal
  const [addCityOpen, setAddCityOpen] = useState(false);
  const [newCityName, setNewCityName] = useState('');
  const [newCityState, setNewCityState] = useState('');

  // Edit Rate modal
  const [editingRate, setEditingRate] = useState<{
    city: CityWithRates;
    category: 'Sedan' | 'Innova Crysta';
    rateId: string;
    transferRate: string;
    package0880Rate: string;
    pointToPointRate: string;
    extraKmRate: string;
    extraHourRate: string;
    reason: string;
  } | null>(null);

  // Excel Preview modal
  const [excelPreview, setExcelPreview] = useState<{
    base64: string;
    filename: string;
    summary: { totalCities: number; missingCells: number; zeroCells: number; duplicateCities: unknown[] };
    previewRows: Array<{
      cityName: string;
      isNewCity: boolean;
      sedan: Record<string, number | null>;
      innovaCrysta: Record<string, number | null>;
      previous: {
        sedan: Record<string, number | null> | null;
        innovaCrysta: Record<string, number | null> | null;
      };
    }>;
  } | null>(null);

  // History modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<{
    imports: Array<{
      id: string;
      filename: string;
      sourceVersion: string;
      importedAt: string;
      importedBy: string;
      totalCities: number;
      successfulRecords: number;
      missingCells: number;
      zeroCells: number;
      importStatus: string;
    }>;
    overrides: Array<{
      id: number;
      cityName: string;
      vehicleCategory: string;
      fieldName: string;
      originalRate: number | null;
      overriddenRate: number | null;
      reason: string;
      adminUsername: string;
      modifiedAt: string;
    }>;
  } | null>(null);

  const loadRates = async () => {
    setLoading(true);
    try {
      const catParam = categoryFilter === 'All' ? '' : categoryFilter;
      const list = await api.v2Rates(search, catParam);
      setCities(list);
    } catch {
      const q = search.trim().toLowerCase();
      const filtered = EXCEL_CITIES_FALLBACK.filter((c) =>
        !q || c.cityName.toLowerCase().includes(q)
      );
      setCities(filtered);
      setBanner(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRates();
  }, [search, categoryFilter]);

  const formatCell = (val: number | null | undefined) => {
    if (val === null || val === undefined) {
      return <span className="text-slate-400 text-[11px]">Unavailable</span>;
    }
    if (Number(val) === 0) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
          ₹0 (Verify)
        </span>
      );
    }
    return <span className="font-semibold text-[#211A14]">₹{Number(val).toLocaleString('en-IN')}</span>;
  };

  const openEditRate = (city: CityWithRates, category: 'Sedan' | 'Innova Crysta', rec: CityRateRecord | null) => {
    const catId = category === 'Sedan' ? 'sedan' : 'innova-crysta';
    setEditingRate({
      city,
      category,
      rateId: rec?.id || `${city.id}:${catId}`,
      transferRate: rec?.transferRate === null || rec?.transferRate === undefined ? '' : String(rec.transferRate),
      package0880Rate: rec?.package0880Rate === null || rec?.package0880Rate === undefined ? '' : String(rec.package0880Rate),
      pointToPointRate: rec?.pointToPointRate === null || rec?.pointToPointRate === undefined ? '' : String(rec.pointToPointRate),
      extraKmRate: rec?.extraKmRate === null || rec?.extraKmRate === undefined ? '' : String(rec.extraKmRate),
      extraHourRate: rec?.extraHourRate === null || rec?.extraHourRate === undefined ? '' : String(rec.extraHourRate),
      reason: '',
    });
  };

  const handleExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      const preview = await api.v2PreviewExcelImport(base64, file.name);
      setExcelPreview({ base64, ...preview });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Excel preview failed' });
    }
  };

  const handleConfirmImport = async () => {
    if (!excelPreview) return;
    try {
      const res = await api.v2ConfirmExcelImport(
        excelPreview.base64,
        excelPreview.filename,
        `Import-${new Date().toISOString().slice(0, 10)}`
      );
      setExcelPreview(null);
      setBanner({
        type: 'ok',
        text: `Imported ${res.totalCities} cities (${res.successfulRecords} rate records, version ${res.version}).`,
      });
      await loadRates();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Import failed' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#211A14]">
            Rate Engine & City Pricing
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Official city-wise Sedan & Innova Crysta rates. Blank = unavailable; ₹0 = requires manual verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              const data = await api.v2RateHistory();
              setHistoryData(data);
              setHistoryOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C3] bg-white text-xs font-semibold text-[#211A14] hover:bg-slate-50 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>Version & Audit History</span>
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C3] bg-white text-xs font-semibold text-[#211A14] hover:bg-slate-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#C49A65]" />
            <span>Import Excel</span>
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleExcelSelect} />
          </label>

          <button
            type="button"
            onClick={() => setAddCityOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#211A14] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C49A65]" />
            <span>Add City</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {banner.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search city or state..."
            className="w-full rounded-xl bg-white border border-[#E2D6C3] pl-10 pr-4 py-2.5 text-sm"
          />
        </div>
        <div className="inline-flex p-1 rounded-xl bg-white border border-[#E2D6C3] self-start">
          {(['All', 'Sedan', 'Innova Crysta'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                categoryFilter === cat ? 'bg-[#211A14] text-white' : 'text-slate-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Rates Table */}
      <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Transfer</th>
                <th className="px-4 py-3">08/80</th>
                <th className="px-4 py-3">Point to Point</th>
                <th className="px-4 py-3">Extra KM</th>
                <th className="px-4 py-3">Extra Hrs</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D6C3]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Loading city rates...
                  </td>
                </tr>
              ) : cities.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No cities match your filter.
                  </td>
                </tr>
              ) : (
                cities.flatMap((city) => {
                  const rows: React.ReactNode[] = [];
                  if (categoryFilter === 'All' || categoryFilter === 'Sedan') {
                    const r = city.sedan;
                    rows.push(
                      <tr key={`${city.id}-sedan`} className={!city.active ? 'opacity-50 bg-slate-50' : ''}>
                        <td className="px-4 py-3 font-bold text-[#211A14]">
                          <div className="flex items-center gap-2">
                            <span>{city.cityName}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.v2ToggleCity(city.id, !city.active);
                                await loadRates();
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                                city.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {city.active ? 'Active' : 'Inactive'}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">Sedan</td>
                        <td className="px-4 py-3">{formatCell(r?.transferRate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.package0880Rate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.pointToPointRate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.extraKmRate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.extraHourRate)}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditRate(city, 'Sedan', r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2D6C3] hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                        </td>
                      </tr>
                    );
                  }
                  if (categoryFilter === 'All' || categoryFilter === 'Innova Crysta') {
                    const r = city.innovaCrysta;
                    rows.push(
                      <tr key={`${city.id}-crysta`} className={!city.active ? 'opacity-50 bg-slate-50' : ''}>
                        <td className="px-4 py-3 font-semibold text-slate-400">
                          {categoryFilter === 'Innova Crysta' ? city.cityName : '↳'}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">Innova Crysta</td>
                        <td className="px-4 py-3">{formatCell(r?.transferRate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.package0880Rate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.pointToPointRate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.extraKmRate)}</td>
                        <td className="px-4 py-3">{formatCell(r?.extraHourRate)}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditRate(city, 'Innova Crysta', r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2D6C3] hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                        </td>
                      </tr>
                    );
                  }
                  return rows;
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add City Modal */}
      <Modal
        open={addCityOpen}
        onClose={() => setAddCityOpen(false)}
        title="Add New City"
        size="sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.v2AddCity(newCityName, newCityState);
            setNewCityName('');
            setNewCityState('');
            setAddCityOpen(false);
            await loadRates();
          }}
          className="space-y-4"
        >
          <label className="block text-xs">
            <span className="font-semibold text-slate-600 block mb-1">City Name *</span>
            <input
              type="text"
              required
              value={newCityName}
              onChange={(e) => setNewCityName(e.target.value)}
              placeholder="e.g., JAIPUR"
              className="w-full rounded-xl border border-[#E2D6C3] px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block text-xs">
            <span className="font-semibold text-slate-600 block mb-1">State (optional)</span>
            <input
              type="text"
              value={newCityState}
              onChange={(e) => setNewCityState(e.target.value)}
              placeholder="e.g., Rajasthan"
              className="w-full rounded-xl border border-[#E2D6C3] px-3.5 py-2.5 text-sm"
            />
          </label>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#211A14] text-white text-sm font-semibold cursor-pointer"
          >
            Save City
          </button>
        </form>
      </Modal>

      {/* Manual Rate Override Modal */}
      <Modal
        open={Boolean(editingRate)}
        onClose={() => setEditingRate(null)}
        title={editingRate ? `Edit ${editingRate.city.cityName} — ${editingRate.category}` : 'Edit Rate'}
        subtitle="Leave blank for unavailable. All manual overrides are audit-logged."
        size="md"
      >
        {editingRate && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const parseOpt = (s: string) => (s.trim() === '' ? null : Number(s));
              await api.v2OverrideRate(editingRate.rateId, {
                transferRate: parseOpt(editingRate.transferRate),
                package0880Rate: parseOpt(editingRate.package0880Rate),
                pointToPointRate: parseOpt(editingRate.pointToPointRate),
                extraKmRate: parseOpt(editingRate.extraKmRate),
                extraHourRate: parseOpt(editingRate.extraHourRate),
                reason: editingRate.reason,
              });
              setEditingRate(null);
              setBanner({ type: 'ok', text: 'Rate override saved and audit-logged.' });
              await loadRates();
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['transferRate', 'Transfer Rate (₹)'],
                  ['package0880Rate', '08/80 Rate (₹)'],
                  ['pointToPointRate', 'Point to Point (₹)'],
                  ['extraKmRate', 'Extra KM (₹)'],
                  ['extraHourRate', 'Extra Hour (₹)'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="block">
                  <span className="font-semibold text-slate-600 block mb-1">{label}</span>
                  <input
                    type="number"
                    min={0}
                    value={editingRate[field]}
                    onChange={(e) => setEditingRate({ ...editingRate, [field]: e.target.value })}
                    placeholder="Blank = Unavailable"
                    className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 text-sm"
                  />
                </label>
              ))}
            </div>
            <label className="block">
              <span className="font-semibold text-slate-600 block mb-1">Override Reason *</span>
              <input
                type="text"
                required
                minLength={3}
                value={editingRate.reason}
                onChange={(e) => setEditingRate({ ...editingRate, reason: e.target.value })}
                placeholder="Reason for manual rate change"
                className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-sm font-semibold cursor-pointer"
            >
              Confirm Rate Override
            </button>
          </form>
        )}
      </Modal>

      {/* Excel Preview & Confirm Modal */}
      <Modal
        open={Boolean(excelPreview)}
        onClose={() => setExcelPreview(null)}
        title={excelPreview ? `Excel Import Preview — ${excelPreview.filename}` : 'Excel Preview'}
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setExcelPreview(null)}
              className="px-4 py-2 rounded-xl border border-[#E2D6C3] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              className="px-5 py-2 rounded-xl bg-[#10B981] text-white text-xs font-semibold cursor-pointer"
            >
              Confirm & Save Rates
            </button>
          </>
        }
      >
        {excelPreview && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3]">
                <span className="text-slate-500 block">Total Cities</span>
                <strong className="text-lg">{excelPreview.summary.totalCities}</strong>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3]">
                <span className="text-slate-500 block">Missing Cells</span>
                <strong className="text-lg">{excelPreview.summary.missingCells}</strong>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <span className="text-amber-700 block">Zero Cells (Verify)</span>
                <strong className="text-lg text-amber-800">{excelPreview.summary.zeroCells}</strong>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3]">
                <span className="text-slate-500 block">Duplicates</span>
                <strong className="text-lg">{excelPreview.summary.duplicateCities.length}</strong>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto border border-[#E2D6C3] rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF6F0] sticky top-0 border-b border-[#E2D6C3]">
                  <tr>
                    <th className="px-3 py-2">City</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Sedan 08/80 (Old → New)</th>
                    <th className="px-3 py-2">Crysta 08/80 (Old → New)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2D6C3]">
                  {excelPreview.previewRows.map((row) => (
                    <tr key={row.cityName}>
                      <td className="px-3 py-2 font-bold">{row.cityName}</td>
                      <td className="px-3 py-2">
                        {row.isNewCity ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                            New
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            Update
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.previous.sedan?.package0880Rate ?? '—'} → {row.sedan.package0880Rate ?? '—'}
                      </td>
                      <td className="px-3 py-2">
                        {row.previous.innovaCrysta?.package0880Rate ?? '—'} → {row.innovaCrysta.package0880Rate ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Rate History & Override Audit Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Rate Import & Override History"
        size="xl"
      >
        {historyData && (
          <div className="space-y-6 text-xs">
            <div>
              <h4 className="font-bold text-sm mb-2">Excel Imports</h4>
              <div className="space-y-2">
                {historyData.imports.map((imp) => (
                  <div key={imp.id} className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] flex justify-between gap-4">
                    <div>
                      <strong>{imp.filename}</strong> ({imp.sourceVersion}) — {imp.totalCities} cities, {imp.successfulRecords} records
                    </div>
                    <span className="text-slate-500">
                      {imp.importedBy} · {new Date(imp.importedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-sm mb-2">Manual Rate Overrides</h4>
              {historyData.overrides.length === 0 ? (
                <p className="text-slate-500">No manual overrides recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {historyData.overrides.map((ov) => (
                    <div key={ov.id} className="p-3 rounded-xl bg-white border border-[#E2D6C3] flex justify-between gap-4">
                      <div>
                        <strong>{ov.cityName}</strong> ({ov.vehicleCategory}) · {ov.fieldName}: {ov.originalRate ?? 'Unavailable'} → {ov.overriddenRate ?? 'Unavailable'}
                        <p className="text-slate-500 mt-0.5">Reason: {ov.reason}</p>
                      </div>
                      <span className="text-slate-400 shrink-0">
                        {ov.adminUsername} · {new Date(ov.modifiedAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
