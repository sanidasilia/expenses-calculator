import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { exportUserData, queryTransactions, restoreUserData } from '../database/expensesdb';
import type {
    BackupData,
    BackupValidationResult,
    CSVExportOptions,
    RestoreResult,
    Transaction
} from '../types/finance';
import { BACKUP_APPLICATION, BACKUP_VERSION } from '../types/finance';
import { getSessionUserId } from './authSession';

const MAX_BACKUP_SIZE = 50 * 1024 * 1024;

function timestamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}_${String(d.getHours()).padStart(2,'0')}-${String(d.getMinutes()).padStart(2,'0')}-${String(d.getSeconds()).padStart(2,'0')}`;
}

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g,'""')}"`;
}

function isObject(value: unknown): value is Record<string,unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function validAmount(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) &&
    value > 0 && Number.isSafeInteger(Math.round(value*100));
}

function validId(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

async function saveFile(filename:string,content:string,mimeType:string):Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content],{type:mimeType});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('SHARING_NOT_AVAILABLE');
  }
  const file = new File(Paths.cache,filename);
  file.create({overwrite:true});
  file.write(content);
  await Sharing.shareAsync(file.uri,{
    mimeType,
    dialogTitle:filename,
    UTI:mimeType === 'application/json' ? 'public.json' : 'public.comma-separated-values-text'
  });
}

export function transactionsToCSV(
  transactions:Transaction[],
  options:CSVExportOptions
):string {
  const greek = options.language === 'el';
  const delimiter = options.delimiter ?? ';';
  const includeDescription = options.includeDescription !== false;
  const headers = greek
    ? ['Ημερομηνία','Τύπος','Κατηγορία','Ποσό','Νόμισμα']
    : ['Date','Type','Category','Amount','Currency'];

  if (includeDescription) headers.push(greek ? 'Περιγραφή' : 'Description');
  headers.push(greek ? 'Επαναλαμβανόμενη' : 'Recurring');

  const rows = transactions.map(item => {
    const type = item.type === 'income'
      ? greek ? 'Έσοδο' : 'Income'
      : greek ? 'Έξοδο' : 'Expense';
    const amount = greek
      ? item.amount.toFixed(2).replace('.',',')
      : item.amount.toFixed(2);

    const row = [
      item.date,
      type,
      item.category,
      amount,
      options.currency
    ];

    if (includeDescription) row.push(item.description ?? '');
    row.push(item.recurringId !== null
      ? greek ? 'Ναι' : 'Yes'
      : greek ? 'Όχι' : 'No');

    return row.map(csvCell).join(delimiter);
  });

  return '\uFEFF'+[
    headers.map(csvCell).join(delimiter),
    ...rows
  ].join('\r\n');
}

export async function exportCSV(options:CSVExportOptions):Promise<number> {
  const result = await queryTransactions({
    ...options.filters,
    limit:undefined,
    offset:undefined
  });
  const content = transactionsToCSV(result.transactions,options);
  await saveFile(
    `Expenses_${timestamp()}.csv`,
    content,
    'text/csv;charset=utf-8'
  );
  return result.transactions.length;
}

export async function createBackup():Promise<BackupData> {
  return await exportUserData();
}

export async function exportJSONBackup():Promise<BackupData> {
  const backup = await createBackup();
  await saveFile(
    `Expenses_Backup_${timestamp()}.json`,
    JSON.stringify(backup,null,2),
    'application/json'
  );
  return backup;
}

export function validateBackup(input:unknown):BackupValidationResult {
  const errors:string[] = [];
  const warnings:string[] = [];

  if (!isObject(input)) {
    return {
      valid:false,
      version:null,
      errors:['INVALID_BACKUP_FORMAT'],
      warnings
    };
  }

  const version = typeof input.version === 'number' ? input.version : null;

  if (input.application !== BACKUP_APPLICATION)
    errors.push('INVALID_BACKUP_APPLICATION');

  if (version !== BACKUP_VERSION)
    errors.push('UNSUPPORTED_BACKUP_VERSION');

  if (typeof input.exportedAt !== 'string' ||
      !Number.isFinite(Date.parse(input.exportedAt)))
    errors.push('INVALID_BACKUP_DATE');

  if (typeof input.username !== 'string')
    errors.push('INVALID_BACKUP_USERNAME');

  if (!isObject(input.data)) {
    errors.push('INVALID_BACKUP_DATA');
    return {valid:false,version,errors,warnings};
  }

  const data = input.data;
  const requiredArrays = [
    'transactions',
    'categories',
    'budgets',
    'categoryBudgets',
    'recurringTransactions',
    'savingsGoals',
    'savingsContributions'
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      errors.push(`INVALID_BACKUP_${key.toUpperCase()}`);
    } else {
      const records = data[key] as unknown[];
      if (records.some(record => !isObject(record)))
        errors.push(`INVALID_RECORDS_${key.toUpperCase()}`);
    }
  }

  if (Array.isArray(data.transactions)) {
    const ids = new Set<number>();

    data.transactions.forEach((item,index) => {
      if (!isObject(item)) return;
      if (
        !validId(item.id) ||
        !validAmount(item.amount) ||
        item.amountCents !== Math.round(Number(item.amount)*100) ||
        !validDate(item.date) ||
        typeof item.categoryId !== 'string' ||
        typeof item.category !== 'string' ||
        !['income','expense'].includes(String(item.type))
      ) {
        errors.push(`INVALID_TRANSACTION_${index+1}`);
      }

      if (typeof item.id === 'number') {
        if (ids.has(item.id))
          errors.push(`DUPLICATE_TRANSACTION_${item.id}`);
        ids.add(item.id);
      }
    });
  }

  if (Array.isArray(data.categories)) {
    const ids = new Set<string>();

    data.categories.forEach((item,index) => {
      if (!isObject(item)) return;
      if (
        typeof item.id !== 'string' ||
        !item.id ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        typeof item.icon !== 'string' ||
        typeof item.color !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(item.color) ||
        !['income','expense'].includes(String(item.type))
      ) {
        errors.push(`INVALID_CATEGORY_${index+1}`);
      }

      if (typeof item.id === 'string') {
        if (ids.has(item.id))
          errors.push(`DUPLICATE_CATEGORY_${item.id}`);
        ids.add(item.id);
      }
    });
  }

  for (const key of ['budgets','categoryBudgets']) {
    const records = data[key];

    if (Array.isArray(records)) {
      records.forEach((item,index) => {
        if (!isObject(item)) return;

        if (
          !validId(item.id) ||
          !validAmount(item.amount) ||
          !Number.isInteger(item.year) ||
          Number(item.year) < 1000 ||
          Number(item.year) > 9999 ||
          !Number.isInteger(item.month) ||
          Number(item.month) < 1 ||
          Number(item.month) > 12 ||
          typeof item.warningPercentage !== 'number' ||
          item.warningPercentage < 1 ||
          item.warningPercentage > 100 ||
          (key === 'categoryBudgets' && typeof item.categoryId !== 'string')
        ) {
          errors.push(`INVALID_${key.toUpperCase()}_${index+1}`);
        }
      });
    }
  }

  if (Array.isArray(data.recurringTransactions)) {
    data.recurringTransactions.forEach((item,index) => {
      if (!isObject(item)) return;

      if (
        !validId(item.id) ||
        !validAmount(item.amount) ||
        !validDate(item.startDate) ||
        typeof item.categoryId !== 'string' ||
        !['income','expense'].includes(String(item.type)) ||
        !['daily','weekly','biweekly','monthly','quarterly','yearly'].includes(String(item.frequency)) ||
        !['active','paused','completed'].includes(String(item.status)) ||
        (item.endDate != null && !validDate(item.endDate))
      ) {
        errors.push(`INVALID_RECURRING_${index+1}`);
      }
    });
  }

  const goalIds = new Set<number>();

  if (Array.isArray(data.savingsGoals)) {
    data.savingsGoals.forEach((item,index) => {
      if (!isObject(item)) return;

      if (
        !validId(item.id) ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        !validAmount(item.targetAmount) ||
        !['active','completed','archived'].includes(String(item.status)) ||
        (item.targetDate != null && !validDate(item.targetDate))
      ) {
        errors.push(`INVALID_SAVINGS_GOAL_${index+1}`);
      }

      if (typeof item.id === 'number') {
        if (goalIds.has(item.id))
          errors.push(`DUPLICATE_SAVINGS_GOAL_${item.id}`);
        goalIds.add(item.id);
      }
    });
  }

  if (Array.isArray(data.savingsContributions)) {
    data.savingsContributions.forEach((item,index) => {
      if (!isObject(item)) return;

      if (
        !validId(item.id) ||
        !validAmount(item.amount) ||
        !validDate(item.date) ||
        !['deposit','withdrawal'].includes(String(item.type)) ||
        typeof item.goalId !== 'number' ||
        !goalIds.has(item.goalId)
      ) {
        errors.push(`INVALID_SAVINGS_CONTRIBUTION_${index+1}`);
      }
    });
  }

  if (data.preferences !== null && !isObject(data.preferences))
    errors.push('INVALID_BACKUP_PREFERENCES');

  if (isObject(data.preferences)) {
    const p = data.preferences;

    if (!['el','en'].includes(String(p.language)))
      errors.push('INVALID_BACKUP_LANGUAGE');

    if (!['light','dark','system'].includes(String(p.theme)))
      errors.push('INVALID_BACKUP_THEME');

    if (!['EUR','USD','GBP','CHF','CAD','AUD','JPY'].includes(String(p.currency)))
      errors.push('INVALID_BACKUP_CURRENCY');
  }

  if (Array.isArray(data.transactions) && data.transactions.length === 0)
    warnings.push('BACKUP_HAS_NO_TRANSACTIONS');

  return {
    valid:errors.length === 0,
    version,
    errors,
    warnings
  };
}

export function parseBackup(content:string):BackupData {
  let parsed:unknown;

  try {
    parsed = JSON.parse(content.replace(/^\uFEFF/,''));
  } catch {
    throw new Error('INVALID_JSON_FILE');
  }

  const validation = validateBackup(parsed);

  if (!validation.valid) {
    throw new Error(validation.errors.join('\n'));
  }

  return parsed as BackupData;
}

export async function selectBackupFile():Promise<BackupData|null> {
  const result = await DocumentPicker.getDocumentAsync({
    type:['application/json','text/plain','application/octet-stream'],
    copyToCacheDirectory:true,
    multiple:false
  });

  if (result.canceled) return null;

  const asset = result.assets[0];

  if (!asset) return null;

  if (asset.size !== undefined && asset.size > MAX_BACKUP_SIZE)
    throw new Error('BACKUP_FILE_TOO_LARGE');

  let content:string;

  if (Platform.OS === 'web') {
    if (asset.file) {
      content = await asset.file.text();
    } else {
      const response = await fetch(asset.uri);
      if (!response.ok) throw new Error('BACKUP_READ_FAILED');
      content = await response.text();
    }
  } else {
    const file = new File(asset.uri);
    content = await file.text();
  }

if (new TextEncoder().encode(content).byteLength > MAX_BACKUP_SIZE)
        throw new Error('BACKUP_FILE_TOO_LARGE');

  return parseBackup(content);
}

export function getBackupSummary(backup:BackupData) {
  const data = backup.data;

  const incomeCents = data.transactions
    .filter(item => item.type === 'income')
    .reduce((sum,item) => sum+item.amountCents,0);

  const expenseCents = data.transactions
    .filter(item => item.type === 'expense')
    .reduce((sum,item) => sum+item.amountCents,0);

  return {
    username:backup.username,
    version:backup.version,
    exportedAt:backup.exportedAt,
    transactions:data.transactions.length,
    categories:data.categories.length,
    budgets:data.budgets.length,
    categoryBudgets:data.categoryBudgets.length,
    recurringTransactions:data.recurringTransactions.length,
    savingsGoals:data.savingsGoals.length,
    savingsContributions:data.savingsContributions.length,
    totalIncome:incomeCents/100,
    totalExpenses:expenseCents/100,
    balance:(incomeCents-expenseCents)/100,
    currency:data.preferences?.currency ?? 'EUR'
  };
} export async function restoreBackup(backup: BackupData): Promise<RestoreResult> {
  const validation = validateBackup(backup);
  if (!validation.valid) {
    throw new Error(validation.errors.join('\n'));
  }

  const userId = await getSessionUserId();
  if (!userId || !Number.isSafeInteger(userId)) {
    throw new Error('INVALID_SESSION');
  }

  const result = await restoreUserData(backup, userId);
  if (!result.success) {
    throw new Error('RESTORE_FAILED');
  }

  return {
    ...result,
    warnings: [...validation.warnings, ...result.warnings]
  };
}

export async function previewBackup() {
  const backup = await selectBackupFile();
  if (!backup) return null;

  return {
    backup,
    summary: getBackupSummary(backup),
    validation: validateBackup(backup)
  };
}