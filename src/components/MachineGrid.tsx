import React, { useState, useEffect } from 'react';
import { MachineSlot, AllocationLog } from '../types';
import { 
  Plus, 
  Trash2, 
  Cpu, 
  FileText, 
  ChevronRight, 
  PieChart as PieIcon, 
  LayoutGrid, 
  Sliders, 
  Sparkles,
  CheckCircle,
  Calendar,
  Save,
  Download,
  History,
  FileSpreadsheet,
  Search,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AVAILABLE_MACHINES } from '../data';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';

interface MachineGridProps {
  slots: MachineSlot[];
  adjLots: MachineSlot[];
  onAddSlot: (slot: MachineSlot) => void;
  onDeleteSlot: (id: string) => void;
  onAllocateFromAdj: (adjLot: MachineSlot, mcId: string) => void;
  onAllocateMultipleFromAdj: (adjLots: MachineSlot[], mcId: string) => void;
  onToggleSisa: (id: string, isSisa: boolean) => void;
  onTransfer: () => void;
  transferredSlots: MachineSlot[];
  onClearTransferHistory?: () => void;
  allocationMode: 'local' | 'sheet';
  onToggleAllocationMode: (mode: 'local' | 'sheet') => void;
  allocationDate: string;
  onAllocationDateChange: (date: string) => void;
  allocationLogs: AllocationLog[];
  onSaveAllocationLog: (title?: string) => void;
  onLoadAllocationLog: (log: AllocationLog) => void;
  onDeleteAllocationLog: (id: string) => void;
  onClearSlots: () => void;
  onPullSlotsFromSheet: () => void;
}

const formatDateIndonesian = (dateStr: string): string => {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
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

export default function MachineGrid({ 
  slots, 
  adjLots, 
  onAddSlot, 
  onDeleteSlot, 
  onAllocateFromAdj,
  onAllocateMultipleFromAdj,
  onToggleSisa,
  onTransfer,
  transferredSlots,
  onClearTransferHistory,
  allocationMode,
  onToggleAllocationMode,
  allocationDate,
  onAllocationDateChange,
  allocationLogs,
  onSaveAllocationLog,
  onLoadAllocationLog,
  onDeleteAllocationLog,
  onClearSlots,
  onPullSlotsFromSheet
}: MachineGridProps) {
  const [selectedMcs, setSelectedMcs] = useState<string[]>(AVAILABLE_MACHINES);
  const [isMcDropdownOpen, setIsMcDropdownOpen] = useState<boolean>(false);
  const [showAllocateModal, setShowAllocateModal] = useState<boolean>(false);
  const [allocatingMc, setAllocatingMc] = useState<string>('');
  const [selectedLotsForAllocation, setSelectedLotsForAllocation] = useState<string[]>([]);
  const [kikcSearchQuery, setKikcSearchQuery] = useState('');
  
  // Dashboard-wide search filters
  const [dashboardKikcQuery, setDashboardKikcQuery] = useState('');
  const [dashboardWarnaQuery, setDashboardWarnaQuery] = useState('');

  const logsForSelectedDate = allocationLogs.filter(log => log.tanggal === allocationDate);

  // Flexible string normalization to ignore spaces, dots, and case
  const normalizeStringForSearch = (str: string): string => {
    if (!str) return '';
    return str.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  };

  // Filter slots based on dashboard search queries
  const filteredSlots = slots.filter(s => {
    if (dashboardKikcQuery.trim()) {
      const q = dashboardKikcQuery.trim().toLowerCase();
      if (!s.kikc.toLowerCase().includes(q)) return false;
    }
    if (dashboardWarnaQuery.trim()) {
      const qNormalized = normalizeStringForSearch(dashboardWarnaQuery);
      if (!normalizeStringForSearch(s.warna).includes(qNormalized)) return false;
    }
    return true;
  });

  // Group slots by machine based on filtered slots
  const slotsByMc = AVAILABLE_MACHINES.reduce((acc, mcId) => {
    acc[mcId] = filteredSlots.filter(s => s.mcId === mcId);
    return acc;
  }, {} as Record<string, MachineSlot[]>);

  // Group summary for chart & resume table based on filtered slots
  const groupSummary = filteredSlots.reduce((acc, s) => {
    const key = `${s.jenisBenang} // ${s.supplier}`;
    if (!acc[key]) {
      acc[key] = { key, jenisBenang: s.jenisBenang, supplier: s.supplier, kg: 0 };
    }
    acc[key].kg += s.kg;
    return acc;
  }, {} as Record<string, { key: string, jenisBenang: string, supplier: string, kg: number }>);

  const summaryRows = Object.values(groupSummary).sort((a, b) => b.kg - a.kg);
  const totalWeight = filteredSlots.reduce((sum, s) => sum + s.kg, 0);

  // Charts configuration
  const COLORS = ['#06b6d4', '#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'];
  const chartData = summaryRows.map((row, idx) => ({
    name: `${row.jenisBenang} (${row.supplier})`,
    value: row.kg,
    color: COLORS[idx % COLORS.length]
  }));

  const handleOpenAllocate = (mcId: string) => {
    setAllocatingMc(mcId);
    setSelectedLotsForAllocation([]);
    setKikcSearchQuery('');
    setShowAllocateModal(true);
  };

  const toggleLotSelection = (adjId: string) => {
    setSelectedLotsForAllocation(prev => {
      if (prev.includes(adjId)) {
        return prev.filter(id => id !== adjId);
      } else {
        return [...prev, adjId];
      }
    });
  };

  const toggleSelectAllLots = () => {
    const allIds = displayedAdjLots.map(adj => adj.id);
    const areAllSelected = allIds.length > 0 && allIds.every(id => selectedLotsForAllocation.includes(id));
    if (areAllSelected) {
      setSelectedLotsForAllocation(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedLotsForAllocation(prev => {
        const union = new Set([...prev, ...allIds]);
        return Array.from(union);
      });
    }
  };

  const executeAllocation = (adjLot: MachineSlot) => {
    onAllocateFromAdj(adjLot, allocatingMc);
    setShowAllocateModal(false);
  };

  const executeMultiAllocation = () => {
    const selectedLots = displayedAdjLots.filter(adj => selectedLotsForAllocation.includes(adj.id));
    if (selectedLots.length > 0) {
      onAllocateMultipleFromAdj(selectedLots, allocatingMc);
    }
    setShowAllocateModal(false);
  };

  const isMachineCompatible = (adjMc: string, allocMc: string): boolean => {
    const cleanAdj = adjMc.trim().toUpperCase();
    const cleanAlloc = allocMc.trim().toUpperCase();
    
    if (cleanAdj === cleanAlloc) return true;
    if (!cleanAdj) return true;

    const group1 = ["A8", "A9", "A10"];
    const group2 = ["A11", "A12", "A13", "A14", "A15"];

    if (group1.includes(cleanAlloc) && group1.includes(cleanAdj)) return true;
    if (group2.includes(cleanAlloc) && group2.includes(cleanAdj)) return true;

    return false;
  };

  // Determine selectable ADJ Lots
  const filteredAdjLots = adjLots.filter(adj => {
    const compatible = isMachineCompatible(adj.mcId, allocatingMc);
    const alreadyAllocated = slots.some(s => s.kikc.toUpperCase() === adj.kikc.toUpperCase());
    const alreadyTransferred = transferredSlots.some(t => t.kikc.toUpperCase() === adj.kikc.toUpperCase());
    return compatible && !alreadyAllocated && !alreadyTransferred;
  });

  // Displayed ADJ lots based on search query
  const displayedAdjLots = filteredAdjLots.filter(adj => {
    if (!kikcSearchQuery) return true;
    return adj.kikc.toLowerCase().includes(kikcSearchQuery.trim().toLowerCase());
  });

  // Filter machines based on multiple choice selector
  const displayedMachines = AVAILABLE_MACHINES.filter(m => selectedMcs.includes(m));

  return (
    <div className="space-y-6" id="machine-grid-container">
      
      {/* SECTION: Manajemen Order Celup Dan Alokasi Mesin  & Log Versi */}
      <div className="bg-slate-900 text-white p-6 rounded-3xl border border-slate-800 shadow-md flex flex-col lg:flex-row gap-6" id="allocation-version-management">
        {/* Left Column: Sesi Alokasi Date & Actions */}
        <div className="flex-1 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-600/20 text-emerald-400 rounded-xl">
              <History size={18} />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">Manajemen Order Celup Dan Alokasi Mesin </h3>
              <p className="text-[10px] text-slate-400">Atur order celup harian & kunci layout mesin dyeing</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Date Picker */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar size={12} className="text-emerald-400" />
                Tanggal
              </label>
              <input 
                type="date"
                value={allocationDate}
                onChange={(e) => onAllocationDateChange(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>

            {/* Quick Layout Actions */}
            <div className="space-y-1.5 flex flex-col justify-end">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Opsi ⚙️</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClearSlots}
                  className="flex-1 py-2 bg-red-950/40 hover:bg-red-900/50 border border-red-900/80 text-red-400 rounded-xl text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  title="Dapatkan slot kosong pada mesin untuk memulai layout baru"
                >
                  <Trash2 size={12} />
                  Kosongkan Mesin
                </button>
                <button
                  type="button"
                  onClick={onPullSlotsFromSheet}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 rounded-xl text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  title="Tarik pemuatan aktif default dari Google Sheet ADJ"
                >
                  <Download size={12} />
                  Tarik Sheet
                </button>
              </div>
            </div>
          </div>

          {/* Save Version Log Form */}
          <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 flex items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Simpan Order Celup Harian Dyeing</span>
              <p className="text-[9px] text-slate-500 mt-1">Simpan order celup harian dyeing dan tata letak alokasi mesin saat ini</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const d = String(now.getDate()).padStart(2, '0');
                const m = String(now.getMonth() + 1).padStart(2, '0');
                const y = now.getFullYear();
                const hh = String(now.getHours()).padStart(2, '0');
                const mm = String(now.getMinutes()).padStart(2, '0');
                const logTitle = `Order-Celup-Harian-Dyeing ${d}-${m}-${y} ${hh}:${mm}`;
                onSaveAllocationLog(logTitle);
              }}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <Save size={13} />
              Order
            </button>
          </div>
        </div>

        {/* Right Column: Log Order Tersimpan History List */}
        <div className="lg:w-96 flex flex-col">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <History size={12} className="text-emerald-400" />
              Log Order Tersimpan ({logsForSelectedDate.length})
            </span>
            <span className="text-[9px] font-mono text-slate-500">Tgl: {allocationDate}</span>
          </div>

          <div className="flex-1 bg-slate-950/50 rounded-2xl border border-slate-800 p-3 max-h-56 overflow-y-auto space-y-2">
            <AnimatePresence>
              {logsForSelectedDate.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-4 border border-dashed border-slate-800 rounded-xl min-h-[140px]">
                  <p className="text-[11px] text-slate-500 font-medium">Belum ada versi alokasi terkunci pada tanggal ini.</p>
                  <p className="text-[9px] text-slate-600 mt-1 leading-relaxed">Gunakan formulir sebelah kiri untuk menyimpan tata letak mesin Anda saat ini.</p>
                </div>
              ) : (
                logsForSelectedDate.map((log) => (
                  <motion.div
                    key={log.id}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between gap-3 group hover:border-slate-700 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-200 truncate">{log.title}</p>
                      <div className="flex items-center gap-2 mt-1 text-[9px] text-slate-500 font-mono">
                        <span>🕒 {log.timestamp.split(' ')[1] || log.timestamp}</span>
                        <span>•</span>
                        <span>📦 {log.slots.length} Cycle</span>
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => onLoadAllocationLog(log)}
                        className="px-2 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-lg text-[9px] font-bold transition-all cursor-pointer"
                        title="Muat & terapkan layout ini ke mesin"
                      >
                        Muat
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAllocationLog(log.id)}
                        className="p-1 text-slate-500 hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                        title="Hapus log versi ini"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Grid Filter Bar with Multi-select and Transfer action */}
      <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex flex-col gap-4" id="grid-controls">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <LayoutGrid className="text-emerald-600 shrink-0" size={18} />
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Dashboard Alokasi Mesin Dyeing</h4>
              <p className="text-[11px] text-slate-500">Rencana alokasi order celup per-mesin harian</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            {/* Mode Alokasi / Penyimpanan */}
            <div className="flex items-center p-0.5 bg-slate-100/80 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => onToggleAllocationMode('local')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  allocationMode === 'local'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Simpan alokasi secara lokal di browser Anda. Tidak akan ter-reset saat halaman di-refresh."
              >
                🔒 Kunci Order (Lokal)
              </button>
              <button
                type="button"
                onClick={() => onToggleAllocationMode('sheet')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  allocationMode === 'sheet'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Gunakan alokasi langsung berdasarkan kolom 'NO MESIN' dari sheet ADJ Google Sheets."
              >
                🔄 Dari Google Sheet
              </button>
            </div>

            <button
              onClick={onTransfer}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-xs hover:shadow-sm cursor-pointer whitespace-nowrap"
              id="btn-transfer-celup-grid"
              title="Selesaikan dan transfer semua slot aktif (Kecuali Sisa)"
            >
              <CheckCircle size={15} />
              <span>Transfer Celup</span>
            </button>
          </div>
        </div>

        {/* Filters and search section */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Machine Multi-select Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="flex items-center gap-1.5 shrink-0">
              <Sliders size={13} className="text-emerald-500" />
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Mesin
              </span>
            </div>

            <div className="relative inline-block text-left w-full sm:w-64 z-20" id="machine-filter-dropdown">
              <button
                type="button"
                onClick={() => setIsMcDropdownOpen(!isMcDropdownOpen)}
                className="flex items-center justify-between w-full px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-all shadow-xs cursor-pointer font-sans"
              >
                <span className="truncate text-left pr-2">
                  {selectedMcs.length === AVAILABLE_MACHINES.length
                    ? `Semua Mesin (${AVAILABLE_MACHINES.length})`
                    : selectedMcs.length === 0
                    ? "Tidak ada mesin yang dipilih"
                    : `${selectedMcs.length} Mesin Terpilih`}
                </span>
                <span className="text-slate-400 text-[9px] font-mono shrink-0">▼</span>
              </button>

              {isMcDropdownOpen && (
                <>
                  {/* Overlay backdrop to close dropdown on click outside */}
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setIsMcDropdownOpen(false)} 
                  />
                  
                  <div className="absolute right-0 mt-2 w-full bg-white rounded-xl shadow-lg border border-slate-100 z-20 focus:outline-none overflow-hidden max-h-80 flex flex-col">
                    <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-500">Pilih Mesin</span>
                      <div className="flex gap-2">
                        <button 
                          type="button"
                          onClick={() => setSelectedMcs(AVAILABLE_MACHINES)}
                          className="font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        >
                          Pilih Semua
                        </button>
                        <span className="text-slate-300">|</span>
                        <button 
                          type="button"
                          onClick={() => setSelectedMcs([])}
                          className="font-bold text-slate-400 hover:text-slate-500 cursor-pointer"
                        >
                          Kosongkan
                        </button>
                      </div>
                    </div>
                    
                    <div className="overflow-y-auto p-2 grid grid-cols-2 gap-1.5 max-h-56">
                      {AVAILABLE_MACHINES.map((mc) => {
                        const isSelected = selectedMcs.includes(mc);
                        const mcSlotsCount = slotsByMc[mc]?.length || 0;
                        const hasActive = mcSlotsCount > 0;
                        
                        return (
                          <label
                            key={mc}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all cursor-pointer select-none ${
                              isSelected
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 font-bold'
                                : 'bg-white border-slate-100 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                if (isSelected) {
                                  setSelectedMcs(prev => prev.filter(m => m !== mc));
                                } else {
                                  setSelectedMcs(prev => [...prev, mc]);
                                }
                              }}
                              className="rounded text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5 border-slate-300"
                            />
                            <span className="flex-1 truncate">{mc}</span>
                            {hasActive && (
                              <span 
                                className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" 
                                title={`${mcSlotsCount} slot aktif`}
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                    
                    <div className="p-2 bg-slate-50 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setIsMcDropdownOpen(false)}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[10px] transition-colors cursor-pointer"
                      >
                        Selesai
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* New Dashboard Search Filters (KIKC & Warna) */}
          <div className="flex flex-col sm:flex-row items-center gap-2 w-full lg:w-auto">
            {/* Search KIKC */}
            <div className="relative w-full sm:w-48 z-10">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search size={13} />
              </div>
              <input 
                type="text"
                placeholder="Cari KIKC..."
                value={dashboardKikcQuery}
                onChange={(e) => setDashboardKikcQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-xl pl-9 pr-8 py-2 text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500/50 font-mono"
              />
              {dashboardKikcQuery && (
                <button 
                  type="button"
                  onClick={() => setDashboardKikcQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Search Warna */}
            <div className="relative w-full sm:w-48 z-10">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search size={13} />
              </div>
              <input 
                type="text"
                placeholder="Cari Warna..."
                value={dashboardWarnaQuery}
                onChange={(e) => setDashboardWarnaQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-xl pl-9 pr-8 py-2 text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500/50"
              />
              {dashboardWarnaQuery && (
                <button 
                  type="button"
                  onClick={() => setDashboardWarnaQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid & Summary Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="grid-main-layout">
        
        {/* Left Side: Machines list */}
        <div className="lg:col-span-8 space-y-4" id="machines-bento-grid">
          {displayedMachines.map((mcId) => {
            const mcSlots = slotsByMc[mcId] || [];
            const isMcActive = mcSlots.length > 0;
            const totalMcKg = mcSlots.reduce((sum, s) => sum + s.kg, 0);

            return (
              <div 
                key={mcId}
                className={`bg-white rounded-2xl border transition-all ${isMcActive ? 'border-emerald-100 shadow-xs' : 'border-slate-100 bg-slate-50/20'}`}
                id={`machine-row-${mcId}`}
              >
                {/* Machine Header */}
                <div className={`px-5 py-3 rounded-t-2xl flex items-center justify-between border-b ${isMcActive ? 'bg-emerald-500/5 border-emerald-100/50' : 'bg-slate-50 border-slate-100'}`}>
                  <div className="flex items-center gap-3">
                    <span className={`w-10 h-8 flex items-center justify-center font-mono font-bold text-sm rounded-lg ${isMcActive ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {mcId}
                    </span>
                    <div>
                      <span className="text-xs font-bold text-slate-800">MC. {mcId}</span>
                      <span className="text-slate-300 mx-1.5">•</span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {isMcActive ? `${mcSlots.length} Order Aktif` : 'Ready / Kosong'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    {isMcActive && (
                      <span className="text-xs font-bold font-mono text-emerald-700 bg-emerald-100/40 px-2.5 py-1 rounded-lg">
                        {totalMcKg.toLocaleString('id-ID')} Kg
                      </span>
                    )}
                    <button 
                      onClick={() => handleOpenAllocate(mcId)}
                      className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition-all border border-emerald-100 cursor-pointer"
                      id={`btn-allocate-${mcId}`}
                    >
                      <Plus size={12} />
                      <span>Isi Slot</span>
                    </button>
                  </div>
                </div>

                {/* Slots Grid */}
                <div className="p-4">
                  {isMcActive ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {mcSlots.map((slot) => (
                        <div 
                          key={slot.id}
                          className="bg-slate-50/70 border border-slate-200/60 rounded-xl p-3.5 space-y-2.5 relative hover:shadow-xs hover:border-emerald-200 transition-all group flex flex-col justify-between"
                          id={`slot-card-${slot.id}`}
                        >
                          <div className="space-y-2.5">
                            {/* Sisa Checkbox Section (Placed above KIKC REF) */}
                            <div className="flex items-center justify-between pb-1.5 border-b border-slate-100/50">
                              <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold text-amber-700">
                                <input 
                                  type="checkbox"
                                  checked={!!slot.isSisa}
                                  onChange={(e) => onToggleSisa(slot.id, e.target.checked)}
                                  className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 border-slate-300 cursor-pointer"
                                />
                                <span className={`transition-opacity duration-200 font-bold ${slot.isSisa ? 'opacity-100 text-amber-800' : 'opacity-0 select-none'}`}>
                                  Sisa Order
                                </span>
                              </label>
                              {slot.isSisa && (
                                <span className="text-[8px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-extrabold uppercase animate-pulse">
                                  Sisa
                                </span>
                              )}
                            </div>

                            {/* Slot Header */}
                            <div className="flex justify-between items-start">
                              <div>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">KIKC REF</span>
                                <span className="font-mono font-bold text-emerald-800 text-xs">{slot.kikc}</span>
                              </div>
                              <span className="px-2 py-0.5 bg-yellow-50 text-amber-800 border border-yellow-200 font-mono text-[9px] font-bold rounded">
                                {slot.warna}
                              </span>
                            </div>

                            {/* Yarn & Supplier */}
                            <div>
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">YARN TYPE & SUPPLIER</span>
                              <span className="text-xs font-semibold text-slate-700 block truncate" title={`${slot.jenisBenang} // ${slot.supplier}`}>
                                {slot.jenisBenang} // <span className="text-emerald-600 font-bold">{slot.supplier}</span>
                              </span>
                            </div>

                            {/* Cone & Kg */}
                            <div className="grid grid-cols-2 gap-2 bg-white px-2 py-1.5 rounded-lg border border-slate-100">
                              <div>
                                <span className="text-[8px] font-semibold text-slate-400 block">CONES</span>
                                <span className="font-mono font-bold text-slate-700 text-xs">{slot.cone.toLocaleString('id-ID')}</span>
                              </div>
                              <div>
                                <span className="text-[8px] font-semibold text-slate-400 block">BERAT (KG)</span>
                                <span className="font-mono font-bold text-emerald-600 text-xs">{slot.kg.toLocaleString('id-ID')}</span>
                              </div>
                            </div>

                            {/* Keterangan */}
                            <div className="pt-1.5 border-t border-slate-150/40">
                              <span className="text-[8px] font-semibold text-slate-400 block">KONSUMSI</span>
                              <p className="text-[10px] text-slate-500 font-medium truncate" title={slot.konsumsi}>
                                {slot.konsumsi || <span className="italic text-slate-300">Tidak ada</span>}
                              </p>
                            </div>
                          </div>

                          {/* Trash Delete Slot Button */}
                          <button
                            onClick={() => onDeleteSlot(slot.id)}
                            className="absolute top-2 right-2 p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Hapus alokasi slot ini"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-6 text-center text-slate-300 text-xs flex flex-col items-center justify-center gap-1">
                      <Cpu size={18} className="text-slate-200" />
                      <span>Cycle mesin ini belum memiliki rencana pemuatan hari ini.</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Riwayat Hasil Transfer Selesai Celup (CELUP) */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-5 space-y-4" id="transfer-history-panel">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-50 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600">
                  <CheckCircle size={18} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Hasil Transfer (CELUP)</h4>
                  <p className="text-[11px] text-slate-500">Daftar order celup yang telah berhasil ditransfer</p>
                </div>
              </div>
              
              {transferredSlots.length > 0 && onClearTransferHistory && (
                <button
                  onClick={onClearTransferHistory}
                  className="px-2.5 py-1 text-[10px] font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all border border-slate-100 cursor-pointer"
                  title="Kosongkan semua riwayat transfer"
                >
                  Clear History
                </button>
              )}
            </div>

            {transferredSlots.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 font-bold text-[9px] uppercase tracking-wider">
                      <th className="py-2">M/C</th>
                      <th className="py-2">KIKC</th>
                      <th className="py-2">Warna</th>
                      <th className="py-2">Benang // Supplier</th>
                      <th className="py-2 text-right">Cones</th>
                      <th className="py-2 text-right">Berat (Kg)</th>
                      <th className="py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 text-slate-600">
                    {transferredSlots.map((slot, idx) => (
                      <tr key={slot.id || idx} className="hover:bg-slate-50/40">
                        <td className="py-2.5 font-mono font-bold text-slate-700">
                          <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px]">
                            {slot.mcId}
                          </span>
                        </td>
                        <td className="py-2.5 font-mono font-bold text-emerald-800">{slot.kikc}</td>
                        <td className="py-2.5">
                          <span className="px-1.5 py-0.5 bg-yellow-50 text-amber-800 border border-yellow-200 font-mono text-[9px] font-bold rounded">
                            {slot.warna}
                          </span>
                        </td>
                        <td className="py-2.5 font-semibold">
                          {slot.jenisBenang} <span className="text-emerald-600 font-bold">// {slot.supplier}</span>
                        </td>
                        <td className="py-2.5 text-right font-mono">{slot.cone.toLocaleString('id-ID')}</td>
                        <td className="py-2.5 text-right font-mono font-bold text-emerald-600">
                          {slot.kg.toLocaleString('id-ID')} Kg
                        </td>
                        <td className="py-2.5 text-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase animate-pulse">
                            CELUP
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-slate-300 text-xs flex flex-col items-center justify-center gap-1.5 border border-dashed border-slate-100 rounded-xl">
                <CheckCircle size={20} className="text-slate-250" />
                <span>Belum ada order celup yang ditransfer hari ini.</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Charts & Dynamic Summary Table */}
        <div className="lg:col-span-4 space-y-6" id="grid-summary-sidebar">
          
          {/* Machine Allocation Chart */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-4 flex items-center gap-2">
              <PieIcon size={14} className="text-emerald-600" />
              Komposisi Celup Benang (Kg)
            </h4>

            {slots.length > 0 ? (
              <div className="space-y-4">
                <div className="h-48" id="pie-chart-wrapper">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => `${value.toLocaleString('id-ID')} Kg`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Custom Legend */}
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {chartData.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 truncate max-w-[70%]">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                        <span className="text-slate-600 truncate font-semibold">{item.name}</span>
                      </div>
                      <span className="font-mono text-slate-800 font-bold">
                        {item.value.toLocaleString('id-ID')} Kg
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-300 text-xs">
                Belum ada data untuk kalkulasi grafik.
              </div>
            )}
          </div>

          {/* PDF Bottom Right Summary Table (Matches perfectly) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <FileText size={14} className="text-emerald-600" />
                Resume Order Celup Harian
              </h4>
              <span className="text-[9px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded">Live Real-Time Sync</span>
            </div>

            <div className="space-y-2">
              <table className="w-full text-left text-xs border-collapse" id="pdf-summary-table">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold text-[9px] uppercase tracking-wider">
                    <th className="py-1.5">No Benang // Supplier</th>
                    <th className="py-1.5 text-right">Total Berat (Kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 text-slate-600">
                  {summaryRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="py-2 font-semibold">
                        {row.jenisBenang} <span className="text-emerald-600 font-bold">// {row.supplier}</span>
                      </td>
                      <td className="py-2 text-right font-mono font-bold text-slate-800">
                        {row.kg.toLocaleString('id-ID', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                  {summaryRows.length === 0 && (
                    <tr>
                      <td colSpan={2} className="py-6 text-center text-slate-300">
                        Belum ada benang yang ditaruh di Cycle mesin.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-800 font-mono">
                  <tr>
                    <td className="py-2 px-1 text-[10px] uppercase font-bold text-slate-500">TOTAL:</td>
                    <td className="py-2 px-1 text-right text-sm font-bold text-emerald-600">
                      {totalWeight.toLocaleString('id-ID', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

        </div>

      </div>

      {/* Allocation Drawer Modal */}
      <AnimatePresence>
        {showAllocateModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" id="allocate-modal">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl border border-slate-100 max-w-lg w-full overflow-hidden shadow-xl max-h-[85vh] flex flex-col"
            >
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles size={16} className="text-emerald-500" />
                  Alokasikan Lot Ke Mesin {allocatingMc}
                </h3>
                <button 
                  onClick={() => setShowAllocateModal(false)}
                  className="p-1 text-slate-400 hover:bg-slate-150 rounded cursor-pointer"
                >
                  <Plus className="rotate-45" size={16} />
                </button>
              </div>

              {/* Form Options */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 flex flex-col min-h-0">
                
                {/* Method A: Pull from ADJ sheet */}
                <div className="space-y-2.5 flex-1 flex flex-col min-h-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pilih KIKC untuk di order celup</h4>
                      <p className="text-[9px] text-slate-500">Pilih beberapa lot sekaligus dengan menceklis pilihan di bawah ini</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {displayedAdjLots.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleSelectAllLots}
                          className="text-[9px] text-emerald-600 font-extrabold hover:underline cursor-pointer bg-emerald-50 px-2.5 py-1 rounded-lg"
                        >
                          {displayedAdjLots.every(adj => selectedLotsForAllocation.includes(adj.id)) ? 'Batal Pilih Semua' : 'Pilih Semua'}
                        </button>
                      )}
                      <span className="text-[9px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded-lg">Status B Only</span>
                    </div>
                  </div>

                  {/* KIKC Search Input */}
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <Search size={14} />
                    </div>
                    <input 
                      type="text"
                      placeholder="Cari Lot berdasarkan KIKC..."
                      value={kikcSearchQuery}
                      onChange={(e) => setKikcSearchQuery(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-xl pl-9 pr-8 py-2 text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500/50 font-mono"
                    />
                    {kikcSearchQuery && (
                      <button 
                        type="button"
                        onClick={() => setKikcSearchQuery('')}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  
                  <div className="space-y-2 flex-1 overflow-y-auto pr-1 border border-slate-100 rounded-xl p-2 bg-slate-50/50 min-h-[220px]">
                    {displayedAdjLots.length > 0 ? (
                      displayedAdjLots.map(adj => {
                        const isSelected = selectedLotsForAllocation.includes(adj.id);
                        return (
                          <div 
                            key={adj.id}
                            onClick={() => toggleLotSelection(adj.id)}
                            className={`p-3 border rounded-lg flex items-center gap-3 transition-all cursor-pointer select-none ${
                              isSelected 
                                ? 'bg-emerald-50/40 border-emerald-500 shadow-xs' 
                                : 'bg-white border-slate-100 hover:border-slate-300'
                            }`}
                          >
                            <input 
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleLotSelection(adj.id)}
                              className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 border-slate-300 rounded cursor-pointer shrink-0"
                              onClick={(e) => e.stopPropagation()} // Prevent double trigger
                            />
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-xs text-slate-700 truncate">{adj.jenisBenang} // {adj.supplier}</p>
                              <p className="text-[10px] font-mono text-slate-400 truncate">
                                KIKC: <span className="font-bold text-slate-600">{adj.kikc}</span> | Warna: <span className="font-bold text-slate-600">{adj.warna}</span>
                              </p>
                              {adj.mcId && (
                                <p className="text-[9px] text-slate-400 mt-0.5 font-bold">
                                  Asal Mesin: {adj.mcId}
                                </p>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-mono font-bold text-xs text-emerald-600 block">{adj.kg.toLocaleString('id-ID')} Kg</span>
                              <span className={`text-[9px] font-semibold uppercase ${isSelected ? 'text-emerald-700 font-bold' : 'text-slate-400 font-medium'}`}>
                                {isSelected ? 'Terpilih ✓' : 'Pilih'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center py-12 text-center text-xs text-slate-400 italic">
                        {kikcSearchQuery ? 'Tidak ada KIKC yang cocok dengan kata kunci pencarian.' : `Tidak ada lot dari sheet ADJ yang cocok dengan kapasitas mesin ${allocatingMc} (atau semua sudah dialokasikan).`}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer buttons with batch allocation action */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {selectedLotsForAllocation.length > 0 ? (
                      <span className="text-emerald-600 font-bold">
                        {selectedLotsForAllocation.length} Lot Terpilih
                      </span>
                    ) : (
                      'Belum ada lot terpilih'
                    )}
                  </span>
                  
                  <div className="flex gap-2">
                    <button 
                      type="button" 
                      onClick={() => setShowAllocateModal(false)}
                      className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                    <button 
                      type="button" 
                      onClick={executeMultiAllocation}
                      disabled={selectedLotsForAllocation.length === 0}
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Sparkles size={12} />
                      Alokasikan ({selectedLotsForAllocation.length}) Lot
                    </button>
                  </div>
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
