import { RphOrder, MachineSlot, YarnTypeResume } from './types';

export const INITIAL_RPH_ORDERS: RphOrder[] = [];

export const INITIAL_MACHINE_SLOTS: MachineSlot[] = [];

export const INITIAL_ADJ_SLOTS: MachineSlot[] = [];

export const AVAILABLE_MACHINES = [
  "A18", "A20", "A21", "A0", "A25", "A50", "A100", "A8", "A9", "A10", "A11", "A12", "A13", "A14", "A15", "A16", "A17"
];

export const INITIAL_YARN_RESUMES: YarnTypeResume[] = [
  { yarnType: "DTY 150D/144 T. HIM", supplier: "RUM", orderQty: 792, realisasi: 0 },
  { yarnType: "RSV Ne 30'S", supplier: "EVA", orderQty: 895, realisasi: 0 },
  { yarnType: "TM Ne 100/2", supplier: "DAI", orderQty: 315, realisasi: 0 },
  { yarnType: "TR Ne 30'S", supplier: "EVA", orderQty: 24, realisasi: 0 },
  { yarnType: "TR Ne 40/2", supplier: "EVA", orderQty: 88, realisasi: 0 },
  { yarnType: "TR Ne 50'S", supplier: "ZHI", orderQty: 2148, realisasi: 0 }
];
