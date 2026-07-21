import React, { useState, useEffect } from 'react';
import { RphOrder, MachineSlot, ProductionStage, AllocationLog } from './types';
import { INITIAL_RPH_ORDERS, INITIAL_MACHINE_SLOTS, INITIAL_ADJ_SLOTS } from './data';
import StatsBanner from './components/StatsBanner';
import RphTable from './components/RphTable';
import MachineGrid from './components/MachineGrid';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileSpreadsheet, 
  Cpu, 
  Clock, 
  Database, 
  Calendar, 
  Sliders, 
  RotateCcw,
  CheckCircle,
  HelpCircle
} from 'lucide-react';
import { 
  initAuth, 
  googleSignIn, 
  googleSignOut, 
  fetchRphFromSpreadsheet,
  fetchRphPublic,
  fetchAdjFromSpreadsheet,
  fetchAdjPublic,
  extractSpreadsheetId,
  normalizeToYyyyMmDd,
  getTodayYyyyMmDd
} from './lib/googleSheets';
import { User } from 'firebase/auth';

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

const formatDateTimeIndonesian = (date: Date): string => {
  const day = String(date.getDate()).padStart(2, '0');
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const monthName = months[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  
  return `${day} ${monthName} ${year} • ${hours}:${minutes}:${seconds}`;
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'rph' | 'machines'>('rph');
  const [orders, setOrders] = useState<RphOrder[]>(INITIAL_RPH_ORDERS);
  
  const [slots, setSlots] = useState<MachineSlot[]>(() => {
    const saved = localStorage.getItem('yarn_dyeing_slots');
    return saved ? JSON.parse(saved) : INITIAL_MACHINE_SLOTS;
  });

  const [adjLots, setAdjLots] = useState<MachineSlot[]>(() => {
    const saved = localStorage.getItem('yarn_dyeing_adj_lots');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.some((s: any) => s.kikc && s.kikc.includes('AHN26H'))) {
          return INITIAL_ADJ_SLOTS;
        }
        return parsed;
      } catch (e) {
        return INITIAL_ADJ_SLOTS;
      }
    }
    return INITIAL_ADJ_SLOTS;
  });

  const [transferredSlots, setTransferredSlots] = useState<MachineSlot[]>(() => {
    const saved = localStorage.getItem('yarn_dyeing_transferred_slots');
    return saved ? JSON.parse(saved) : [];
  });

  const [allocationMode, setAllocationMode] = useState<'local' | 'sheet'>(() => {
    const saved = localStorage.getItem('yarn_dyeing_allocation_mode');
    return (saved === 'local' || saved === 'sheet') ? saved : 'local';
  });

  const [allocationDate, setAllocationDate] = useState<string>(() => {
    const saved = localStorage.getItem('yarn_dyeing_allocation_date');
    return saved || getTodayYyyyMmDd();
  });

  const [allocationLogs, setAllocationLogs] = useState<AllocationLog[]>(() => {
    const saved = localStorage.getItem('yarn_dyeing_allocation_logs');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('yarn_dyeing_slots', JSON.stringify(slots));
  }, [slots]);

  useEffect(() => {
    localStorage.setItem('yarn_dyeing_adj_lots', JSON.stringify(adjLots));
  }, [adjLots]);

  useEffect(() => {
    localStorage.setItem('yarn_dyeing_transferred_slots', JSON.stringify(transferredSlots));
  }, [transferredSlots]);

  useEffect(() => {
    localStorage.setItem('yarn_dyeing_allocation_mode', allocationMode);
  }, [allocationMode]);

  useEffect(() => {
    localStorage.setItem('yarn_dyeing_allocation_date', allocationDate);
  }, [allocationDate]);

  useEffect(() => {
    localStorage.setItem('yarn_dyeing_allocation_logs', JSON.stringify(allocationLogs));
  }, [allocationLogs]);
  
  // Realtime clock state
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  
  // Google Sheets Authentication & Sync State
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  
  // Google Sheet spreadsheet state
  const [spreadsheetId, setSpreadsheetId] = useState<string>(() => {
    // 1. Check URL query parameters first
    const params = new URLSearchParams(window.location.search);
    const urlSheet = params.get('sheet') || params.get('sheetId') || params.get('spreadsheetId');
    if (urlSheet) {
      const extracted = extractSpreadsheetId(urlSheet);
      localStorage.setItem('yarn_dyeing_spreadsheet_id', extracted);
      return extracted;
    }
    
    // 2. Fallback to localStorage or hardcoded default
    const saved = localStorage.getItem('yarn_dyeing_spreadsheet_id');
    if (!saved) {
      localStorage.setItem('yarn_dyeing_spreadsheet_id', '1W7pLo6yv6MyWvqXTzkZEGWaAmxYvX3nxmBmZCmrD_Ek');
      return '1W7pLo6yv6MyWvqXTzkZEGWaAmxYvX3nxmBmZCmrD_Ek';
    }
    return saved;
  });
  const [spreadsheetUrlInput, setSpreadsheetUrlInput] = useState('');

  // Default date filter (defaults to today's date)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return getTodayYyyyMmDd();
  });

  // Custom toast notification system
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);

  // Auto-connect to Google Sheet on mount
  useEffect(() => {
    const loadInitialData = async () => {
      const savedId = spreadsheetId || localStorage.getItem('yarn_dyeing_spreadsheet_id') || '1W7pLo6yv6MyWvqXTzkZEGWaAmxYvX3nxmBmZCmrD_Ek';
      setIsSyncing(true);
      try {
        const [sheetOrders, sheetAdjLots] = await Promise.all([
          fetchRphPublic(savedId).catch(err => {
            console.warn('Gagal memuat RPH:', err);
            return [] as RphOrder[];
          }),
          fetchAdjPublic(savedId).catch(err => {
            console.warn('Gagal memuat ADJ:', err);
            return [] as MachineSlot[];
          })
        ]);

        if (sheetOrders.length > 0) {
          setOrders(sheetOrders);
        }

        if (sheetAdjLots.length > 0) {
          setAdjLots(sheetAdjLots);
          // Auto-sync machine slots from the ADJ sheet based on assigned mcId
          const activeSlots = sheetAdjLots.filter(lot => lot.mcId && lot.mcId.trim() !== '');
          
          const currentMode = localStorage.getItem('yarn_dyeing_allocation_mode') || 'local';
          const localSlotsSaved = localStorage.getItem('yarn_dyeing_slots');
          let hasLocalSlots = false;
          try {
            if (localSlotsSaved) {
              const parsed = JSON.parse(localSlotsSaved);
              hasLocalSlots = Array.isArray(parsed) && parsed.length > 0;
            }
          } catch (e) {}

          if (currentMode === 'sheet' || !hasLocalSlots) {
            setSlots(activeSlots);
          } else {
            console.log('Preserving local machine allocations (allocationMode = local)');
          }
        }

        showNotification('Berhasil terhubung otomatis ke Google Sheets!', 'success');
      } catch (e: any) {
        console.warn('Koneksi otomatis Google Sheets ditangguhkan (menggunakan data lokal):', e.message || e);
      } finally {
        setIsSyncing(false);
      }
    };
    loadInitialData();
  }, [spreadsheetId]);

  // Auto-dismiss toast
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Init Firebase Auth on load
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, token) => {
        setUser(currentUser);
        setAccessToken(token);
      },
      () => {
        setUser(null);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const showNotification = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToast({ message, type });
  };

  // Refresh data directly from spreadsheet (Saves and Syncs)
  const handleResetData = async () => {
    const savedId = localStorage.getItem('yarn_dyeing_spreadsheet_id');
    if (!savedId) {
      showNotification('Silakan hubungkan Google Sheet Anda terlebih dahulu dengan menempelkan URL-nya.', 'warning');
      return;
    }
    
    setIsSyncing(true);
    try {
      showNotification('Menyegarkan data dari Google Sheet...', 'info');
      const [sheetOrders, sheetAdjLots] = await Promise.all([
        fetchRphPublic(savedId).catch(err => {
          console.warn('Gagal memuat RPH:', err);
          return [] as RphOrder[];
        }),
        fetchAdjPublic(savedId).catch(err => {
          console.warn('Gagal memuat ADJ:', err);
          return [] as MachineSlot[];
        })
      ]);

      if (sheetOrders.length === 0 && sheetAdjLots.length === 0) {
        showNotification('Spreadsheet kosong atau lembar tidak ditemukan.', 'warning');
        return;
      }

      if (sheetOrders.length > 0) {
        setOrders(sheetOrders);
      }
      
      if (sheetAdjLots.length > 0) {
        setAdjLots(sheetAdjLots);
        // Set active slots directly from the ADJ sheet where mcId is set
        const activeSlots = sheetAdjLots.filter(lot => lot.mcId && lot.mcId.trim() !== '');
        
        const currentMode = localStorage.getItem('yarn_dyeing_allocation_mode') || 'local';
        if (currentMode === 'sheet') {
          setSlots(activeSlots);
        } else {
          console.log('Preserving local slots on refresh (Kunci Order is active)');
        }
      }

      showNotification('Data dashboard berhasil disinkronkan langsung dari Google Sheet!', 'success');
    } catch (err: any) {
      showNotification(`Gagal mengambil data sheet: ${err.message || err}`, 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConnectSpreadsheetUrl = async () => {
    if (!spreadsheetUrlInput.trim()) {
      showNotification('Silakan masukkan URL Google Sheet yang valid.', 'warning');
      return;
    }

    const extractedId = extractSpreadsheetId(spreadsheetUrlInput);
    if (extractedId) {
      localStorage.setItem('yarn_dyeing_spreadsheet_id', extractedId);
      setSpreadsheetId(extractedId);
      setSpreadsheetUrlInput('');
      showNotification('Berhasil menghubungkan Google Sheet baru! Memuat data...', 'success');
    } else {
      showNotification('URL tidak valid. Pastikan URL berupa link Google Spreadsheet.', 'warning');
    }
  };

  // Google Sheets integration handlers
  const handleSyncFromSheets = async () => {
    if (!accessToken) {
      try {
        setIsSyncing(true);
        const res = await googleSignIn();
        if (res) {
          setUser(res.user);
          setAccessToken(res.accessToken);
          showNotification(`Berhasil terhubung sebagai ${res.user.displayName || res.user.email}. Memulai sinkronisasi...`, 'success');
          await doSync(res.accessToken);
        }
      } catch (err: any) {
        showNotification(`Gagal terhubung ke akun Google: ${err.message || err}`, 'warning');
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    await doSync(accessToken);
  };

  const doSync = async (token: string) => {
    try {
      setIsSyncing(true);
      showNotification('Menghubungkan ke Google Drive & Sheets...', 'info');
      const [sheetOrders, sheetAdjLots] = await Promise.all([
        fetchRphFromSpreadsheet(token).catch(err => {
          console.warn('Gagal sync RPH:', err);
          return [] as RphOrder[];
        }),
        fetchAdjFromSpreadsheet(token).catch(err => {
          console.warn('Gagal sync ADJ:', err);
          return [] as MachineSlot[];
        })
      ]);
      
      if (sheetOrders.length === 0 && sheetAdjLots.length === 0) {
        showNotification('Sheet kosong atau tidak memiliki data yang valid.', 'warning');
        return;
      }

      // Smart merge: Keep existing stages and custom edits if the order kikc is already present!
      if (sheetOrders.length > 0) {
        setOrders(prevOrders => {
          const merged = sheetOrders.map(newOrder => {
            // Look for an existing order with matching KIKC (case-insensitive)
            const existing = prevOrders.find(p => p.kikc.toUpperCase() === newOrder.kikc.toUpperCase());
            if (existing) {
              return {
                ...newOrder,
                // Keep existing local status / stage and custom edits
                id: existing.id,
                no: existing.no,
                stage: existing.stage,
                realKg: existing.realKg,
                realDye: existing.realDye,
                ikt: existing.ikt || newOrder.ikt,
                customer: existing.customer || newOrder.customer
              };
            }
            return newOrder;
          });

          // Also append any custom local orders that weren't in the spreadsheet
          const localOnly = prevOrders.filter(p => !sheetOrders.some(s => s.kikc.toUpperCase() === p.kikc.toUpperCase()));
          return [...merged, ...localOnly].map((o, idx) => ({ ...o, no: idx + 1 }));
        });
      }

      // Sync ADJ lots and active slots
      if (sheetAdjLots.length > 0) {
        setAdjLots(sheetAdjLots);
        const activeSlots = sheetAdjLots.filter(lot => lot.mcId && lot.mcId.trim() !== '');
        
        const currentMode = localStorage.getItem('yarn_dyeing_allocation_mode') || 'local';
        const localSlotsSaved = localStorage.getItem('yarn_dyeing_slots');
        let hasLocalSlots = false;
        try {
          if (localSlotsSaved) {
            const parsed = JSON.parse(localSlotsSaved);
            hasLocalSlots = Array.isArray(parsed) && parsed.length > 0;
          }
        } catch (e) {}

        if (currentMode === 'sheet' || !hasLocalSlots) {
          setSlots(activeSlots);
        } else {
          console.log('Preserving local machine allocations (allocationMode = local)');
        }
      }

      showNotification(`Sinkronisasi sukses! Berhasil sinkron data dari Google Sheet.`, 'success');
    } catch (err: any) {
      console.warn('Gagal sinkronisasi data:', err);
      showNotification(`Gagal sinkronisasi data: ${err.message || err}`, 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await googleSignOut();
      setUser(null);
      setAccessToken(null);
      showNotification('Koneksi Google Sheets diputus.', 'info');
    } catch (err: any) {
      showNotification(`Logout gagal: ${err.message || err}`, 'warning');
    }
  };

  const handleUpdateStage = (id: string, newStage: ProductionStage) => {
    setOrders(prev => prev.map(o => o.id === id ? { ...o, stage: newStage } : o));
    const target = orders.find(o => o.id === id);
    if (target) {
      showNotification(`Progres ${target.kikc} diperbarui ke tahap ${newStage}.`, 'info');
    }
  };

  // Machine Slot Handlers
  const handleAddSlot = (newSlot: MachineSlot) => {
    setSlots(prev => [...prev, newSlot]);
    showNotification(`Cycle mesin ${newSlot.mcId} berhasil diisi slot manual.`);
  };

  const handleDeleteSlot = (id: string) => {
    const target = slots.find(s => s.id === id);
    if (target) {
      setSlots(prev => prev.filter(s => s.id !== id));
      showNotification(`Slot Cycle ${target.kikc} pada mesin ${target.mcId} dikosongkan.`, 'warning');
    }
  };

  // Allocate ADJ lot to specific machine
  const handleAllocateFromAdj = (adjLot: MachineSlot, mcId: string) => {
    const newSlot: MachineSlot = {
      ...adjLot,
      id: `slot-adj-${Date.now()}`,
      mcId: mcId,
      isSisa: false
    };

    setSlots(prev => {
      const filtered = prev.filter(s => s.kikc.toUpperCase() !== adjLot.kikc.toUpperCase());
      return [...filtered, newSlot];
    });

    showNotification(`KIKC ${adjLot.kikc} berhasil dialokasikan ke Mesin ${mcId}!`);
  };

  // Allocate multiple ADJ lots to specific machine at once
  const handleAllocateMultipleFromAdj = (adjLots: MachineSlot[], mcId: string) => {
    if (adjLots.length === 0) return;

    setSlots(prev => {
      // Filter out any slots with duplicate KIKCs that we're about to add
      const kikcsToExclude = new Set(adjLots.map(l => l.kikc.toUpperCase()));
      const filtered = prev.filter(s => !kikcsToExclude.has(s.kikc.toUpperCase()));
      
      const newSlots = adjLots.map((adjLot, idx) => ({
        ...adjLot,
        id: `slot-adj-${Date.now()}-${idx}`,
        mcId: mcId,
        isSisa: false
      }));

      return [...filtered, ...newSlots];
    });

    showNotification(`${adjLots.length} Lot berhasil dialokasikan ke Mesin ${mcId}!`, 'success');
  };

  // Toggle Sisa status for a slot
  const handleToggleSisa = (id: string, isSisa: boolean) => {
    setSlots(prev => prev.map(s => s.id === id ? { ...s, isSisa } : s));
    const target = slots.find(s => s.id === id);
    if (target) {
      if (isSisa) {
        showNotification(`Slot ${target.kikc} ditandai sebagai Sisa yang belum tercelup.`, 'info');
      } else {
        showNotification(`Slot ${target.kikc} dilepas dari tanda Sisa.`, 'info');
      }
    }
  };

  // Transfer completed slots to CELUP (except those marked as Sisa)
  const handleTransfer = () => {
    const toTransfer = slots.filter(s => !s.isSisa);
    const remaining = slots.filter(s => s.isSisa);

    if (toTransfer.length === 0) {
      showNotification('Tidak ada slot aktif yang siap ditransfer (atau semua slot ditandai sebagai Sisa).', 'warning');
      return;
    }

    const nowStr = new Date().toLocaleString('id-ID');
    const transferred: MachineSlot[] = toTransfer.map(s => ({
      ...s,
      transferredAt: nowStr,
      stage: 'CELUP'
    }));

    setTransferredSlots(prev => [...transferred, ...prev]);
    setSlots(remaining);

    showNotification(`Berhasil mentransfer ${transferred.length} slot ke status CELUP! Sisa order tetap berada di mesin.`, 'success');
  };

  const handleClearTransferHistory = () => {
    setTransferredSlots([]);
    showNotification('Riwayat hasil transfer celup telah dikosongkan.', 'info');
  };

  const handleToggleAllocationMode = (mode: 'local' | 'sheet') => {
    setAllocationMode(mode);
    if (mode === 'sheet') {
      const activeSlots = adjLots.filter(lot => lot.mcId && lot.mcId.trim() !== '');
      setSlots(activeSlots);
      showNotification('Alokasi mesin disesuaikan otomatis dengan Google Sheet!', 'info');
    } else {
      showNotification('Alokasi mesin dikunci secara Lokal. Perubahan Anda tidak akan hilang saat refresh!', 'success');
    }
  };

  const handleSaveAllocationLog = (customTitle?: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const dateFormatted = formatDateIndonesian(allocationDate);
    const logTitle = customTitle?.trim() || `Alokasi ${dateFormatted} - Jam ${timeStr}`;

    const newLog: AllocationLog = {
      id: `log-${Date.now()}`,
      tanggal: allocationDate,
      title: logTitle,
      timestamp: now.toLocaleString('id-ID'),
      slots: [...slots]
    };

    setAllocationLogs(prev => [newLog, ...prev]);
    showNotification(`Alokasi berhasil disimpan sebagai Versi Log: "${logTitle}"!`, 'success');
  };

  const handleLoadAllocationLog = (log: AllocationLog) => {
    setSlots(log.slots);
    setAllocationDate(log.tanggal);
    showNotification(`Berhasil memuat alokasi dari Log: "${log.title}"`, 'success');
  };

  const handleDeleteAllocationLog = (id: string) => {
    setAllocationLogs(prev => prev.filter(log => log.id !== id));
    showNotification('Versi alokasi berhasil dihapus.', 'warning');
  };

  const handleClearSlots = () => {
    setSlots([]);
    showNotification('Semua mesin telah dikosongkan. Silakan buat alokasi baru!', 'warning');
  };

  const handlePullSlotsFromSheet = () => {
    const activeSlots = adjLots.filter(lot => lot.mcId && lot.mcId.trim() !== '');
    setSlots(activeSlots);
    showNotification('Berhasil menarik alokasi mesin dari Google Sheet!', 'success');
  };

  // Compute unique dates lists including today for selection
  const uniqueDates = Array.from(new Set([getTodayYyyyMmDd(), ...orders.map(o => o.tglRph)])).filter(Boolean).sort();

  // Filter both orders and slots dynamically for the StatsBanner Cards based on selectedDate
  const filteredOrdersForStats = selectedDate === 'All'
    ? orders
    : orders.filter(o => normalizeToYyyyMmDd(o.tglRph) === normalizeToYyyyMmDd(selectedDate));

  const filteredSlotsForStats = selectedDate === 'All'
    ? slots
    : slots.filter(s => {
        const order = orders.find(o => o.kikc.toUpperCase() === s.kikc.toUpperCase());
        if (order) {
          return normalizeToYyyyMmDd(order.tglRph) === normalizeToYyyyMmDd(selectedDate);
        }
        return true; // Fallback: keep visible if not in RPH orders
      });

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-800 font-sans" id="yarn-dyeing-app">
      
      {/* Top Professional Header */}
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800" id="app-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
          
          {/* Logo & Meta */}
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-xl text-white shadow-lg shadow-cyan-500/10">
              <Database size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight">DASHBOARD YARN DYEING</h1>
                <span className="px-2 py-0.5 bg-cyan-500/20 text-cyan-300 text-[9px] font-bold uppercase rounded-sm border border-cyan-500/30">
                  📊 Monitoring & Control
                </span>
              </div>
              <p className="text-xs text-slate-400">Rencana Pencelupan Harian & Alokasi Mesin Produksi</p>
            </div>
          </div>

          {/* Utility, Clock, & Active Date Picker */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Live Timedate Clock (Application Time) */}
            <div 
              className="bg-slate-800 border border-slate-700/80 px-3 py-1.5 rounded-lg flex items-center gap-2 text-slate-300 font-mono font-medium"
              title="Waktu Sistem Aplikasi (Live)"
            >
              <Calendar size={13} className="text-emerald-400" />
              <span>{formatDateTimeIndonesian(currentTime)}</span>
            </div>

            {/* Refresh/Sync Button */}
            <button 
              onClick={handleResetData}
              disabled={isSyncing}
              className={`px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${isSyncing ? 'animate-pulse' : ''}`}
              title="Segarkan data langsung dari Google Sheet"
            >
              <RotateCcw size={13} className={isSyncing ? 'animate-spin' : ''} />
              <span>{isSyncing ? 'Memuat...' : 'Refresh Data'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        
        {/* Real-time stats banner with calendar filter card prepended on the left */}
        <StatsBanner 
          orders={filteredOrdersForStats} 
          slots={slots} 
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
        />

        {/* Google Sheets Persistent Connection Banner */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4" id="google-sheets-connector-banner">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl shrink-0">
              <FileSpreadsheet size={20} />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-slate-800">Status Google Sheets</h4>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {spreadsheetId 
                  ? `Terhubung (ID: ${spreadsheetId})` 
                  : 'Belum terhubung. Silakan masukkan URL Google Sheet "Dashboard Order Celup Harian Dyeing".'
                }
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <input 
              type="text" 
              placeholder="Tempel URL Google Sheet (RPH)..." 
              value={spreadsheetUrlInput}
              onChange={(e) => setSpreadsheetUrlInput(e.target.value)}
              className="bg-slate-50 text-slate-700 text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 w-full md:w-80"
            />
            <button 
              onClick={handleConnectSpreadsheetUrl}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs hover:shadow-sm"
            >
              Link
            </button>
          </div>
        </div>        {/* Dynamic Tab Switcher */}
        <div className="border-b border-slate-200 flex justify-between items-center" id="tab-switcher-section">
          <div className="flex gap-1">
            
            {/* Tab 1: RPH PPIC */}
            <button
              onClick={() => setActiveTab('rph')}
              className={`pb-3.5 pt-2.5 px-4 font-bold text-xs uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 cursor-pointer rounded-t-xl ${
                activeTab === 'rph' 
                  ? 'border-cyan-600 text-cyan-700 bg-cyan-50/40 shadow-xs' 
                  : 'border-transparent text-slate-400 hover:text-cyan-600 hover:bg-cyan-50/20'
              }`}
              id="tab-rph"
            >
              <FileSpreadsheet size={15} className={activeTab === 'rph' ? 'text-cyan-600' : 'text-slate-400'} />
              <span>RPH PPIC</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                activeTab === 'rph' 
                  ? 'bg-cyan-600 text-white shadow-xs' 
                  : 'bg-cyan-50 text-cyan-600 border border-cyan-100'
              }`}>
                {filteredOrdersForStats.length}
              </span>
            </button>
            
            {/* Tab 2: Dashboard Order Celup */}
            <button
              onClick={() => setActiveTab('machines')}
              className={`pb-3.5 pt-2.5 px-4 font-bold text-xs uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 cursor-pointer rounded-t-xl ${
                activeTab === 'machines' 
                  ? 'border-emerald-600 text-emerald-700 bg-emerald-50/40 shadow-xs' 
                  : 'border-transparent text-slate-400 hover:text-emerald-600 hover:bg-emerald-50/20'
              }`}
              id="tab-machines"
            >
              <Cpu size={15} className={activeTab === 'machines' ? 'text-emerald-600' : 'text-slate-400'} />
              <span>Order Celup</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                activeTab === 'machines' 
                  ? 'bg-emerald-600 text-white shadow-xs' 
                  : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
              }`}>
                {slots.length}
              </span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-slate-400 text-xs">
            <Sliders size={13} />
            <span>Interactive Dashboard</span>
          </div>
        </div>

        {/* Tab Content Panels with motion animation */}
        <div className="relative" id="tab-panels-wrapper">
          <AnimatePresence mode="wait">
            {activeTab === 'rph' ? (
              <motion.div
                key="rph-panel"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25 }}
              >
                <RphTable 
                  orders={orders}
                  slots={slots}
                  selectedDate={selectedDate}
                  setSelectedDate={setSelectedDate}
                  onRefreshFromSheets={handleSyncFromSheets}
                  isSyncing={isSyncing}
                  user={user}
                  onSignOut={handleSignOut}
                  onUpdateStage={handleUpdateStage}
                />
              </motion.div>
            ) : (
              <motion.div
                key="machines-panel"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25 }}
              >
                <MachineGrid 
                  slots={slots}
                  adjLots={adjLots}
                  onAddSlot={handleAddSlot}
                  onDeleteSlot={handleDeleteSlot}
                  onAllocateFromAdj={handleAllocateFromAdj}
                  onAllocateMultipleFromAdj={handleAllocateMultipleFromAdj}
                  onToggleSisa={handleToggleSisa}
                  onTransfer={handleTransfer}
                  transferredSlots={transferredSlots}
                  onClearTransferHistory={handleClearTransferHistory}
                  allocationMode={allocationMode}
                  onToggleAllocationMode={handleToggleAllocationMode}
                  allocationDate={allocationDate}
                  onAllocationDateChange={setAllocationDate}
                  allocationLogs={allocationLogs}
                  onSaveAllocationLog={handleSaveAllocationLog}
                  onLoadAllocationLog={handleLoadAllocationLog}
                  onDeleteAllocationLog={handleDeleteAllocationLog}
                  onClearSlots={handleClearSlots}
                  onPullSlotsFromSheet={handlePullSlotsFromSheet}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Notification Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div 
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="fixed bottom-5 right-5 z-50 p-4 rounded-xl shadow-lg border flex items-center gap-2.5 max-w-sm text-xs font-semibold backdrop-blur-xs"
              style={{
                backgroundColor: toast.type === 'success' ? '#f0fdf4' : toast.type === 'warning' ? '#fef2f2' : '#f0f9ff',
                borderColor: toast.type === 'success' ? '#bbf7d0' : toast.type === 'warning' ? '#fecaca' : '#bae6fd',
                color: toast.type === 'success' ? '#166534' : toast.type === 'warning' ? '#991b1b' : '#075985',
              }}
              id="app-toast-notification"
            >
              <CheckCircle size={16} className={toast.type === 'success' ? 'text-emerald-600' : toast.type === 'warning' ? 'text-rose-600' : 'text-sky-600'} />
              <span>{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

      </main>

      {/* Modern Footer with Craft credits */}
      <footer className="bg-white border-t border-slate-100 py-6 mt-12 text-center text-xs text-slate-400" id="app-footer">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 Dashboard Monitoring & Control Yarn Dyeing.</p>
          <div className="flex gap-4">
            <span className="hover:text-slate-600 transition-colors cursor-help flex items-center gap-1">
              <HelpCircle size={12} />
              🟢 Dokumentasi Sistem (Powered by AI) 🟢
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
