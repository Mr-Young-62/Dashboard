import React, { useRef } from 'react';
import { RphOrder, MachineSlot } from '../types';
import { Weight, Cpu, Layers, CheckCircle2, AlertCircle, Calendar } from 'lucide-react';
import { motion } from 'motion/react';
import { getTodayYyyyMmDd } from '../lib/googleSheets';

interface StatsBannerProps {
  orders: RphOrder[];
  slots: MachineSlot[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
}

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

export default function StatsBanner({ orders, slots, selectedDate, setSelectedDate }: StatsBannerProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);
  
  const totalRphQty = orders.reduce((sum, o) => sum + o.qty, 0);
  const totalRphCones = orders.reduce((sum, o) => sum + o.cone, 0);
  
  const totalMachineLoad = slots.reduce((sum, s) => sum + s.kg, 0);
  const activeMachineCount = new Set(slots.map(s => s.mcId)).size;
  
  // Stages breakdown
  const stageCounts = orders.reduce((acc, o) => {
    acc[o.stage] = (acc[o.stage] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const getPriorityCount = (p: 'High' | 'Medium' | 'Low') => {
    return orders.filter(o => o.prioritas === p).length;
  };

  const handleCardClick = () => {
    if (dateInputRef.current) {
      try {
        dateInputRef.current.showPicker();
      } catch (e) {
        dateInputRef.current.click();
      }
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6" id="stats-banner-container">
      {/* Card 0: Interactive Calendar Filter Card */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-lg relative group flex flex-col justify-between overflow-hidden cursor-pointer"
        id="stat-card-calendar-picker"
      >
        {/* Main Display Info - click is passed through to input */}
        <div className="relative z-0 pointer-events-none">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Tanggal</p>
            <Calendar size={18} className="text-emerald-400 group-hover:scale-110 transition-transform" />
          </div>
          <h3 className="text-base font-bold mt-3 font-sans leading-tight">
            {selectedDate === 'All' ? 'Semua Tanggal' : formatDateIndonesian(selectedDate)}
          </h3>
          <p className="text-[10px] text-slate-500 mt-1">Klik kotak untuk buka Kalender</p>
        </div>
        
        {/* Helper Action Buttons - positioned above the input */}
        <div className="flex items-center gap-1.5 mt-4 z-20 relative pointer-events-auto" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => setSelectedDate(getTodayYyyyMmDd())}
            className={`px-2 py-1 text-[10px] font-bold rounded-lg border transition-all cursor-pointer ${
              selectedDate === getTodayYyyyMmDd()
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
            }`}
          >
            Hari Ini
          </button>
          <button
            onClick={() => setSelectedDate('All')}
            className={`px-2 py-1 text-[10px] font-bold rounded-lg border transition-all cursor-pointer ${
              selectedDate === 'All'
                ? 'bg-cyan-600 border-cyan-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
            }`}
          >
            Semua
          </button>
        </div>
        
        {/* Input stretches to fill entire card area at z-10 */}
        <input 
          type="date"
          ref={dateInputRef}
          value={selectedDate === 'All' ? '' : selectedDate}
          onChange={(e) => {
            if (e.target.value) {
              setSelectedDate(e.target.value);
            }
          }}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10 pointer-events-auto"
        />
      </motion.div>

      {/* Card 1: RPH PPIC Schedule */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-start justify-between"
        id="stat-card-rph"
      >
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Plan PPIC (RPH)</p>
          <h3 className="text-2xl font-bold text-slate-800 mt-2 font-sans">
            {totalRphQty.toLocaleString('id-ID', { minimumFractionDigits: 2 })} <span className="text-sm font-medium text-slate-500">Kg</span>
          </h3>
          <div className="flex items-center gap-2 mt-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{totalRphCones.toLocaleString('id-ID')}</span> Cones
            <span className="text-slate-300">•</span>
            <span className="font-semibold text-slate-700">{orders.length}</span> Batch Orders
          </div>
        </div>
        <div className="p-3 bg-cyan-50 text-cyan-600 rounded-xl">
          <Layers size={22} />
        </div>
      </motion.div>

      {/* Card 2: Active Dyeing Load */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05 }}
        className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-start justify-between"
        id="stat-card-dyeing-load"
      >
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Order Dyeing</p>
          <h3 className="text-2xl font-bold text-emerald-600 mt-2 font-sans">
            {totalMachineLoad.toLocaleString('id-ID', { minimumFractionDigits: 2 })} <span className="text-sm font-medium text-emerald-500">Kg</span>
          </h3>
          <div className="flex items-center gap-2 mt-2 text-xs text-slate-500">
            <span className="font-semibold text-emerald-700">{slots.length}</span> Active Slots
            <span className="text-slate-300">•</span>
            <span className="font-semibold text-emerald-700">{activeMachineCount}</span> / 17 M/C Active
          </div>
        </div>
        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
          <Weight size={22} />
        </div>
      </motion.div>

      {/* Card 3: Production Bottleneck & Progress */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-start justify-between"
        id="stat-card-progress"
      >
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Status Celup & Finish</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2">
            <div className="text-xs flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
              <span>Plan: {stageCounts['PLAN CELUP'] || 0}</span>
            </div>
            <div className="text-xs flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              <span>Dyeing: {stageCounts['CELUP'] || 0}</span>
            </div>
            <div className="text-xs flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-orange-400"></span>
              <span>RF/Dry: {stageCounts['RF'] || 0}</span>
            </div>
            <div className="text-xs flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              <span>Pack: {stageCounts['PACKING'] || 0}</span>
            </div>
          </div>
        </div>
        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
          <CheckCircle2 size={22} />
        </div>
      </motion.div>

      {/* Card 4: Priority & Action Items */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-start justify-between"
        id="stat-card-priority"
      >
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Level Prioritas RPH</p>
          <h3 className="text-2xl font-bold text-rose-600 mt-2 flex items-baseline gap-1.5 font-sans">
            {getPriorityCount('High')} <span className="text-sm font-medium text-slate-500">Urgent</span>
          </h3>
          <div className="flex items-center gap-2 mt-2 text-xs text-slate-500">
            <span className="text-amber-600 font-semibold">{getPriorityCount('Medium')}</span> Medium priority
            <span className="text-slate-300">•</span>
            <span className="text-blue-500 font-semibold">{getPriorityCount('Low')}</span> Low priority
          </div>
        </div>
        <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
          <AlertCircle size={22} />
        </div>
      </motion.div>
    </div>
  );
}
