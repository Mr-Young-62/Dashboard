import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User,
  signOut
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { RphOrder, ProductionStage, MachineSlot } from '../types';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Add required readonly scopes for Sheets and Drive
provider.addScope('https://www.googleapis.com/auth/spreadsheets.readonly');
provider.addScope('https://www.googleapis.com/auth/drive.readonly');

// In-memory token cache
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Initialize auth state listener
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else {
        // Since Firebase onAuthStateChanged triggers on page reload,
        // we might have a user but no cached token.
        // In client-only SPA, user needs to sign-in again to get a fresh token.
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Sign-in with Google popup
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses dari Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error) {
    console.warn('Sign-in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const googleSignOut = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

/**
 * Searches Google Drive for a spreadsheet named "Dashboard Order Celup Harian Dyeing"
 * and fetches the rows from the "RPH" sheet.
 */
export const fetchRphFromSpreadsheet = async (accessToken: string): Promise<RphOrder[]> => {
  // 1. Search for the spreadsheet file by name
  const driveQuery = encodeURIComponent("name = 'Dashboard Order Celup Harian Dyeing' and mimeType = 'application/vnd.google-apps.spreadsheet'");
  const driveUrl = `https://www.googleapis.com/drive/v3/files?q=${driveQuery}&fields=files(id,name)`;
  
  const driveResponse = await fetch(driveUrl, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Accept': 'application/json'
    }
  });

  if (!driveResponse.ok) {
    const errorText = await driveResponse.text();
    throw new Error(`Drive API error: ${driveResponse.status} - ${errorText}`);
  }

  const driveData = await driveResponse.json();
  const files = driveData.files || [];
  if (files.length === 0) {
    throw new Error('Spreadsheet "Dashboard Order Celup Harian Dyeing" tidak ditemukan di Google Drive Anda. Pastikan nama file sesuai.');
  }

  const spreadsheetId = files[0].id;
  localStorage.setItem('yarn_dyeing_spreadsheet_id', spreadsheetId);
  
  // 2. Fetch RPH sheet values
  // Fetch values from cell A1 through Z500
  const range = 'RPH!A1:Z500';
  const sheetsUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;

  const sheetsResponse = await fetch(sheetsUrl, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Accept': 'application/json'
    }
  });

  if (!sheetsResponse.ok) {
    const errorText = await sheetsResponse.text();
    throw new Error(`Sheets API error: ${sheetsResponse.status} - ${errorText}`);
  }

  const sheetsData = await sheetsResponse.json();
  const rows: string[][] = sheetsData.values || [];

  if (rows.length < 2) {
    return []; // No data or only header
  }

  // Parse headers case-insensitively to find positions
  const headers = rows[0].map(h => String(h).toUpperCase().trim());
  
  const findColIndex = (aliases: string[]) => {
    return headers.findIndex(h => aliases.some(alias => h === alias || h.includes(alias)));
  };

  const tglIdx = findColIndex(['TGL RPH', 'TANGGAL RPH', 'TGL', 'TANGGAL']);
  const kikcIdx = findColIndex(['KIKC', 'KI/KC', 'KODE KIKC']);
  const noBenangIdx = findColIndex(['JNS & NO BENANG', 'NO BENANG', 'BENANG', 'JENIS BENANG', 'YARN']);
  const warnaIdx = findColIndex(['WARNA', 'WARNA BENANG', 'COLOUR']);
  const qtyIdx = findColIndex(['QTY (KG)', 'QTY', 'KG', 'QTY KG', 'JUMLAH']);
  const coneIdx = findColIndex(['CONES', 'CONE', 'JML CONE']);
  const stdIdx = findColIndex(['STD', 'STANDARD', 'STANDAR']);
  const mcIdx = findColIndex(['M/C', 'MC', 'MESIN']);
  const supplierIdx = findColIndex(['SUPPLIER', 'SUPP']);
  const ketIdx = findColIndex(['KETERANGAN', 'KET', 'RUJUKAN PKN']);
  const prioIdx = findColIndex(['PRIORITAS', 'PRIORITY']);

  // Convert rows to RphOrder objects
  const parsedOrders: RphOrder[] = [];
  
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    
    // Check if the KIKC code exists to verify it's a valid row
    const kikcVal = kikcIdx !== -1 && row[kikcIdx] ? String(row[kikcIdx]).trim() : '';
    if (!kikcVal) continue; // Skip empty rows

    // Read and parse values
    const tglRphVal = tglIdx !== -1 && row[tglIdx] ? String(row[tglIdx]).trim() : '';
    const noBenangVal = noBenangIdx !== -1 && row[noBenangIdx] ? String(row[noBenangIdx]).trim() : '';
    const warnaVal = warnaIdx !== -1 && row[warnaIdx] ? String(row[warnaIdx]).trim() : '';
    
    const qtyValStr = qtyIdx !== -1 && row[qtyIdx] ? String(row[qtyIdx]).trim() : '0';
    // Handle standard Indonesian dot/comma decimal separators or normal floats
    const cleanQtyStr = qtyValStr.replace(/\./g, '').replace(/,/g, '.');
    const qtyVal = parseFloat(cleanQtyStr) || 0;

    const coneValStr = coneIdx !== -1 && row[coneIdx] ? String(row[coneIdx]).trim() : '0';
    const coneVal = parseInt(coneValStr.replace(/\D/g, ''), 10) || 0;

    const stdValStr = stdIdx !== -1 && row[stdIdx] ? String(row[stdIdx]).trim() : '0';
    const stdVal = parseFloat(stdValStr.replace(/,/g, '.')) || 0;

    const mcVal = mcIdx !== -1 && row[mcIdx] ? String(row[mcIdx]).trim() : '';
    const supplierVal = supplierIdx !== -1 && row[supplierIdx] ? String(row[supplierIdx]).trim() : '';
    const ketVal = ketIdx !== -1 && row[ketIdx] ? String(row[ketIdx]).trim() : '';
    
    const prioValStr = prioIdx !== -1 && row[prioIdx] ? String(row[prioIdx]).trim().toLowerCase() : '';
    let prioVal: 'High' | 'Medium' | 'Low' = 'Medium';
    if (prioValStr.includes('high') || prioValStr.includes('penting') || prioValStr.includes('urgent')) {
      prioVal = 'High';
    } else if (prioValStr.includes('low') || prioValStr.includes('rendah')) {
      prioVal = 'Low';
    }

    parsedOrders.push({
      id: `sheet-${kikcVal}-${i}`,
      no: parsedOrders.length + 1,
      tglRph: tglRphVal,
      ikt: '',
      kikc: kikcVal,
      noBenang: noBenangVal,
      wrnBenang: warnaVal,
      qty: qtyVal,
      cone: coneVal,
      std: stdVal,
      mc: mcVal,
      customer: '',
      supplier: supplierVal,
      keterangan: ketVal,
      realDye: '',
      realKg: 0,
      prioritas: prioVal,
      stage: 'RPH' // Default stage when loaded
    });
  }

  return parsedOrders;
};

/**
 * Parses raw CSV text into a 2D array of cells.
 * Handles quoted cells with commas and newlines properly.
 */
export const parseCsv = (csvText: string): string[][] => {
  const lines: string[][] = [];
  let row: string[] = [];
  let insideQuote = false;
  let entry = '';

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (insideQuote && nextChar === '"') {
        entry += '"';
        i++; // skip next char
      } else {
        insideQuote = !insideQuote;
      }
    } else if (char === ',' && !insideQuote) {
      row.push(entry.trim());
      entry = '';
    } else if ((char === '\r' || char === '\n') && !insideQuote) {
      if (char === '\r' && nextChar === '\n') {
        i++; // skip \n
      }
      row.push(entry.trim());
      if (row.length > 0 && row.some(cell => cell !== '')) {
        lines.push(row);
      }
      row = [];
      entry = '';
    } else {
      entry += char;
    }
  }
  if (entry || row.length > 0) {
    row.push(entry.trim());
    lines.push(row);
  }
  return lines;
};

/**
 * Extracts a Spreadsheet ID from any Google Spreadsheet URL or returns the clean ID if already formatted.
 */
export const extractSpreadsheetId = (urlOrId: string): string => {
  const trimmed = urlOrId.trim();
  if (!trimmed.includes('/') && trimmed.length > 20) {
    return trimmed;
  }
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
};

/**
 * Fetches RPH data from a public Google Spreadsheet (must be shared as "Anyone with the link can view").
 */
export const fetchRphPublic = async (spreadsheetId: string): Promise<RphOrder[]> => {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  const range = 'RPH';
  const url = `https://docs.google.com/spreadsheets/d/${cleanId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(range)}`;
  
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Google Sheets API offline or invalid sheet. Status: ${response.status}. Please check if sheet "RPH" exists and the spreadsheet is shared as "Anyone with the link can view".`);
  }

  const csvText = await response.text();
  const rows = parseCsv(csvText);

  if (rows.length < 2) {
    return []; // No data or only header
  }

  // Parse headers case-insensitively to find positions
  const headers = rows[0].map(h => String(h).toUpperCase().trim());
  
  const findColIndex = (aliases: string[]) => {
    return headers.findIndex(h => aliases.some(alias => h === alias || h.includes(alias)));
  };

  const tglIdx = findColIndex(['TGL RPH', 'TANGGAL RPH', 'TGL', 'TANGGAL']);
  const kikcIdx = findColIndex(['KIKC', 'KI/KC', 'KODE KIKC']);
  const noBenangIdx = findColIndex(['JNS & NO BENANG', 'NO BENANG', 'BENANG', 'JENIS BENANG', 'YARN']);
  const warnaIdx = findColIndex(['WARNA', 'WARNA BENANG', 'COLOUR']);
  const qtyIdx = findColIndex(['QTY (KG)', 'QTY', 'KG', 'QTY KG', 'JUMLAH']);
  const coneIdx = findColIndex(['CONES', 'CONE', 'JML CONE']);
  const stdIdx = findColIndex(['STD', 'STANDARD', 'STANDAR']);
  const mcIdx = findColIndex(['M/C', 'MC', 'MESIN']);
  const supplierIdx = findColIndex(['SUPPLIER', 'SUPP']);
  const ketIdx = findColIndex(['KETERANGAN', 'KET', 'RUJUKAN PKN']);
  const prioIdx = findColIndex(['PRIORITAS', 'PRIORITY']);

  // Convert rows to RphOrder objects
  const parsedOrders: RphOrder[] = [];
  
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    
    // Check if the KIKC code exists to verify it's a valid row
    const kikcVal = kikcIdx !== -1 && row[kikcIdx] ? String(row[kikcIdx]).trim() : '';
    if (!kikcVal) continue; // Skip empty rows

    // Read and parse values
    const tglRphVal = tglIdx !== -1 && row[tglIdx] ? String(row[tglIdx]).trim() : '';
    const noBenangVal = noBenangIdx !== -1 && row[noBenangIdx] ? String(row[noBenangIdx]).trim() : '';
    const warnaVal = warnaIdx !== -1 && row[warnaIdx] ? String(row[warnaIdx]).trim() : '';
    
    const qtyValStr = qtyIdx !== -1 && row[qtyIdx] ? String(row[qtyIdx]).trim() : '0';
    // Handle standard Indonesian dot/comma decimal separators or normal floats
    const cleanQtyStr = qtyValStr.replace(/\./g, '').replace(/,/g, '.');
    const qtyVal = parseFloat(cleanQtyStr) || 0;

    const coneValStr = coneIdx !== -1 && row[coneIdx] ? String(row[coneIdx]).trim() : '0';
    const coneVal = parseInt(coneValStr.replace(/\D/g, ''), 10) || 0;

    const stdValStr = stdIdx !== -1 && row[stdIdx] ? String(row[stdIdx]).trim() : '0';
    const stdVal = parseFloat(stdValStr.replace(/,/g, '.')) || 0;

    const mcVal = mcIdx !== -1 && row[mcIdx] ? String(row[mcIdx]).trim() : '';
    const supplierVal = supplierIdx !== -1 && row[supplierIdx] ? String(row[supplierIdx]).trim() : '';
    const ketVal = ketIdx !== -1 && row[ketIdx] ? String(row[ketIdx]).trim() : '';
    
    const prioValStr = prioIdx !== -1 && row[prioIdx] ? String(row[prioIdx]).trim().toLowerCase() : '';
    let prioVal: 'High' | 'Medium' | 'Low' = 'Medium';
    if (prioValStr.includes('high') || prioValStr.includes('penting') || prioValStr.includes('urgent')) {
      prioVal = 'High';
    } else if (prioValStr.includes('low') || prioValStr.includes('rendah')) {
      prioVal = 'Low';
    }

    parsedOrders.push({
      id: `sheet-${kikcVal}-${i}`,
      no: parsedOrders.length + 1,
      tglRph: tglRphVal,
      ikt: '',
      kikc: kikcVal,
      noBenang: noBenangVal,
      wrnBenang: warnaVal,
      qty: qtyVal,
      cone: coneVal,
      std: stdVal,
      mc: mcVal,
      customer: '',
      supplier: supplierVal,
      keterangan: ketVal,
      realDye: '',
      realKg: 0,
      prioritas: prioVal,
      stage: 'RPH' // Default stage when loaded
    });
  }

  return parsedOrders;
};

/**
 * Parses ADJ rows into MachineSlot objects.
 * AB is column index 27 (NO_KIKC,C,7)
 * B is column index 1 (STATUS DYEING)
 */
export const parseAdjRows = (rows: string[][]): MachineSlot[] => {
  if (rows.length < 2) return [];
  const headers = rows[0].map(h => String(h).toUpperCase().trim());
  
  const findColIndex = (aliases: string[]) => {
    return headers.findIndex(h => aliases.some(alias => h === alias || h.includes(alias)));
  };

  // Find column indices with highly resilient matches
  let statusIdx = headers.findIndex(h => h.includes('STATUS DYEING') || h === 'STATUS' || h === 'STS' || h.includes('STATUS_DYEING') || h.includes('STATUS DYEING,C,1'));
  if (statusIdx === -1) statusIdx = findColIndex(['STATUS DYEING', 'STATUS', 'STS']);
  if (statusIdx === -1 && headers.length > 1) statusIdx = 1; // Fallback to column B

  let kikcIdx = headers.findIndex(h => h.includes('NO_KIKC') || h === 'KIKC' || h.includes('KI/KC') || h === 'KODE KIKC' || h.includes('NO_KIKC,C,7'));
  if (kikcIdx === -1) {
    kikcIdx = findColIndex(['KIKC', 'KI/KC', 'KODE KIKC']);
  }
  if (kikcIdx === -1 && headers.length > 27) kikcIdx = 27; // Fallback to column AB

  let mcIdx = headers.findIndex(h => h.includes('NO_MC') || h === 'MC' || h === 'M/C' || h.includes('MESIN') || h.includes('NO_MC,C,5'));
  if (mcIdx === -1) {
    mcIdx = findColIndex(['M/C', 'MC', 'MESIN']);
  }
  if (mcIdx === -1 && headers.length > 32) mcIdx = 32; // Fallback to column AG (index 32)

  let warnaIdx = headers.findIndex(h => h.includes('WRN_BNG') || h.includes('WRN_BENANG') || h.includes('WARNA_BENANG') || h.includes('WARNA') || h.includes('COLOUR') || h === 'WRN' || h.includes('WARNA,C,20'));
  if (warnaIdx === -1) warnaIdx = findColIndex(['WRN_BNG', 'WRN_BENANG', 'WARNA', 'COLOUR']);
  if (warnaIdx === -1 && headers.length > 19) warnaIdx = 19; // Fallback to column T (index 19)

  let noBenangIdx = headers.findIndex(h => h.includes('NO_BNG') || h.includes('NO BENANG') || h.includes('NO_BENANG') || h.includes('JNS & NO BENANG') || h.includes('JENIS BENANG') || h.includes('BENANG') || h.includes('YARN'));
  if (noBenangIdx === -1) noBenangIdx = findColIndex(['NO_BNG', 'NO BENANG', 'BENANG', 'JENIS BENANG', 'YARN']);
  if (noBenangIdx === -1 && headers.length > 18) noBenangIdx = 18; // Fallback to column S (index 18)

  let supplierIdx = headers.findIndex(h => h.includes('RINCI') || h.includes('SUPPLIER') || h.includes('SUPP') || h.includes('SUPPLIER,C,20'));
  if (supplierIdx === -1) supplierIdx = findColIndex(['RINCI', 'SUPPLIER', 'SUPP']);
  if (supplierIdx === -1 && headers.length > 25) supplierIdx = 25; // Fallback to column Z (index 25)

  let qtyIdx = headers.findIndex(h => h.includes('BERAT') || h.includes('QTY') || h.includes('KG') || h.includes('JUMLAH') || h.includes('QTY (KG)') || h.includes('QTY,N,10,2') || h.includes('QTY_KG'));
  if (qtyIdx === -1) qtyIdx = findColIndex(['BERAT', 'QTY', 'KG', 'JUMLAH']);
  if (qtyIdx === -1 && headers.length > 35) qtyIdx = 35; // Fallback to column AJ (index 35)

  let coneIdx = headers.findIndex(h => h === 'CONE,N,5,0' || h === 'CONE' || h === 'CONES' || h === 'CONES,N,10,0' || h === 'CONE,N,10,0' || h === 'JML CONE');
  if (coneIdx === -1) {
    coneIdx = headers.findIndex(h => h.includes('CONE,N') || h.includes('CONES,N'));
  }
  if (coneIdx === -1) {
    coneIdx = headers.findIndex(h => h === 'CONE' || h === 'CONES' || h.startsWith('CONE,') || h.startsWith('CONES,'));
  }
  if (coneIdx === -1) coneIdx = findColIndex(['CONE', 'CONES']);
  if (coneIdx === -1 && headers.length > 39) coneIdx = 39; // Fallback to column AN (index 39)

  let ketIdx = headers.findIndex(h => h.includes('KET') || h.includes('KETERANGAN') || h.includes('KONSUMSI') || h.includes('RUJUKAN PKN') || h.includes('KETERANGAN,C,30'));
  if (ketIdx === -1) ketIdx = findColIndex(['KET', 'KETERANGAN', 'KONSUMSI']);
  if (ketIdx === -1 && headers.length > 50) ketIdx = 50; // Fallback to column AY (index 50)

  const parsedSlots: MachineSlot[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    // Check status B
    const statusVal = statusIdx !== -1 && row.length > statusIdx && row[statusIdx] 
      ? String(row[statusIdx]).trim().toUpperCase() 
      : (row[1] ? String(row[1]).trim().toUpperCase() : '');
    if (statusVal !== 'B') continue;

    // Check KIKC
    const kikcVal = kikcIdx !== -1 && row.length > kikcIdx && row[kikcIdx] 
      ? String(row[kikcIdx]).trim() 
      : (row[27] ? String(row[27]).trim() : '');
    if (!kikcVal) continue;

    // Extract other fields with robust index boundary checks
    const mcVal = mcIdx !== -1 && row.length > mcIdx && row[mcIdx] ? String(row[mcIdx]).trim() : '';
    const warnaVal = warnaIdx !== -1 && row.length > warnaIdx && row[warnaIdx] ? String(row[warnaIdx]).trim() : '';
    const noBenangVal = noBenangIdx !== -1 && row.length > noBenangIdx && row[noBenangIdx] ? String(row[noBenangIdx]).trim() : '';
    const supplierVal = supplierIdx !== -1 && row.length > supplierIdx && row[supplierIdx] ? String(row[supplierIdx]).trim() : '';
    
    const qtyValStr = qtyIdx !== -1 && row.length > qtyIdx && row[qtyIdx] ? String(row[qtyIdx]).trim() : '0';
    const cleanQtyStr = qtyValStr.replace(/\./g, '').replace(/,/g, '.');
    const qtyVal = parseFloat(cleanQtyStr) || 0;

    const coneValStr = coneIdx !== -1 && row.length > coneIdx && row[coneIdx] ? String(row[coneIdx]).trim() : '0';
    const cleanConeStr = coneValStr.replace(/\./g, '').replace(/,/g, '.');
    const coneVal = Math.round(parseFloat(cleanConeStr)) || 0;

    const ketVal = ketIdx !== -1 && row.length > ketIdx && row[ketIdx] ? String(row[ketIdx]).trim() : '';

    parsedSlots.push({
      id: `adj-sheet-${kikcVal}-${i}-${Date.now()}`,
      mcId: mcVal,
      kikc: kikcVal,
      warna: warnaVal,
      jenisBenang: noBenangVal,
      supplier: supplierVal,
      cone: coneVal,
      kg: qtyVal,
      konsumsi: ketVal
    });
  }

  return parsedSlots;
};

/**
 * Searches Google Drive for a spreadsheet named "Dashboard Order Celup Harian Dyeing"
 * and fetches the rows from the "ADJ" sheet.
 */
export const fetchAdjFromSpreadsheet = async (accessToken: string): Promise<MachineSlot[]> => {
  // 1. Search for the spreadsheet file by name
  const driveQuery = encodeURIComponent("name = 'Dashboard Order Celup Harian Dyeing' and mimeType = 'application/vnd.google-apps.spreadsheet'");
  const driveUrl = `https://www.googleapis.com/drive/v3/files?q=${driveQuery}&fields=files(id,name)`;
  
  const driveResponse = await fetch(driveUrl, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Accept': 'application/json'
    }
  });

  if (!driveResponse.ok) {
    const errorText = await driveResponse.text();
    throw new Error(`Drive API error: ${driveResponse.status} - ${errorText}`);
  }

  const driveData = await driveResponse.json();
  const files = driveData.files || [];
  if (files.length === 0) {
    throw new Error('Spreadsheet "Dashboard Order Celup Harian Dyeing" tidak ditemukan di Google Drive Anda. Pastikan nama file sesuai.');
  }

  const spreadsheetId = files[0].id;
  
  // 2. Fetch ADJ sheet values
  const range = 'ADJ!A1:AZ1500';
  const sheetsUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;

  const sheetsResponse = await fetch(sheetsUrl, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Accept': 'application/json'
    }
  });

  if (!sheetsResponse.ok) {
    const errorText = await sheetsResponse.text();
    throw new Error(`Sheets API error: ${sheetsResponse.status} - ${errorText}`);
  }

  const sheetsData = await sheetsResponse.json();
  const rows: string[][] = sheetsData.values || [];

  return parseAdjRows(rows);
};

/**
 * Fetches ADJ data from a public Google Spreadsheet.
 */
export const fetchAdjPublic = async (spreadsheetId: string): Promise<MachineSlot[]> => {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  const range = 'ADJ';
  const url = `https://docs.google.com/spreadsheets/d/${cleanId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(range)}`;
  
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Google Sheets API offline or invalid sheet. Status: ${response.status}. Please check if sheet "ADJ" exists and the spreadsheet is shared as "Anyone with the link can view".`);
  }

  const csvText = await response.text();
  const rows = parseCsv(csvText);

  return parseAdjRows(rows);
};

/**
 * Normalizes Indonesian and English date formats to standard YYYY-MM-DD string.
 */
export const normalizeToYyyyMmDd = (dateStr: string): string => {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  
  const months = [
    'januari', 'februari', 'maret', 'april', 'mei', 'juni',
    'juli', 'agustus', 'september', 'oktober', 'november', 'desember'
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
      const idxId = months.findIndex(m => m === part);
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
          months.findIndex(m => m === part) === -1 &&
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
      } else {
        day = p0;
        monthIdx = p1 - 1;
        year = p2 < 100 ? 2000 + p2 : p2;
      }
    }

    if (!isNaN(day) && monthIdx >= 0 && monthIdx < 12 && !isNaN(year)) {
      const paddedDay = String(day).padStart(2, '0');
      const paddedMonth = String(monthIdx + 1).padStart(2, '0');
      return `${year}-${paddedMonth}-${paddedDay}`;
    }
  }

  try {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dy = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${dy}`;
    }
  } catch (e) {}

  return dateStr;
};

/**
 * Returns today's date in local system YYYY-MM-DD format.
 */
export const getTodayYyyyMmDd = (): string => {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};
