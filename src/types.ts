export type ProductionStage = 'RPH' | 'PLAN CELUP' | 'CELUP' | 'HYDROX' | 'RF' | 'REWINDING' | 'PACKING';

export interface RphOrder {
  id: string;
  no: number;
  tglRph: string;
  ikt: string;
  kikc: string;
  noBenang: string;
  wrnBenang: string;
  qty: number;
  cone: number;
  std: number;
  mc: string; // Machine identifier (e.g. A21, A18)
  customer: string;
  supplier: string;
  keterangan: string;
  realDye: string;
  realKg: number;
  prioritas: 'High' | 'Medium' | 'Low';
  stage: ProductionStage;
}

export interface MachineSlot {
  id: string;
  mcId: string; // e.g. A18, A20, A21
  kikc: string;
  warna: string;
  jenisBenang: string; // e.g. TR Ne 50'S
  supplier: string; // e.g. ZHI
  cone: number;
  kg: number;
  konsumsi: string; // equivalent to "KETERANGAN / KONSUMSI" from PDF
  isSisa?: boolean; // If checked, this slot is remaining and not transferred yet
  transferredAt?: string; // Log when it was moved to CELUP stage
  stage?: 'CELUP' | 'HYDROX' | 'RF' | 'SELESAI';
}

export interface YarnTypeResume {
  yarnType: string;
  supplier: string;
  orderQty: number;
  realisasi: number;
}

export interface AllocationLog {
  id: string;
  tanggal: string; // "YYYY-MM-DD"
  title: string; // Custom or auto title
  timestamp: string; // Readable timestamp e.g. "21 Juli 2026 10:15"
  slots: MachineSlot[];
}

