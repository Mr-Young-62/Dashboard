import React, { useState, useEffect } from 'react';
import { RphOrder, ProductionStage } from '../types';
import { X, Save, AlertTriangle } from 'lucide-react';
import { motion } from 'motion/react';
import { AVAILABLE_MACHINES } from '../data';

interface OrderFormProps {
  order: RphOrder | null; // null means we are adding a new order
  onClose: () => void;
  onSave: (order: RphOrder) => void;
}

const SUPPLIERS = ['EVA', 'ZHI', 'DAI', 'RUM', 'AWB'];
const YARN_TYPES = [
  "RSV Ne 30'S",
  "TR Ne 50'S",
  "TM Ne 100/2",
  "TR Ne 30'S",
  "TR Ne 40/2",
  "DTY 150D/144 T. HIM"
];
const STAGES: ProductionStage[] = ['RPH', 'PLAN CELUP', 'CELUP', 'HYDROX', 'RF', 'REWINDING', 'PACKING'];

export default function OrderForm({ order, onClose, onSave }: OrderFormProps) {
  const [tglRph, setTglRph] = useState('2026-07-17');
  const [kikc, setKikc] = useState('');
  const [noBenang, setNoBenang] = useState(YARN_TYPES[0]);
  const [wrnBenang, setWrnBenang] = useState('');
  const [qty, setQty] = useState<number>(100);
  const [cone, setCone] = useState<number>(100);
  const [std, setStd] = useState<number>(1);
  const [mc, setMc] = useState(AVAILABLE_MACHINES[0]);
  const [supplier, setSupplier] = useState(SUPPLIERS[0]);
  const [keterangan, setKeterangan] = useState('');
  const [prioritas, setPrioritas] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [stage, setStage] = useState<ProductionStage>('RPH');

  // Load existing order data if editing
  useEffect(() => {
    if (order) {
      setTglRph(order.tglRph);
      setKikc(order.kikc);
      setNoBenang(order.noBenang);
      setWrnBenang(order.wrnBenang);
      setQty(order.qty);
      setCone(order.cone);
      setStd(order.std);
      setMc(order.mc || AVAILABLE_MACHINES[0]);
      setSupplier(order.supplier);
      setKeterangan(order.keterangan || '');
      setPrioritas(order.prioritas);
      setStage(order.stage);
    } else {
      // Clear or default values for new order
      setTglRph('2026-07-17');
      setKikc(`KIKC-${Math.floor(Math.random() * 1000)}`);
      setNoBenang(YARN_TYPES[0]);
      setWrnBenang('');
      setQty(100);
      setCone(100);
      setStd(1);
      setMc('A9');
      setSupplier(SUPPLIERS[0]);
      setKeterangan('');
      setPrioritas('Medium');
      setStage('RPH');
    }
  }, [order]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kikc.trim()) {
      alert('KIKC tidak boleh kosong!');
      return;
    }
    if (!wrnBenang.trim()) {
      alert('Kode Warna Benang tidak boleh kosong!');
      return;
    }

    const savedOrder: RphOrder = {
      id: order?.id || `rph-${Date.now()}`,
      no: order?.no || Math.floor(Math.random() * 1000) + 20,
      tglRph,
      ikt: order?.ikt || "",
      kikc: kikc.toUpperCase(),
      noBenang,
      wrnBenang: wrnBenang.toUpperCase(),
      qty: Number(qty),
      cone: Number(cone),
      std: Number(std),
      mc,
      customer: order?.customer || "",
      supplier,
      keterangan,
      realDye: order?.realDye || "",
      realKg: order?.realKg || 0,
      prioritas,
      stage
    };

    onSave(savedOrder);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" id="order-form-modal">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        id="order-form-card"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500"></span>
            {order ? `Edit Rencana RPH: ${order.kikc}` : 'Tambah RPH'}
          </h3>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
            id="btn-close-modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Tgl RPH */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Tanggal RPH</label>
              <input 
                type="date"
                value={tglRph}
                onChange={(e) => setTglRph(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                required
              />
            </div>

            {/* KIKC */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">KIKC Referensi</label>
              <input 
                type="text"
                value={kikc}
                onChange={(e) => setKikc(e.target.value)}
                placeholder="Contoh: ZZN26G140"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-mono"
                required
              />
            </div>

            {/* No Benang (Yarn Type) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Jenis Benang (No Benang)</label>
              <select 
                value={noBenang}
                onChange={(e) => setNoBenang(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 bg-white"
              >
                {YARN_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {/* Warna Benang */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Kode Warna Benang</label>
              <input 
                type="text"
                value={wrnBenang}
                onChange={(e) => setWrnBenang(e.target.value)}
                placeholder="Contoh: E.C.12.E"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-mono"
                required
              />
            </div>

            {/* Quantity Kg */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Quantity (Kg)</label>
              <input 
                type="number"
                step="0.01"
                min="1"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-mono"
                required
              />
            </div>

            {/* Cone */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Jumlah Cone</label>
              <input 
                type="number"
                min="1"
                value={cone}
                onChange={(e) => setCone(Number(e.target.value))}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-mono"
                required
              />
            </div>

            {/* Standard (STD) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Standard (STD)</label>
              <input 
                type="number"
                step="0.01"
                value={std}
                onChange={(e) => setStd(Number(e.target.value))}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-mono"
                required
              />
            </div>

            {/* Machine */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Alokasi Mesin (M/C)</label>
              <select 
                value={mc}
                onChange={(e) => setMc(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 bg-white"
              >
                {AVAILABLE_MACHINES.map(m => (
                  <option key={m} value={m}>Mesin {m}</option>
                ))}
              </select>
            </div>

            {/* Supplier */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Supplier</label>
              <select 
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 bg-white"
              >
                {SUPPLIERS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Prioritas Kerja</label>
              <div className="flex gap-2 mt-1">
                {(['High', 'Medium', 'Low'] as const).map((p) => {
                  const colors = {
                    High: 'peer-checked:bg-rose-50 peer-checked:border-rose-500 peer-checked:text-rose-700 hover:bg-rose-50/30',
                    Medium: 'peer-checked:bg-amber-50 peer-checked:border-amber-500 peer-checked:text-amber-700 hover:bg-amber-50/30',
                    Low: 'peer-checked:bg-blue-50 peer-checked:border-blue-500 peer-checked:text-blue-700 hover:bg-blue-50/30',
                  };
                  return (
                    <label key={p} className="flex-1 cursor-pointer">
                      <input 
                        type="radio" 
                        name="priority" 
                        value={p} 
                        checked={prioritas === p}
                        onChange={() => setPrioritas(p)}
                        className="sr-only peer" 
                      />
                      <div className={`text-center py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-500 transition-all ${colors[p]}`}>
                        {p}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Production Stage */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Tahap Produksi Saat Ini</label>
              <select 
                value={stage}
                onChange={(e) => setStage(e.target.value as ProductionStage)}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 bg-white font-semibold text-slate-700"
              >
                {STAGES.map(st => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            {/* Keterangan */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Keterangan / Rujukan PKN</label>
              <textarea 
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Contoh: PKN 26S189-26S207/ASP98"
                rows={2}
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-sans"
              />
            </div>

          </div>

          <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex items-start gap-2.5">
            <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={16} />
            <p className="text-xs text-slate-500 leading-relaxed">
              <strong>Info Alokasi Otomatis:</strong> Mengubah alokasi mesin di formulir ini juga akan menautkan order langsung pada <em>Dashboard Order Celup Harian</em> untuk mesin yang dipilih.
            </p>
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button 
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm rounded-xl transition-colors"
            >
              Batal
            </button>
            <button 
              type="submit"
              className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-sm rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer"
            >
              <Save size={16} />
              Simpan Rencana
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
