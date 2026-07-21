import React, { useState, useRef } from 'react';
import { RphOrder, ProductionStage, MachineSlot } from '../types';
import { ArrowRight, ArrowLeft, Search, Download, AlertCircle, Database, RotateCcw, Calendar } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { normalizeToYyyyMmDd } from '../lib/googleSheets';

interface RphTableProps {
  orders: RphOrder[];
  slots: MachineSlot[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  onRefreshFromSheets: () => void;
  isSyncing: boolean;
  user: any;
  onSignOut: () => void;
  onUpdateStage: (id: string, newStage: ProductionStage) => void;
}

const STAGES: ProductionStage[] = ['RPH', 'PLAN CELUP', 'CELUP', 'HYDROX', 'RF', 'REWINDING', 'PACKING'];

// Color configuration for stages to match the Excel sheet's color coding!
const STAGE_COLORS: Record<ProductionStage, { bg: string, text: string, border: string }> = {
  'RPH': { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  'PLAN CELUP': { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
  'CELUP': { bg: 'bg-yellow-50', text: 'text-amber-700', border: 'border-yellow-200' },
  'HYDROX': { bg: 'bg-amber-100/70', text: 'text-amber-800', border: 'border-amber-200' },
  'RF': { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  'REWINDING': { bg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200' },
  'PACKING': { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' }
};

const formatDateIndonesian = (dateStr: string): string => {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const monthsEn = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  const monthsIdShort = [
    'jan', 'feb', 'mar', 'apr', 'mei', 'jun',
    'jul', 'agu', 'sep', 'okt', 'nov', 'des'
  ];
  const monthsEnShort = [
    'jan', 'feb', 'mar', 'apr', 'may', 'jun',
    'jul', 'aug', 'sep', 'oct', 'nov', 'dec'
  ];

  const words = trimmed.split(/[\s\-\/\.]+/).filter(Boolean);
  
  if (words.length === 3) {
    let day = NaN;
    let monthIdx = -1;
    let year = NaN;

    for (let i = 0; i < 3; i++) {
      const part = words[i].toLowerCase();
      const idxId = months.findIndex(m => m.toLowerCase() === part);
      if (idxId !== -1) { monthIdx = idxId; continue; }
      
      const idxEn = monthsEn.findIndex(m => m === part);
      if (idxEn !== -1) { monthIdx = idxEn; continue; }
      
      const idxIdShort = monthsIdShort.findIndex(m => m === part);
      if (idxIdShort !== -1) { monthIdx = idxIdShort; continue; }

      const idxEnShort = monthsEnShort.findIndex(m => m === part);
      if (idxEnShort !== -1) { monthIdx = idxEnShort; continue; }
    }

    if (monthIdx !== -1) {
      const remainingParts = words.filter((_, idx) => {
        const part = words[idx].toLowerCase();
        return (
          months.findIndex(m => m.toLowerCase() === part) === -1 &&
          monthsEn.findIndex(m => m === part) === -1 &&
          monthsIdShort.findIndex(m => m === part) === -1 &&
          monthsEnShort.findIndex(m => m === part) === -1
        );
      });

      if (remainingParts.length === 2) {
        const p0 = parseInt(remainingParts[0], 10);
        const p1 = parseInt(remainingParts[1], 10);
        if (p0 > 1000) {
          year = p0;
          day = p1;
        } else if (p1 > 1000) {
          year = p1;
          day = p0;
        } else {
          day = p0;
          year = p1;
        }
      }
    } else {
      const p0 = parseInt(words[0], 10);
      const p1 = parseInt(words[1], 10);
      const p2 = parseInt(words[2], 10);

      if (p0 > 1000) {
        year = p0;
        monthIdx = p1 - 1;
        day = p2;
      } else if (p2 > 1000) {
        day = p0;
        monthIdx = p1 - 1;
        year = p2;
      }
    }

    if (!isNaN(day) && monthIdx >= 0 && monthIdx < 12 && !isNaN(year)) {
      const paddedDay = String(day).padStart(2, '0');
      return `${paddedDay} ${months[monthIdx]} ${year}`;
    }
  }

  try {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const mIdx = d.getMonth();
      const yr = d.getFullYear();
      return `${day} ${months[mIdx]} ${yr}`;
    }
  } catch (e) {}

  return dateStr;
};

export default function RphTable({ 
  orders, 
  slots,
  selectedDate, 
  setSelectedDate, 
  onRefreshFromSheets, 
  isSyncing, 
  user, 
  onSignOut, 
  onUpdateStage 
}: RphTableProps) {
  const tableDateRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');

  // Filter logic
  const filteredOrders = orders.filter(order => {
    const matchesSearch = 
      order.kikc.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.noBenang.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.wrnBenang.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (order.keterangan || '').toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStage = stageFilter === 'ALL' || order.stage === stageFilter;
    const matchesSupplier = supplierFilter === 'ALL' || order.supplier === supplierFilter;
    const matchesPriority = priorityFilter === 'ALL' || order.prioritas === priorityFilter;
    const matchesDate = selectedDate === 'All' || normalizeToYyyyMmDd(order.tglRph) === normalizeToYyyyMmDd(selectedDate);

    return matchesSearch && matchesStage && matchesSupplier && matchesPriority && matchesDate;
  });

  // Calculate totals for currently displayed rows
  const totalQty = filteredOrders.reduce((sum, o) => sum + o.qty, 0);
  const totalCone = filteredOrders.reduce((sum, o) => sum + o.cone, 0);

  // Dynamic date list for the dropdown filter
  const uniqueDates = Array.from(new Set(orders.map(o => o.tglRph))).filter(Boolean).sort();

  // Dynamic Resume Yarn Type based on the filtered orders to guarantee mathematical consistency
  const activeDateOrders = filteredOrders;

  // Get active slots from "Order Celup" tab that match the currently filtered orders
  const activeDateSlots = slots.filter(s => {
    return filteredOrders.some(o => o.kikc.toUpperCase() === s.kikc.toUpperCase());
  });

  const dynamicResumeMap = new Map<string, { yarnType: string; supplier: string; orderQty: number; scheduledQty: number; realisasiQty: number }>();
  
  activeDateOrders.forEach(o => {
    const key = `${o.noBenang.trim().toUpperCase()}|||${o.supplier.trim().toUpperCase()}`;
    const existing = dynamicResumeMap.get(key);
    
    const isRealisasi = ['CELUP', 'HYDROX', 'RF', 'REWINDING', 'PACKING'].includes(o.stage);
    
    if (existing) {
      existing.orderQty += o.qty;
      if (isRealisasi) existing.realisasiQty += o.qty;
    } else {
      dynamicResumeMap.set(key, {
        yarnType: o.noBenang.trim(),
        supplier: o.supplier.trim(),
        orderQty: o.qty,
        scheduledQty: 0,
        realisasiQty: isRealisasi ? o.qty : 0
      });
    }
  });

  activeDateSlots.forEach(s => {
    const key = `${s.jenisBenang.trim().toUpperCase()}|||${s.supplier.trim().toUpperCase()}`;
    const existing = dynamicResumeMap.get(key);
    
    if (existing) {
      existing.scheduledQty += s.kg;
    } else {
      dynamicResumeMap.set(key, {
        yarnType: s.jenisBenang.trim(),
        supplier: s.supplier.trim(),
        orderQty: 0,
        scheduledQty: s.kg,
        realisasiQty: 0
      });
    }
  });
  
  const resumeWithRealisasi = Array.from(dynamicResumeMap.values()).sort((a, b) => a.yarnType.localeCompare(b.yarnType));

  // Resume Totals
  const totalResumeRph = resumeWithRealisasi.reduce((sum, r) => sum + r.orderQty, 0);
  const totalResumeScheduled = resumeWithRealisasi.reduce((sum, r) => sum + r.scheduledQty, 0);
  const totalResumeRealisasi = resumeWithRealisasi.reduce((sum, r) => sum + r.realisasiQty, 0);

  const handleStageAdvance = (id: string, currentStage: ProductionStage, direction: 'forward' | 'backward') => {
    const currentIndex = STAGES.indexOf(currentStage);
    let newIndex = currentIndex;
    if (direction === 'forward' && currentIndex < STAGES.length - 1) {
      newIndex = currentIndex + 1;
    } else if (direction === 'backward' && currentIndex > 0) {
      newIndex = currentIndex - 1;
    }
    onUpdateStage(id, STAGES[newIndex]);
  };

  const getPriorityBadge = (p: 'High' | 'Medium' | 'Low') => {
    switch (p) {
      case 'High':
        return <span className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-rose-100 text-rose-700 uppercase tracking-wider">High</span>;
      case 'Medium':
        return <span className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-amber-100 text-amber-700 uppercase tracking-wider">Medium</span>;
      case 'Low':
        return <span className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-blue-100 text-blue-700 uppercase tracking-wider">Low</span>;
    }
  };

  const exportCsv = () => {
    const headers = ['No', 'TGL RPH', 'KIKC', 'No Benang', 'Warna', 'Qty (Kg)', 'Cone', 'STD', 'M/C', 'Supplier', 'Stage', 'Keterangan'];
    const rows = filteredOrders.map(o => [
      o.no, o.tglRph, o.kikc, o.noBenang, o.wrnBenang, o.qty, o.cone, o.std, o.mc, o.supplier, o.stage, o.keterangan
    ]);
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `RPH_Yarn_Dyeing_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6" id="rph-table-section">
      
      {/* Filters and Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-3" id="rph-filters-bar">
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
          
          {/* Search Box */}
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Cari KIKC, No Benang, Warna, Keterangan..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
              id="rph-search-input"
            />
          </div>

          {/* Google Sheets Live Connection Badge & Refresh */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button 
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
              title="Ekspor CSV"
              id="btn-export-rph"
            >
              <Download size={14} />
              <span>Ekspor</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 bg-slate-50/80 border border-slate-200/80 pl-2.5 pr-1.5 py-1 rounded-xl">
                <div className="flex flex-col items-end text-[10px]">
                  <span className="font-bold text-slate-700 max-w-[125px] truncate">{user.displayName || user.email}</span>
                  <button 
                    onClick={onSignOut}
                    className="text-[9px] text-rose-500 hover:text-rose-700 font-bold tracking-tight"
                  >
                    Logout
                  </button>
                </div>
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-6 h-6 rounded-full border border-slate-200 shrink-0" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-cyan-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                
                <button 
                  onClick={onRefreshFromSheets}
                  disabled={isSyncing}
                  className={`flex items-center gap-1 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${isSyncing ? 'animate-pulse' : ''}`}
                  id="btn-refresh"
                >
                  <RotateCcw size={12} className={isSyncing ? 'animate-spin' : ''} />
                  <span>{isSyncing ? 'Loading' : 'Refresh'}</span>
                </button>
              </div>
            ) : (
              <button 
                onClick={onRefreshFromSheets}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-md transition-all cursor-pointer"
                id="btn-refresh"
              >
                <Database size={13} />
                <span>Link RPH</span>
              </button>
            )}
          </div>
        </div>

        {/* Filters Grid with Newly Added Tanggal RPH search filter */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-50">
          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Tanggal RPH</label>
            <div className="relative flex items-center w-full min-h-[32px]">
              {/* Display view - click is passed through to input */}
              <div 
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 min-h-[32px] flex items-center justify-between pointer-events-none relative z-0"
                id="filter-date-display"
              >
                <span className="font-semibold text-slate-700 truncate pr-12">
                  {selectedDate === 'All' ? 'Semua Tanggal' : formatDateIndonesian(selectedDate)}
                </span>
                <Calendar size={13} className="text-cyan-500 shrink-0" />
              </div>
              
              {/* Input covers the display view to receive native click events */}
              <input 
                type="date"
                ref={tableDateRef}
                value={selectedDate === 'All' ? '' : selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || 'All')}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10 pointer-events-auto"
                id="filter-date"
              />

              {selectedDate !== 'All' && (
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedDate('All');
                  }}
                  className="absolute right-2 px-1.5 py-0.5 text-[9px] bg-slate-100 hover:bg-slate-200 text-slate-500 rounded font-bold cursor-pointer transition-colors z-20 pointer-events-auto"
                  title="Tampilkan semua tanggal"
                >
                  Semua
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Tahap Produksi</label>
            <select 
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-600 focus:outline-hidden focus:ring-1 focus:ring-cyan-500"
              id="filter-stage"
            >
              <option value="ALL">Semua Tahap</option>
              {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Supplier</label>
            <select 
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-600 focus:outline-hidden focus:ring-1 focus:ring-cyan-500"
              id="filter-supplier"
            >
              <option value="ALL">Semua Supplier</option>
              <option value="EVA">EVA</option>
              <option value="ZHI">ZHI</option>
              <option value="DAI">DAI</option>
              <option value="RUM">RUM</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Prioritas</label>
            <select 
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-600 focus:outline-hidden focus:ring-1 focus:ring-cyan-500"
              id="filter-priority"
            >
              <option value="ALL">Semua Prioritas</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        {/* Rows Counter */}
        <div className="text-[10px] text-slate-400 font-semibold text-right pt-1">
          Menampilkan <span className="text-slate-700 font-bold">{filteredOrders.length}</span> baris rencana RPH PPIC
        </div>
      </div>

      {/* Main Table Card (Without Actions Column) */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden" id="rph-main-table-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="rph-data-table">
            <thead>
              <tr className="bg-cyan-500/10 border-b border-cyan-500/20">
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center">No</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider">TGL RPH</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider font-mono">KIKC</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider">Jns & No Benang (Yarn)</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider">Warna</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-right">Qty (Kg)</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center">Cones</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center">STD</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center">M/C</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center">Supplier</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider">Keterangan</th>
                <th className="py-3 px-3 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center">Prioritas</th>
                <th className="py-3 px-4 text-[10px] font-bold text-cyan-900 uppercase tracking-wider text-center min-w-[200px]">Tahap Kerja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              <AnimatePresence initial={false}>
                {filteredOrders.length > 0 ? (
                  filteredOrders.map((order, idx) => {
                    const stageStyle = STAGE_COLORS[order.stage];
                    return (
                      <motion.tr 
                        key={order.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="hover:bg-slate-50/70 transition-colors align-middle"
                      >
                        {/* No */}
                        <td className="py-3 px-3 text-center text-slate-500 font-medium">{idx + 1}</td>
                        
                        {/* Tanggal */}
                        <td className="py-3 px-3 text-slate-600 font-medium whitespace-nowrap">{formatDateIndonesian(order.tglRph)}</td>
                        
                        {/* KIKC */}
                        <td className="py-3 px-3 font-mono font-bold text-cyan-800 whitespace-nowrap">{order.kikc}</td>
                        
                        {/* No Benang */}
                        <td className="py-3 px-3 font-semibold text-slate-700">{order.noBenang}</td>
                        
                        {/* Warna */}
                        <td className="py-3 px-3 font-mono text-amber-800 font-semibold">{order.wrnBenang}</td>
                        
                        {/* Qty */}
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                          {order.qty.toLocaleString('id-ID', { minimumFractionDigits: 2 })}
                        </td>
                        
                        {/* Cone */}
                        <td className="py-3 px-3 text-center font-mono text-slate-600">{order.cone}</td>
                        
                        {/* STD */}
                        <td className="py-3 px-3 text-center font-mono text-slate-500">{order.std}</td>
                        
                        {/* M/C */}
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-1 bg-slate-100 font-mono font-bold text-slate-700 rounded-md">
                            {order.mc || '-'}
                          </span>
                        </td>
                        
                        {/* Supplier */}
                        <td className="py-3 px-3 text-center font-semibold text-slate-600">{order.supplier}</td>
                        
                        {/* Keterangan */}
                        <td className="py-3 px-3 text-slate-500 truncate max-w-xs" title={order.keterangan}>
                          {order.keterangan || <span className="text-slate-300 italic">-</span>}
                        </td>

                        {/* Prioritas */}
                        <td className="py-3 px-3 text-center">
                          {getPriorityBadge(order.prioritas)}
                        </td>

                        {/* Staging controls */}
                        <td className="py-2 px-4 text-center">
                          <div className="flex items-center justify-center gap-1 bg-slate-50 rounded-lg p-0.5 border border-slate-100 max-w-[210px] mx-auto">
                            <button
                              onClick={() => handleStageAdvance(order.id, order.stage, 'backward')}
                              disabled={order.stage === 'RPH'}
                              className="p-1 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent rounded text-slate-500 transition-colors cursor-pointer"
                              title="Kembali ke tahap sebelumnya"
                            >
                              <ArrowLeft size={12} />
                            </button>
                            <span className={`flex-1 text-[9px] font-bold py-1 px-2 rounded border uppercase tracking-wider text-center select-none ${stageStyle.bg} ${stageStyle.text} ${stageStyle.border}`}>
                              {order.stage}
                            </span>
                            <button
                              onClick={() => handleStageAdvance(order.id, order.stage, 'forward')}
                              disabled={order.stage === 'PACKING'}
                              className="p-1 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent rounded text-slate-500 transition-colors cursor-pointer"
                              title="Lanjut ke tahap berikutnya"
                            >
                              <ArrowRight size={12} />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={13} className="py-12 text-center text-slate-400 font-medium">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <AlertCircle className="text-slate-300" size={32} />
                        <p>Tidak ada rencana RPH yang cocok dengan filter pencarian.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </AnimatePresence>
            </tbody>
            {/* Table Footer Summary */}
            {filteredOrders.length > 0 && (
              <tfoot className="bg-slate-50/80 border-t border-slate-200 font-semibold text-slate-800 font-mono">
                <tr>
                  <td colSpan={5} className="py-3.5 px-3 text-right uppercase text-[10px] font-bold text-slate-500">TOTAL RENCANA FILTERED:</td>
                  <td className="py-3.5 px-3 text-right text-sm font-bold text-cyan-700">
                    {totalQty.toLocaleString('id-ID', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3.5 px-3 text-center text-sm font-bold text-slate-700">
                    {totalCone.toLocaleString('id-ID')}
                  </td>
                  <td colSpan={6}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Bottom Layout: Legend and Resume Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="rph-bottom-layout">
        
        {/* Production Stage Legend */}
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-3">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
            Legenda Tahap Pencelupan
          </h4>
          <p className="text-xs text-slate-400 leading-relaxed">
            Setiap rencana kerja melewati alur stasiun berikut. Klik tombol panah di baris tabel untuk memajukan progres:
          </p>
          <div className="space-y-2 pt-1.5">
            {STAGES.map(s => {
              const info = STAGE_COLORS[s];
              const desc: Record<string, string> = {
                'RPH': 'Rencana Pencelupan Harian dari PPIC',
                'PLAN CELUP': 'Order Dan Alokasi Mesin Celup Dyeing',
                'CELUP': 'Proses pewarnaan/pencelupan di mesin dyeing',
                'HYDROX': 'Proses Peras / Dehidrasi sentrifugal untuk membuang kadar air',
                'RF': 'Proses pengeringan dengan gelombang radio frekuensi suhu terkontrol',
                'REWINDING': 'Proses kelos benang warna ke cone',
                'PACKING': 'Benang siap di packing dan ditimbang untuk kirim ke Gd. PPIC'
              };
              return (
                <div key={s} className="flex items-start gap-3 text-xs">
                  <span className={`w-24 text-[9px] font-bold py-0.5 px-1.5 rounded text-center border uppercase shrink-0 ${info.bg} ${info.text} ${info.border}`}>
                    {s}
                  </span>
                  <span className="text-slate-500 text-[11px] leading-tight">{desc[s]}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dynamic Resume Yarn Type (From Page 1 PDF Bottom Left) - Now fully dynamic based on Date Filter */}
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Resume Yarn Type & Realisasi PPIC {selectedDate !== 'All' ? `(${formatDateIndonesian(selectedDate)})` : '(Semua Tanggal)'}
            </h4>
            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-sm font-semibold">
              Live Real-Time Sync
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse" id="yarn-resume-table">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="py-2 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Resume Yarn Type</th>
                  <th className="py-2 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-center">Supplier</th>
                  <th className="py-2 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">RPH PPIC (Kg)</th>
                  <th className="py-2 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Order YD (Kg)</th>
                  <th className="py-2 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-right">Realisasi (Kg)</th>
                  <th className="py-2 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider text-center min-w-[120px]">Realisasi %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resumeWithRealisasi.length > 0 ? (
                  <>
                    {resumeWithRealisasi.map((row, idx) => {
                      const percent = row.orderQty > 0 ? Math.min(100, Math.round((row.realisasiQty / row.orderQty) * 100)) : 0;
                      const schedPercent = row.orderQty > 0 ? Math.min(100, Math.round((row.scheduledQty / row.orderQty) * 100)) : 0;
                      return (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-semibold text-slate-700">{row.yarnType}</td>
                          <td className="py-2 px-3 text-center text-slate-500 font-medium">{row.supplier}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-600">
                            {row.orderQty.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-cyan-600 font-semibold">
                            {row.scheduledQty.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-600 font-bold">
                            {row.realisasiQty.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2 px-3">
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                                <span>Order: {schedPercent}%</span>
                                <span className="text-emerald-600 font-bold">Real: {percent}%</span>
                              </div>
                              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden relative" title={`Scheduled: ${schedPercent}%, Realisasi: ${percent}%`}>
                                {/* Scheduled light bar */}
                                <div 
                                  className="absolute left-0 top-0 h-full bg-cyan-400 transition-all duration-300" 
                                  style={{ width: `${schedPercent}%` }}
                                />
                                {/* Realisasi dark bar */}
                                <div 
                                  className="absolute left-0 top-0 h-full bg-emerald-500 transition-all duration-300" 
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    
                    {/* TOTAL ROW FOR RESUME TABLE */}
                    {(() => {
                      const totalPercent = totalResumeRph > 0 ? Math.min(100, Math.round((totalResumeRealisasi / totalResumeRph) * 100)) : 0;
                      const totalSchedPercent = totalResumeRph > 0 ? Math.min(100, Math.round((totalResumeScheduled / totalResumeRph) * 100)) : 0;
                      return (
                        <tr className="bg-slate-50 font-bold border-t border-slate-200">
                          <td className="py-2.5 px-3 text-slate-800 font-bold uppercase">Total</td>
                          <td className="py-2.5 px-3 text-center text-slate-400 font-medium">-</td>
                          <td className="py-2.5 px-3 text-right font-mono font-extrabold text-slate-800">
                            {totalResumeRph.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-cyan-600 font-extrabold">
                            {totalResumeScheduled.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-600 font-extrabold">
                            {totalResumeRealisasi.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                <span>Order: {totalSchedPercent}%</span>
                                <span className="text-emerald-600 font-bold">Real: {totalPercent}%</span>
                              </div>
                              <div className="w-full bg-slate-200/80 h-2 rounded-full overflow-hidden relative">
                                {/* Scheduled light bar */}
                                <div 
                                  className="absolute left-0 top-0 h-full bg-cyan-400 transition-all duration-300" 
                                  style={{ width: `${totalSchedPercent}%` }}
                                />
                                {/* Realisasi dark bar */}
                                <div 
                                  className="absolute left-0 top-0 h-full bg-emerald-500 transition-all duration-300" 
                                  style={{ width: `${totalPercent}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })()}
                  </>
                ) : (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 italic">
                      Tidak ada data resume untuk tanggal terpilih.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
