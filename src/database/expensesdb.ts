import * as SQLite from 'expo-sqlite';

import { getSessionUserId } from '../services/authSession';

import {
  DEFAULT_USER_PREFERENCES,
  createEmptyFinancialSummary,
  fromCents,
  toCents
} from '../types/finance';

import type {
  BackupData,
  Budget,
  BudgetInput,
  Category,
  CategoryBudget,
  CategoryBudgetInput,
  CategoryId,
  CategoryInput,
  CustomCategory,
  Expense,
  FinancialSummary,
  Income,
  LocalUser,
  RecurringExecutionResult,
  RecurringTransaction,
  RecurringTransactionInput,
  SavingsContribution,
  SavingsContributionInput,
  SavingsGoal,
  SavingsGoalInput,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionQueryResult,
  TransactionType,
  UserCredentials,
  UserPreferences,
  UserPreferencesInput,
  WriteResult
} from '../types/finance';

import {
  categoryNameExists,
  findDefaultCategoryByName,
  getDefaultCategoryById,
  getSafeCategoryColor,
  getSafeCategoryIcon,
  mergeCategories,
  normalizeCategoryName,
  validateCategoryInput
} from '../constants/categories';

export * from '../types/finance';

// ==========================================
// DATABASE CONFIGURATION
// ==========================================

const dbPromise = SQLite.openDatabaseAsync('expenses.db');

let setupPromise: Promise<void> | null = null;

type Database = SQLite.SQLiteDatabase;

type SqlValue = string | number | null;

type Row = Record<string, any>;

const now = () => new Date().toISOString();

// ==========================================
// VALIDATION HELPERS
// ==========================================

function validateDate(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('INVALID_DATE');
  }

  const parsed = new Date(`${value}T00:00:00Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('INVALID_DATE');
  }
}

function validateMonth(year: number, month: number): void {
  if (
    !Number.isInteger(year) ||
    year < 1000 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new Error('INVALID_MONTH');
  }
}

function positiveCents(amount: number): number {
  const cents = toCents(amount);

  if (cents <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  return cents;
}

function validateType(type: TransactionType): void {
  if (type !== 'expense' && type !== 'income') {
    throw new Error('INVALID_TRANSACTION_TYPE');
  }
}

function validateWarning(value: number): number {
  if (
    !Number.isFinite(value) ||
    value < 1 ||
    value > 100
  ) {
    throw new Error('INVALID_WARNING_PERCENTAGE');
  }

  return value;
}

function localDate(): string {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function monthRange(year: number, month: number) {
  validateMonth(year, month);

  const m = String(month).padStart(2, '0');

  const lastDay = new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

  return {
    startDate: `${year}-${m}-01`,
    endDate: `${year}-${m}-${String(lastDay).padStart(2, '0')}`
  };
}

// ==========================================
// DATABASE INITIALIZATION
// ==========================================

async function initialize(): Promise<void> {
  const db = await dbPromise;

  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
  `);

  await db.withExclusiveTransactionAsync(async txn => {

    await txn.execAsync(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        passwordHash TEXT NOT NULL,
        passwordSalt TEXT NOT NULL,
        hashAlgorithm TEXT NOT NULL,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER REFERENCES users(id),
        type TEXT NOT NULL DEFAULT 'expense',
        amount REAL NOT NULL,
        amountCents INTEGER NOT NULL DEFAULT 0,
        categoryId TEXT,
        category TEXT NOT NULL,
        description TEXT,
        date TEXT NOT NULL,
        recurringId INTEGER,
        recurringOccurrence TEXT,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id),
        type TEXT NOT NULL,
        name TEXT NOT NULL,
        nameKey TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        isArchived INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT,
        UNIQUE(userId, type, nameKey)
      );

      CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id),
        year INTEGER NOT NULL,
        month INTEGER NOT NULL,
        amountCents INTEGER NOT NULL,
        warningPercentage REAL NOT NULL DEFAULT 80,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT,
        UNIQUE(userId, year, month)
      );

      CREATE TABLE IF NOT EXISTS categoryBudgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id),
        categoryId TEXT NOT NULL,
        year INTEGER NOT NULL,
        month INTEGER NOT NULL,
        amountCents INTEGER NOT NULL,
        warningPercentage REAL NOT NULL DEFAULT 80,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT,
        UNIQUE(userId, categoryId, year, month)
      );

      CREATE TABLE IF NOT EXISTS recurringTransactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id),
        type TEXT NOT NULL,
        amountCents INTEGER NOT NULL,
        categoryId TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        frequency TEXT NOT NULL,
        startDate TEXT NOT NULL,
        endDate TEXT,
        nextRunDate TEXT,
        lastRunDate TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS savingsGoals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id),
        name TEXT NOT NULL,
        description TEXT,
        targetAmountCents INTEGER NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        targetDate TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS savingsContributions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id),
        goalId INTEGER NOT NULL REFERENCES savingsGoals(id),
        type TEXT NOT NULL,
        amountCents INTEGER NOT NULL,
        description TEXT,
        date TEXT NOT NULL,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS userPreferences (
        userId INTEGER PRIMARY KEY REFERENCES users(id),
        language TEXT NOT NULL DEFAULT 'el',
        theme TEXT NOT NULL DEFAULT 'system',
        currency TEXT NOT NULL DEFAULT 'EUR',
        budgetWarnings INTEGER NOT NULL DEFAULT 1,
        budgetWarningPercentage REAL NOT NULL DEFAULT 80,
        showBalance INTEGER NOT NULL DEFAULT 1,
        showSavings INTEGER NOT NULL DEFAULT 1,
        showBudget INTEGER NOT NULL DEFAULT 1,
        firstDayOfWeek INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS recurringOccurrences (
        userId INTEGER NOT NULL REFERENCES users(id),
        recurringId INTEGER NOT NULL,
        occurrenceDate TEXT NOT NULL,
        PRIMARY KEY(userId, recurringId, occurrenceDate)
      );
    `);

    // ======================================
    // MIGRATE EXISTING DATABASE
    // ======================================

    await ensureColumn(
      txn, 'expenses', 'userId',
      'INTEGER REFERENCES users(id)'
    );

    await ensureColumn(
      txn, 'expenses', 'type',
      "TEXT NOT NULL DEFAULT 'expense'"
    );

    await ensureColumn(
      txn, 'expenses', 'amountCents',
      'INTEGER NOT NULL DEFAULT 0'
    );

    await ensureColumn(
      txn, 'expenses', 'categoryId', 'TEXT'
    );

    await ensureColumn(
      txn, 'expenses', 'recurringId', 'INTEGER'
    );

    await ensureColumn(
      txn, 'expenses', 'recurringOccurrence', 'TEXT'
    );

    await ensureColumn(
      txn, 'expenses', 'updatedAt', 'TEXT'
    );

    await ensureColumn(
      txn, 'categories', 'isArchived',
      'INTEGER NOT NULL DEFAULT 0'
    );

    await ensureColumn(
      txn, 'categories', 'updatedAt', 'TEXT'
    );

    // Convert legacy decimal amounts to cents.

    await txn.execAsync(`
      UPDATE expenses
      SET amountCents = CAST(ROUND(amount * 100) AS INTEGER)
      WHERE amountCents = 0 AND amount <> 0;
    `);

    await migrateCategoryIds(txn);

    // Preserve existing recurring occurrences.

    await txn.execAsync(`
      INSERT OR IGNORE INTO recurringOccurrences (
        userId, recurringId, occurrenceDate
      )
      SELECT userId, recurringId, recurringOccurrence
      FROM expenses
      WHERE userId IS NOT NULL
        AND recurringId IS NOT NULL
        AND recurringOccurrence IS NOT NULL;
    `);

    // ======================================
    // INDEXES
    // ======================================

    await txn.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_finance_user_date
      ON expenses(userId, date DESC);

      CREATE INDEX IF NOT EXISTS idx_finance_user_type
      ON expenses(userId, type, date DESC);

      CREATE INDEX IF NOT EXISTS idx_finance_category
      ON expenses(userId, categoryId);

      CREATE INDEX IF NOT EXISTS idx_finance_categories
      ON categories(userId, type, isArchived);

      CREATE INDEX IF NOT EXISTS idx_finance_recurring
      ON recurringTransactions(userId, status, nextRunDate);

      CREATE INDEX IF NOT EXISTS idx_finance_savings
      ON savingsGoals(userId, status);

      CREATE INDEX IF NOT EXISTS idx_finance_contributions
      ON savingsContributions(userId, goalId);

      CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_occurrence
      ON expenses(userId, recurringId, recurringOccurrence)
      WHERE recurringId IS NOT NULL
        AND recurringOccurrence IS NOT NULL;
    `);
  });
}

async function ensureColumn(
  db: Database,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`
  );

  if (!columns.some(item => item.name === column)) {
    await db.execAsync(
      `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`
    );
  }
}

async function migrateCategoryIds(
  db: Database
): Promise<void> {
  const transactions = await db.getAllAsync<Row>(`
    SELECT id, userId, type, category
    FROM expenses
    WHERE categoryId IS NULL OR categoryId = ''
  `);

  for (const transaction of transactions) {
    const type: TransactionType =
      transaction.type === 'income' ? 'income' : 'expense';

    const name = String(transaction.category || 'Other');

    const custom = await db.getFirstAsync<Row>(
      `SELECT id FROM categories
       WHERE userId = ? AND type = ? AND nameKey = ?`,
      [
        transaction.userId,
        type,
        normalizeCategoryName(name)
      ]
    );

    const defaultCategory =
      findDefaultCategoryByName(name, type);

    const categoryId = custom
      ? `custom:${custom.id}`
      : defaultCategory
        ? defaultCategory.id
        : `legacy:${type}:${encodeURIComponent(
            normalizeCategoryName(name)
          )}`;

    await db.runAsync(
      'UPDATE expenses SET categoryId = ? WHERE id = ?',
      [categoryId, transaction.id]
    );
  }
}

export function initDatabase(): Promise<void> {
  if (!setupPromise) {
    setupPromise = initialize().catch(error => {
      setupPromise = null;
      throw error;
    });
  }

  return setupPromise;
}

// ==========================================
// AUTHENTICATION
// ==========================================

async function requireUserId(): Promise<number> {
  await initDatabase();

  const userId = await getSessionUserId();

  if (
    !userId ||
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {
    throw new Error('AUTHENTICATION_REQUIRED');
  }

  const user = await (await dbPromise).getFirstAsync(
    'SELECT id FROM users WHERE id = ?',
    [userId]
  );

  if (!user) {
    throw new Error('USER_NOT_FOUND');
  }

  return userId;
}

export async function getUserByUsername(
  username: string
): Promise<UserCredentials | null> {
  await initDatabase();

  return (await dbPromise).getFirstAsync<UserCredentials>(
    `SELECT id, username, passwordHash,
            passwordSalt, hashAlgorithm
     FROM users
     WHERE username = ? COLLATE NOCASE`,
    [username.trim()]
  );
}

export async function getUserById(
  id: number
): Promise<LocalUser | null> {
  await initDatabase();

  return (await dbPromise).getFirstAsync<LocalUser>(
    `SELECT id, username, createdAt
     FROM users WHERE id = ?`,
    [id]
  );
}

export async function createUser(
  username: string,
  passwordHash: string,
  passwordSalt: string,
  hashAlgorithm: string
): Promise<number> {
  const name = username.trim();

  if (!/^[a-zA-Z0-9_]{3,30}$/.test(name)) {
    throw new Error('INVALID_USERNAME');
  }

  if (!passwordHash || !passwordSalt || !hashAlgorithm) {
    throw new Error('INVALID_PASSWORD_DATA');
  }

  await initDatabase();

  const result = await (await dbPromise).runAsync(
    `INSERT INTO users (
       username, passwordHash,
       passwordSalt, hashAlgorithm
     ) VALUES (?, ?, ?, ?)`,
    [name, passwordHash, passwordSalt, hashAlgorithm]
  );

  return result.lastInsertRowId;
}

export async function updatePassword(
  expectedUserId: number,
  currentPasswordHash: string,
  passwordHash: string,
  passwordSalt: string,
  hashAlgorithm: string
): Promise<void> {
  const userId = await requireUserId();

  if (userId !== expectedUserId) {
    throw new Error('INVALID_SESSION');
  }

  if (
    !currentPasswordHash ||
    !passwordHash ||
    !passwordSalt ||
    !hashAlgorithm
  ) {
    throw new Error('INVALID_PASSWORD_DATA');
  }

  const result = await (await dbPromise).runAsync(
    `UPDATE users
     SET passwordHash = ?,
         passwordSalt = ?,
         hashAlgorithm = ?
     WHERE id = ? AND passwordHash = ?`,
    [
      passwordHash,
      passwordSalt,
      hashAlgorithm,
      userId,
      currentPasswordHash
    ]
  );

  if (result.changes !== 1) {
    throw new Error('PASSWORD_UPDATE_FAILED');
  }
}

// ==========================================
// DATA MAPPERS
// ==========================================

function mapTransaction(row: Row): Transaction {
  return {
    ...row,
    amount: fromCents(row.amountCents),
    recurringId: row.recurringId ?? null,
    recurringOccurrence: row.recurringOccurrence ?? null
  } as Transaction;
}

function mapCategory(row: Row): CustomCategory {
  return {
    id: `custom:${row.id}`,
    userId: row.userId,
    type: row.type,
    name: row.name,
    icon: getSafeCategoryIcon(row.icon),
    color: getSafeCategoryColor(row.color),
    isDefault: false,
    isArchived: Boolean(row.isArchived),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt ?? undefined
  };
}

function mapAmount<T>(row: Row): T {
  return {
    ...row,
    amount: fromCents(row.amountCents)
  } as T;
}

function mapGoal(row: Row): SavingsGoal {
  return {
    ...row,
    targetAmount: fromCents(row.targetAmountCents)
  } as SavingsGoal;
}

function mapPreferences(row: Row): UserPreferences {
  return {
    ...row,
    budgetWarnings: Boolean(row.budgetWarnings),
    showBalance: Boolean(row.showBalance),
    showSavings: Boolean(row.showSavings),
    showBudget: Boolean(row.showBudget)
  } as UserPreferences;
}

function customNumericId(id: CategoryId): number {
  if (!/^custom:\d+$/.test(id)) {
    throw new Error('INVALID_CATEGORY_ID');
  }

  const value = Number(id.slice(7));

  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error('INVALID_CATEGORY_ID');
  }

  return value;
}

// ==========================================
// CUSTOM CATEGORIES
// ==========================================

async function readCustomCategories(
  db: Database,
  userId: number,
  includeArchived = false
): Promise<CustomCategory[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT * FROM categories
     WHERE userId = ?
     ${includeArchived ? '' : 'AND isArchived = 0'}
     ORDER BY nameKey ASC`,
    [userId]
  );

  return rows.map(mapCategory);
}

export async function getCustomCategories(
  type?: TransactionType,
  includeArchived = false
): Promise<CustomCategory[]> {
  const userId = await requireUserId();

  const categories = await readCustomCategories(
    await dbPromise,
    userId,
    includeArchived
  );

  return type
    ? categories.filter(item => item.type === type)
    : categories;
}

export async function getCategories(
  type?: TransactionType,
  includeArchived = false
): Promise<Category[]> {
  return mergeCategories(
    await getCustomCategories(type, includeArchived),
    type,
    includeArchived
  );
}

async function resolveStoredCategory(
  db: Database,
  userId: number,
  id: CategoryId,
  type: TransactionType,
  allowArchived = false
): Promise<Category> {
  validateType(type);

  const defaultCategory = getDefaultCategoryById(id);

  if (defaultCategory && defaultCategory.type === type) {
    return defaultCategory;
  }

  if (!id.startsWith('custom:')) {
    throw new Error('CATEGORY_NOT_FOUND');
  }

  const row = await db.getFirstAsync<Row>(
    `SELECT * FROM categories
     WHERE id = ? AND userId = ? AND type = ?`,
    [customNumericId(id), userId, type]
  );

  if (!row || (!allowArchived && row.isArchived)) {
    throw new Error('CATEGORY_NOT_FOUND');
  }

  return mapCategory(row);
}

export async function getCategoryById(
  id: CategoryId
): Promise<Category | null> {
  const userId = await requireUserId();

  const builtIn = getDefaultCategoryById(id);

  if (builtIn) return builtIn;

  if (!id.startsWith('custom:')) return null;

  const row = await (await dbPromise).getFirstAsync<Row>(
    'SELECT * FROM categories WHERE id = ? AND userId = ?',
    [customNumericId(id), userId]
  );

  return row ? mapCategory(row) : null;
}

export async function createCategory(
  input: CategoryInput
): Promise<CategoryId> {
  const userId = await requireUserId();
  const data = validateCategoryInput(input);
  const db = await dbPromise;

  let id = '';

  await db.withExclusiveTransactionAsync(async txn => {
    const existing = await readCustomCategories(
      txn, userId, true
    );

    if (categoryNameExists(
      data.name, data.type, existing
    )) {
      throw new Error('CATEGORY_ALREADY_EXISTS');
    }

    const result = await txn.runAsync(
      `INSERT INTO categories (
         userId, type, name, nameKey, icon, color
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        data.type,
        data.name,
        normalizeCategoryName(data.name),
        data.icon,
        data.color
      ]
    );

    id = `custom:${result.lastInsertRowId}`;
  });

  return id;
}

export async function updateCategory(
  id: CategoryId,
  input: CategoryInput
): Promise<void> {
  const userId = await requireUserId();
  const data = validateCategoryInput(input);
  const db = await dbPromise;

  await db.withExclusiveTransactionAsync(async txn => {
    const row = await txn.getFirstAsync<Row>(
      'SELECT * FROM categories WHERE id = ? AND userId = ?',
      [customNumericId(id), userId]
    );

    if (!row) {
      throw new Error('CATEGORY_NOT_FOUND');
    }

    if (row.type !== data.type) {
      throw new Error('CATEGORY_TYPE_CANNOT_CHANGE');
    }

    const categories = await readCustomCategories(
      txn, userId, true
    );

    if (categoryNameExists(
      data.name, data.type, categories, id
    )) {
      throw new Error('CATEGORY_ALREADY_EXISTS');
    }

    await txn.runAsync(
      `UPDATE categories
       SET name = ?, nameKey = ?,
           icon = ?, color = ?, updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [
        data.name,
        normalizeCategoryName(data.name),
        data.icon,
        data.color,
        now(),
        customNumericId(id),
        userId
      ]
    );

    await txn.runAsync(
      `UPDATE expenses
       SET category = ?, updatedAt = ?
       WHERE userId = ? AND categoryId = ?`,
      [data.name, now(), userId, id]
    );

    await txn.runAsync(
      `UPDATE recurringTransactions
       SET category = ?, updatedAt = ?
       WHERE userId = ? AND categoryId = ?`,
      [data.name, now(), userId, id]
    );
  });
}

export async function archiveCategory(
  id: CategoryId
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  await db.withExclusiveTransactionAsync(async txn => {
    const result = await txn.runAsync(
      `UPDATE categories
       SET isArchived = 1, updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [now(), customNumericId(id), userId]
    );

    if (result.changes !== 1) {
      throw new Error('CATEGORY_NOT_FOUND');
    }

    // Pause recurring transactions using this category.

    await txn.runAsync(
      `UPDATE recurringTransactions
       SET status = 'paused', updatedAt = ?
       WHERE userId = ?
         AND categoryId = ?
         AND status = 'active'`,
      [now(), userId, id]
    );
  });
}

export async function deleteCategory(
  id: CategoryId
): Promise<void> {
  return archiveCategory(id);
}

export async function restoreCategory(
  id: CategoryId
): Promise<void> {
  const userId = await requireUserId();

  const result = await (await dbPromise).runAsync(
    `UPDATE categories
     SET isArchived = 0, updatedAt = ?
     WHERE id = ? AND userId = ?`,
    [now(), customNumericId(id), userId]
  );

  if (result.changes !== 1) {
    throw new Error('CATEGORY_NOT_FOUND');
  }
}

export async function getCategoryTransactionCount(
  id: CategoryId
): Promise<number> {
  const userId = await requireUserId();

  const row = await (await dbPromise).getFirstAsync<{
    total: number;
  }>(
    `SELECT COUNT(*) AS total FROM expenses
     WHERE userId = ? AND categoryId = ?`,
    [userId, id]
  );

  return row?.total ?? 0;
}

// ==========================================
// TRANSACTIONS
// ==========================================

async function resolveLegacyCategoryId(
  db: Database,
  userId: number,
  type: TransactionType,
  nameOrId: string
): Promise<CategoryId> {
  const builtIn =
    getDefaultCategoryById(nameOrId) ??
    findDefaultCategoryByName(nameOrId, type);

  if (builtIn && builtIn.type === type) {
    return builtIn.id;
  }

  const custom = await readCustomCategories(db, userId);

  const match = custom.find(item =>
    item.type === type &&
    (
      item.id === nameOrId ||
      normalizeCategoryName(item.name) ===
        normalizeCategoryName(nameOrId)
    )
  );

  if (match) return match.id;

  throw new Error('CATEGORY_NOT_FOUND');
}

async function insertTransaction(
  db: Database,
  userId: number,
  input: TransactionInput,
  recurringId: number | null = null,
  occurrence: string | null = null
): Promise<WriteResult> {
  validateType(input.type);
  validateDate(input.date);

  const cents = positiveCents(input.amount);

  const category = await resolveStoredCategory(
    db,
    userId,
    input.categoryId,
    input.type
  );

  return db.runAsync(
    `INSERT INTO expenses (
       userId, type, amount, amountCents,
       categoryId, category, description, date,
       recurringId, recurringOccurrence
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      input.type,
      fromCents(cents),
      cents,
      category.id,
      category.name,
      input.description?.trim() || null,
      input.date,
      recurringId,
      occurrence
    ]
  );
}

export function addTransaction(
  input: TransactionInput
): Promise<WriteResult>;

export function addTransaction(
  type: TransactionType,
  amount: number,
  category: string,
  description: string,
  date: string
): Promise<WriteResult>;

export async function addTransaction(
  inputOrType: TransactionInput | TransactionType,
  amount?: number,
  category?: string,
  description?: string,
  date?: string
): Promise<WriteResult> {
  const userId = await requireUserId();
  const db = await dbPromise;

  let result: WriteResult = {
    lastInsertRowId: 0,
    changes: 0
  };

  await db.withExclusiveTransactionAsync(async txn => {
    const input: TransactionInput =
      typeof inputOrType === 'string'
        ? {
            type: inputOrType,
            amount: amount!,
            categoryId: await resolveLegacyCategoryId(
              txn, userId, inputOrType, category!
            ),
            description,
            date: date!
          }
        : inputOrType;

    result = await insertTransaction(
      txn, userId, input
    );
  });

  return result;
}

export function addExpense(
  amount: number,
  category: string,
  description: string,
  date: string
) {
  return addTransaction(
    'expense', amount, category, description, date
  );
}

export function addIncome(
  amount: number,
  category: string,
  description: string,
  date: string
) {
  return addTransaction(
    'income', amount, category, description, date
  );
}

export async function getTransactions():
  Promise<Transaction[]> {
  const userId = await requireUserId();

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM expenses
     WHERE userId = ?
     ORDER BY date DESC, id DESC`,
    [userId]
  );

  return rows.map(mapTransaction);
}

export async function getExpenses(): Promise<Expense[]> {
  return (await getTransactions()).filter(
    (item): item is Expense => item.type === 'expense'
  );
}

export async function getIncomes(): Promise<Income[]> {
  return (await getTransactions()).filter(
    (item): item is Income => item.type === 'income'
  );
}

export async function getTransactionById(
  id: number
): Promise<Transaction | null> {
  const userId = await requireUserId();

  const row = await (await dbPromise).getFirstAsync<Row>(
    `SELECT * FROM expenses
     WHERE id = ? AND userId = ?`,
    [id, userId]
  );

  return row ? mapTransaction(row) : null;
}

export async function getExpenseById(
  id: number
): Promise<Expense | null> {
  const transaction = await getTransactionById(id);

  return transaction?.type === 'expense'
    ? transaction as Expense
    : null;
}

export async function getIncomeById(
  id: number
): Promise<Income | null> {
  const transaction = await getTransactionById(id);

  return transaction?.type === 'income'
    ? transaction as Income
    : null;
}

async function updateStoredTransaction(
  id: number,
  inputOrType: TransactionInput | TransactionType,
  amount?: number,
  category?: string,
  description?: string,
  date?: string,
  expectedType?: TransactionType
): Promise<WriteResult> {
  const userId = await requireUserId();
  const db = await dbPromise;

  let result: WriteResult = {
    lastInsertRowId: 0,
    changes: 0
  };

  await db.withExclusiveTransactionAsync(async txn => {
    const old = await txn.getFirstAsync<Row>(
      'SELECT * FROM expenses WHERE id = ? AND userId = ?',
      [id, userId]
    );

    if (!old || (expectedType && old.type !== expectedType)) {
      throw new Error('TRANSACTION_NOT_FOUND');
    }

    const input: TransactionInput =
      typeof inputOrType === 'string'
        ? {
            type: inputOrType,
            amount: amount!,
            categoryId:
              old.type === inputOrType &&
              (old.category === category || old.categoryId === category)
                ? old.categoryId
                : await resolveLegacyCategoryId(
                    txn, userId, inputOrType, category!
                  ),
            description,
            date: date!
          }
        : inputOrType;

    validateType(input.type);
    validateDate(input.date);

    const cents = positiveCents(input.amount);

    const unchangedCategory =
      old.categoryId === input.categoryId &&
      old.type === input.type;

    const selected = unchangedCategory
      ? { id: old.categoryId, name: old.category }
      : await resolveStoredCategory(
          txn, userId, input.categoryId, input.type
        );

    result = await txn.runAsync(
      `UPDATE expenses
       SET type = ?, amount = ?, amountCents = ?,
           categoryId = ?, category = ?,
           description = ?, date = ?, updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [
        input.type,
        fromCents(cents),
        cents,
        selected.id,
        selected.name,
        input.description?.trim() || null,
        input.date,
        now(),
        id,
        userId
      ]
    );
  });

  return result;
}

export function updateTransaction(
  id: number,
  input: TransactionInput
): Promise<WriteResult>;

export function updateTransaction(
  id: number,
  type: TransactionType,
  amount: number,
  category: string,
  description: string,
  date: string
): Promise<WriteResult>;

export function updateTransaction(
  id: number,
  inputOrType: TransactionInput | TransactionType,
  amount?: number,
  category?: string,
  description?: string,
  date?: string
): Promise<WriteResult> {
  return updateStoredTransaction(
    id, inputOrType, amount, category, description, date
  );
}

export function updateExpense(
  id: number,
  amount: number,
  category: string,
  description: string,
  date: string
) {
  return updateStoredTransaction(
    id, 'expense', amount, category,
    description, date, 'expense'
  );
}

export function updateIncome(
  id: number,
  amount: number,
  category: string,
  description: string,
  date: string
) {
  return updateStoredTransaction(
    id, 'income', amount, category,
    description, date, 'income'
  );
}

async function deleteStoredTransaction(
  id: number,
  type?: TransactionType
): Promise<WriteResult> {
  const userId = await requireUserId();

  const params: SqlValue[] = [id, userId];

  if (type) params.push(type);

  return (await dbPromise).runAsync(
    `DELETE FROM expenses
     WHERE id = ? AND userId = ?
     ${type ? 'AND type = ?' : ''}`,
    params
  );
}

export function deleteTransaction(id: number) {
  return deleteStoredTransaction(id);
}

export function deleteExpense(id: number) {
  return deleteStoredTransaction(id, 'expense');
}

export function deleteIncome(id: number) {
  return deleteStoredTransaction(id, 'income');
}

// ==========================================
// TRANSACTION FILTERS
// ==========================================

export async function queryTransactions(
  filters: TransactionFilters = {}
): Promise<TransactionQueryResult> {
  const userId = await requireUserId();

  const conditions = ['userId = ?'];

  const params: SqlValue[] = [userId];

  if (filters.type && filters.type !== 'all') {
    validateType(filters.type);
    conditions.push('type = ?');
    params.push(filters.type);
  }

  if (filters.categoryId) {
    conditions.push('categoryId = ?');
    params.push(filters.categoryId);
  }

  if (filters.startDate) {
    validateDate(filters.startDate);
    conditions.push('date >= ?');
    params.push(filters.startDate);
  }

  if (filters.endDate) {
    validateDate(filters.endDate);
    conditions.push('date <= ?');
    params.push(filters.endDate);
  }

  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    throw new Error('INVALID_DATE_RANGE');
  }

  if (filters.minAmount !== undefined) {
    conditions.push('amountCents >= ?');
    params.push(toCents(filters.minAmount));
  }

  if (filters.maxAmount !== undefined) {
    conditions.push('amountCents <= ?');
    params.push(toCents(filters.maxAmount));
  }

  const sortColumns = {
    date: 'date',
    amount: 'amountCents',
    category: 'category',
    createdAt: 'createdAt'
  };

  const sortColumn =
    sortColumns[filters.sortBy ?? 'date'] ?? 'date';

  const direction =
    filters.sortDirection === 'asc' ? 'ASC' : 'DESC';

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM expenses
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${sortColumn} ${direction}, id ${direction}`,
    params
  );

  let transactions = rows.map(mapTransaction);

  const search = filters.search?.trim().toLowerCase();

  if (search) {
    transactions = transactions.filter(item =>
      [
        item.category,
        item.description ?? '',
        item.date,
        String(item.amount)
      ].some(value =>
        value.toLowerCase().includes(search)
      )
    );
  }

  const summary = summarizeTransactions(transactions);

  const totalCount = transactions.length;

  const offset = Math.max(
    0, Math.trunc(filters.offset ?? 0)
  );

  const limit = filters.limit === undefined
    ? transactions.length
    : Math.max(0, Math.trunc(filters.limit));

  return {
    transactions: transactions.slice(offset, offset + limit),
    totalCount,
    totalIncome: summary.totalIncome,
    totalExpenses: summary.totalExpenses,
    balance: summary.balance
  };
}

// ==========================================
// FINANCIAL SUMMARY
// ==========================================

export function summarizeTransactions(
  transactions: readonly Transaction[]
): FinancialSummary {
  const summary = createEmptyFinancialSummary();

  for (const item of transactions) {
    if (item.type === 'income') {
      summary.incomeCents += item.amountCents;
      summary.incomeCount++;
    } else {
      summary.expenseCents += item.amountCents;
      summary.expenseCount++;
    }
  }

  summary.balanceCents =
    summary.incomeCents - summary.expenseCents;

  summary.totalIncome = fromCents(summary.incomeCents);
  summary.totalExpenses = fromCents(summary.expenseCents);
  summary.balance = fromCents(summary.balanceCents);

  summary.transactionCount = transactions.length;

  return summary;
}

export async function getTransactionsByDateRange(
  startDate: string,
  endDate: string
): Promise<Transaction[]> {
  const result = await queryTransactions({
    startDate,
    endDate
  });

  return result.transactions;
}

export async function getFinancialSummary(
  startDate: string,
  endDate: string
): Promise<FinancialSummary> {
  return summarizeTransactions(
    await getTransactionsByDateRange(startDate, endDate)
  );
}

export async function getOverallSummary():
  Promise<FinancialSummary> {
  return summarizeTransactions(await getTransactions());
}

export async function getMonthlySummary(
  year: number,
  month: number
): Promise<FinancialSummary> {
  const range = monthRange(year, month);

  return getFinancialSummary(
    range.startDate,
    range.endDate
  );
}

export async function getYearlySummary(year: number) {
  validateMonth(year, 1);

  const transactions = await getTransactionsByDateRange(
    `${year}-01-01`,
    `${year}-12-31`
  );

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    return {
      year,
      month,
      ...summarizeTransactions(
        transactions.filter(item =>
          item.date.startsWith(prefix)
        )
      )
    };
  });

  return {
    year,
    months,
    ...summarizeTransactions(transactions)
  };
}

// ==========================================
// MONTHLY BUDGETS
// ==========================================

export async function saveBudget(
  input: BudgetInput
): Promise<void> {
  const userId = await requireUserId();

  validateMonth(input.year, input.month);

  const cents = positiveCents(input.amount);

  const warning = validateWarning(
    input.warningPercentage ?? 80
  );

  await (await dbPromise).runAsync(
    `INSERT INTO budgets (
       userId, year, month,
       amountCents, warningPercentage
     ) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(userId, year, month)
     DO UPDATE SET
       amountCents = excluded.amountCents,
       warningPercentage = excluded.warningPercentage,
       updatedAt = CURRENT_TIMESTAMP`,
    [userId, input.year, input.month, cents, warning]
  );
}

export async function getBudget(
  year: number,
  month: number
): Promise<Budget | null> {
  const userId = await requireUserId();

  validateMonth(year, month);

  const row = await (await dbPromise).getFirstAsync<Row>(
    `SELECT * FROM budgets
     WHERE userId = ? AND year = ? AND month = ?`,
    [userId, year, month]
  );

  return row ? mapAmount<Budget>(row) : null;
}

export async function getBudgets(): Promise<Budget[]> {
  const userId = await requireUserId();

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM budgets WHERE userId = ?
     ORDER BY year DESC, month DESC`,
    [userId]
  );

  return rows.map(row => mapAmount<Budget>(row));
}

export async function deleteBudget(
  id: number
): Promise<void> {
  const userId = await requireUserId();

  await (await dbPromise).runAsync(
    'DELETE FROM budgets WHERE id = ? AND userId = ?',
    [id, userId]
  );
}

// ==========================================
// CATEGORY BUDGETS
// ==========================================

export async function saveCategoryBudget(
  input: CategoryBudgetInput
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  validateMonth(input.year, input.month);

  const cents = positiveCents(input.amount);

  const warning = validateWarning(
    input.warningPercentage ?? 80
  );

  await db.withExclusiveTransactionAsync(async txn => {
    await resolveStoredCategory(
      txn, userId, input.categoryId, 'expense'
    );

    await txn.runAsync(
      `INSERT INTO categoryBudgets (
         userId, categoryId, year, month,
         amountCents, warningPercentage
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(userId, categoryId, year, month)
       DO UPDATE SET
         amountCents = excluded.amountCents,
         warningPercentage = excluded.warningPercentage,
         updatedAt = CURRENT_TIMESTAMP`,
      [
        userId,
        input.categoryId,
        input.year,
        input.month,
        cents,
        warning
      ]
    );
  });
}

export async function getCategoryBudgets(
  year?: number,
  month?: number
): Promise<CategoryBudget[]> {
  const userId = await requireUserId();

  const params: SqlValue[] = [userId];

  let condition = '';

  if (year !== undefined || month !== undefined) {
    validateMonth(year!, month!);
    condition = 'AND year = ? AND month = ?';
    params.push(year!, month!);
  }

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM categoryBudgets
     WHERE userId = ? ${condition}
     ORDER BY year DESC, month DESC`,
    params
  );

  return rows.map(row => mapAmount<CategoryBudget>(row));
}

export async function deleteCategoryBudget(
  id: number
): Promise<void> {
  const userId = await requireUserId();

  await (await dbPromise).runAsync(
    `DELETE FROM categoryBudgets
     WHERE id = ? AND userId = ?`,
    [id, userId]
  );
}

// ==========================================
// RECURRING TRANSACTIONS
// ==========================================

const frequencies = [
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly'
];

function validateRecurring(
  input: RecurringTransactionInput
): void {
  validateType(input.type);
  positiveCents(input.amount);
  validateDate(input.startDate);

  if (!frequencies.includes(input.frequency)) {
    throw new Error('INVALID_FREQUENCY');
  }

  if (input.endDate) {
    validateDate(input.endDate);

    if (input.endDate < input.startDate) {
      throw new Error('INVALID_DATE_RANGE');
    }
  }
}

function nextOccurrence(
  current: string,
  frequency: string,
  anchor: string
): string {
  const date = new Date(`${current}T00:00:00Z`);

  const originalDay = Number(anchor.slice(8, 10));

  if (
    frequency === 'daily' ||
    frequency === 'weekly' ||
    frequency === 'biweekly'
  ) {
    const days =
      frequency === 'daily' ? 1 :
      frequency === 'weekly' ? 7 : 14;

    date.setUTCDate(date.getUTCDate() + days);
  } else {
    const months =
      frequency === 'monthly' ? 1 :
      frequency === 'quarterly' ? 3 :
      frequency === 'yearly' ? 12 : 0;

    if (!months) {
      throw new Error('INVALID_FREQUENCY');
    }

    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + months);

    const lastDay = new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    date.setUTCDate(Math.min(originalDay, lastDay));
  }

  const result = date.toISOString().slice(0, 10);

  validateDate(result);

  return result;
}

export async function createRecurringTransaction(
  input: RecurringTransactionInput
): Promise<number> {
  const userId = await requireUserId();
  const db = await dbPromise;

  validateRecurring(input);

  let id = 0;

  await db.withExclusiveTransactionAsync(async txn => {
    const category = await resolveStoredCategory(
      txn, userId, input.categoryId, input.type
    );

    const result = await txn.runAsync(
      `INSERT INTO recurringTransactions (
         userId, type, amountCents,
         categoryId, category, description,
         frequency, startDate, endDate,
         nextRunDate, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        userId,
        input.type,
        positiveCents(input.amount),
        category.id,
        category.name,
        input.description?.trim() || null,
        input.frequency,
        input.startDate,
        input.endDate ?? null,
        input.startDate
      ]
    );

    id = result.lastInsertRowId;
  });

  return id;
}

export async function getRecurringTransactions():
  Promise<RecurringTransaction[]> {
  const userId = await requireUserId();

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM recurringTransactions
     WHERE userId = ?
     ORDER BY nextRunDate ASC, id DESC`,
    [userId]
  );

  return rows.map(
    row => mapAmount<RecurringTransaction>(row)
  );
}

export async function updateRecurringTransaction(
  id: number,
  input: RecurringTransactionInput
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  validateRecurring(input);

  await db.withExclusiveTransactionAsync(async txn => {
    const old = await txn.getFirstAsync<Row>(
      `SELECT * FROM recurringTransactions
       WHERE id = ? AND userId = ?`,
      [id, userId]
    );

    if (!old) {
      throw new Error('RECURRING_NOT_FOUND');
    }

    const category = await resolveStoredCategory(
      txn, userId, input.categoryId, input.type
    );

    let next = input.startDate;

    // Do not regenerate already processed dates.

    if (old.lastRunDate) {
      let iterations = 0;

      while (next <= old.lastRunDate) {
        next = nextOccurrence(
          next, input.frequency, input.startDate
        );

        if (++iterations > 100000) {
          throw new Error('RECURRING_RANGE_TOO_LARGE');
        }
      }
    }

    const completed =
      Boolean(input.endDate && next > input.endDate);

    await txn.runAsync(
      `UPDATE recurringTransactions
       SET type = ?, amountCents = ?,
           categoryId = ?, category = ?,
           description = ?, frequency = ?,
           startDate = ?, endDate = ?,
           nextRunDate = ?, status = ?, updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [
        input.type,
        positiveCents(input.amount),
        category.id,
        category.name,
        input.description?.trim() || null,
        input.frequency,
        input.startDate,
        input.endDate ?? null,
        completed ? null : next,
        completed
          ? 'completed'
          : old.status === 'paused' ? 'paused' : 'active',
        now(),
        id,
        userId
      ]
    );
  });
}

export async function setRecurringStatus(
  id: number,
  status: 'active' | 'paused'
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  if (status !== 'active' && status !== 'paused') {
    throw new Error('INVALID_STATUS');
  }

  await db.withExclusiveTransactionAsync(async txn => {
    const row = await txn.getFirstAsync<Row>(
      `SELECT * FROM recurringTransactions
       WHERE id = ? AND userId = ?`,
      [id, userId]
    );

    if (!row || row.status === 'completed') {
      throw new Error('RECURRING_NOT_AVAILABLE');
    }

    if (status === 'active') {
      await resolveStoredCategory(
        txn, userId, row.categoryId, row.type
      );
    }

    await txn.runAsync(
      `UPDATE recurringTransactions
       SET status = ?, updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [status, now(), id, userId]
    );
  });
}

export async function deleteRecurringTransaction(
  id: number
): Promise<void> {
  const userId = await requireUserId();

  // Existing generated transactions remain.

  await (await dbPromise).runAsync(
    `DELETE FROM recurringTransactions
     WHERE id = ? AND userId = ?`,
    [id, userId]
  );
}

export async function processRecurringTransactions(
  today = localDate()
): Promise<RecurringExecutionResult> {
  validateDate(today);

  const userId = await requireUserId();
  const db = await dbPromise;

  const result: RecurringExecutionResult = {
    processed: 0,
    created: 0,
    skipped: 0,
    failed: 0,
    errors: []
  };

  const rules = await db.getAllAsync<Row>(
    `SELECT id FROM recurringTransactions
     WHERE userId = ?
       AND status = 'active'
       AND nextRunDate <= ?`,
    [userId, today]
  );

  for (const rule of rules) {
    let created = 0;
    let skipped = 0;

    result.processed++;

    try {
      await db.withExclusiveTransactionAsync(async txn => {
        const row = await txn.getFirstAsync<Row>(
          `SELECT * FROM recurringTransactions
           WHERE id = ? AND userId = ?
             AND status = 'active'`,
          [rule.id, userId]
        );

        if (!row) return;

        let next: string | null = row.nextRunDate;
        let last: string | null = row.lastRunDate;

        let iterations = 0;

        while (next && next <= today) {
          if (row.endDate && next > row.endDate) {
            next = null;
            break;
          }

          // Limit work per application launch.

          if (++iterations > 1000) break;

          const occurrence = await txn.runAsync(
            `INSERT OR IGNORE INTO recurringOccurrences (
               userId, recurringId, occurrenceDate
             ) VALUES (?, ?, ?)`,
            [userId, row.id, next]
          );

          if (occurrence.changes === 1) {
            await insertTransaction(
              txn,
              userId,
              {
                type: row.type,
                amount: fromCents(row.amountCents),
                categoryId: row.categoryId,
                description: row.description ?? '',
                date: next
              },
              row.id,
              next
            );

            created++;
          } else {
            skipped++;
          }

          last = next;

          next = nextOccurrence(
            next,
            row.frequency,
            row.startDate
          );

          if (row.endDate && next > row.endDate) {
            next = null;
          }
        }

        await txn.runAsync(
          `UPDATE recurringTransactions
           SET nextRunDate = ?,
               lastRunDate = ?,
               status = ?,
               updatedAt = ?
           WHERE id = ? AND userId = ?`,
          [
            next,
            last,
            next ? 'active' : 'completed',
            now(),
            row.id,
            userId
          ]
        );
      });

      result.created += created;
      result.skipped += skipped;
    } catch (error) {
      result.failed++;

      result.errors.push(
        `Recurring ${rule.id}: ${String(error)}`
      );
    }
  }

  return result;
}

// ==========================================
// SAVINGS GOALS
// ==========================================

function validateSavingsGoal(
  input: SavingsGoalInput
): void {
  const name = input.name.trim();

  if (name.length < 2 || name.length > 80) {
    throw new Error('INVALID_GOAL_NAME');
  }

  positiveCents(input.targetAmount);

  if (input.targetDate) {
    validateDate(input.targetDate);
  }
}

export async function createSavingsGoal(
  input: SavingsGoalInput
): Promise<number> {
  const userId = await requireUserId();

  validateSavingsGoal(input);

  const result = await (await dbPromise).runAsync(
    `INSERT INTO savingsGoals (
       userId, name, description,
       targetAmountCents, icon, color,
       targetDate, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      userId,
      input.name.trim(),
      input.description?.trim() || null,
      positiveCents(input.targetAmount),
      getSafeCategoryIcon(input.icon),
      getSafeCategoryColor(input.color),
      input.targetDate ?? null
    ]
  );

  return result.lastInsertRowId;
}

export async function getSavingsGoals(
  includeArchived = false
): Promise<SavingsGoal[]> {
  const userId = await requireUserId();

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM savingsGoals
     WHERE userId = ?
     ${includeArchived ? '' : "AND status <> 'archived'"}
     ORDER BY createdAt DESC, id DESC`,
    [userId]
  );

  return rows.map(mapGoal);
}

export async function getSavingsGoalById(
  id: number
): Promise<SavingsGoal | null> {
  const userId = await requireUserId();

  const row = await (await dbPromise).getFirstAsync<Row>(
    'SELECT * FROM savingsGoals WHERE id = ? AND userId = ?',
    [id, userId]
  );

  return row ? mapGoal(row) : null;
}

async function getSavedCents(
  db: Database,
  userId: number,
  goalId: number
): Promise<number> {
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(
       CASE WHEN type = 'deposit'
       THEN amountCents ELSE -amountCents END
     ), 0) AS total
     FROM savingsContributions
     WHERE userId = ? AND goalId = ?`,
    [userId, goalId]
  );

  return row?.total ?? 0;
}

async function refreshGoalStatus(
  db: Database,
  userId: number,
  goalId: number
): Promise<void> {
  const goal = await db.getFirstAsync<Row>(
    'SELECT * FROM savingsGoals WHERE id = ? AND userId = ?',
    [goalId, userId]
  );

  if (!goal || goal.status === 'archived') return;

  const saved = await getSavedCents(db, userId, goalId);

  await db.runAsync(
    `UPDATE savingsGoals
     SET status = ?, updatedAt = ?
     WHERE id = ? AND userId = ?`,
    [
      saved >= goal.targetAmountCents
        ? 'completed'
        : 'active',
      now(),
      goalId,
      userId
    ]
  );
}

export async function updateSavingsGoal(
  id: number,
  input: SavingsGoalInput
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  validateSavingsGoal(input);

  await db.withExclusiveTransactionAsync(async txn => {
    const result = await txn.runAsync(
      `UPDATE savingsGoals
       SET name = ?, description = ?,
           targetAmountCents = ?, icon = ?,
           color = ?, targetDate = ?, updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [
        input.name.trim(),
        input.description?.trim() || null,
        positiveCents(input.targetAmount),
        getSafeCategoryIcon(input.icon),
        getSafeCategoryColor(input.color),
        input.targetDate ?? null,
        now(),
        id,
        userId
      ]
    );

    if (result.changes !== 1) {
      throw new Error('GOAL_NOT_FOUND');
    }

    await refreshGoalStatus(txn, userId, id);
  });
}

export async function archiveSavingsGoal(
  id: number
): Promise<void> {
  const userId = await requireUserId();

  await (await dbPromise).runAsync(
    `UPDATE savingsGoals
     SET status = 'archived', updatedAt = ?
     WHERE id = ? AND userId = ?`,
    [now(), id, userId]
  );
}

export async function restoreSavingsGoal(
  id: number
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  await db.withExclusiveTransactionAsync(async txn => {
    await txn.runAsync(
      `UPDATE savingsGoals
       SET status = 'active', updatedAt = ?
       WHERE id = ? AND userId = ?`,
      [now(), id, userId]
    );

    await refreshGoalStatus(txn, userId, id);
  });
}

export async function deleteSavingsGoal(
  id: number
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  await db.withExclusiveTransactionAsync(async txn => {
    await txn.runAsync(
      `DELETE FROM savingsContributions
       WHERE goalId = ? AND userId = ?`,
      [id, userId]
    );

    await txn.runAsync(
      'DELETE FROM savingsGoals WHERE id = ? AND userId = ?',
      [id, userId]
    );
  });
}

// ==========================================
// SAVINGS CONTRIBUTIONS
// ==========================================

export async function addSavingsContribution(
  input: SavingsContributionInput
): Promise<number> {
  const userId = await requireUserId();
  const db = await dbPromise;

  validateDate(input.date);

  const cents = positiveCents(input.amount);

  if (
    input.type !== 'deposit' &&
    input.type !== 'withdrawal'
  ) {
    throw new Error('INVALID_CONTRIBUTION_TYPE');
  }

  let id = 0;

  await db.withExclusiveTransactionAsync(async txn => {
    const goal = await txn.getFirstAsync<Row>(
      `SELECT * FROM savingsGoals
       WHERE id = ? AND userId = ?`,
      [input.goalId, userId]
    );

    if (!goal || goal.status === 'archived') {
      throw new Error('GOAL_NOT_AVAILABLE');
    }

    const saved = await getSavedCents(
      txn, userId, input.goalId
    );

    if (input.type === 'withdrawal' && cents > saved) {
      throw new Error('INSUFFICIENT_SAVINGS');
    }

    const result = await txn.runAsync(
      `INSERT INTO savingsContributions (
         userId, goalId, type,
         amountCents, description, date
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        input.goalId,
        input.type,
        cents,
        input.description?.trim() || null,
        input.date
      ]
    );

    id = result.lastInsertRowId;

    await refreshGoalStatus(
      txn, userId, input.goalId
    );
  });

  return id;
}

export async function getSavingsContributions(
  goalId?: number
): Promise<SavingsContribution[]> {
  const userId = await requireUserId();

  const params: SqlValue[] = [userId];

  if (goalId !== undefined) params.push(goalId);

  const rows = await (await dbPromise).getAllAsync<Row>(
    `SELECT * FROM savingsContributions
     WHERE userId = ?
     ${goalId !== undefined ? 'AND goalId = ?' : ''}
     ORDER BY date DESC, id DESC`,
    params
  );

  return rows.map(
    row => mapAmount<SavingsContribution>(row)
  );
}

export async function deleteSavingsContribution(
  id: number
): Promise<void> {
  const userId = await requireUserId();
  const db = await dbPromise;

  await db.withExclusiveTransactionAsync(async txn => {
    const row = await txn.getFirstAsync<Row>(
      `SELECT * FROM savingsContributions
       WHERE id = ? AND userId = ?`,
      [id, userId]
    );

    if (!row) {
      throw new Error('CONTRIBUTION_NOT_FOUND');
    }

    const saved = await getSavedCents(
      txn, userId, row.goalId
    );

    if (
      row.type === 'deposit' &&
      saved < row.amountCents
    ) {
      throw new Error('INSUFFICIENT_SAVINGS');
    }

    await txn.runAsync(
      `DELETE FROM savingsContributions
       WHERE id = ? AND userId = ?`,
      [id, userId]
    );

    await refreshGoalStatus(
      txn, userId, row.goalId
    );
  });
}

// ==========================================
// USER PREFERENCES
// ==========================================

async function ensurePreferences(
  db: Database,
  userId: number
): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO userPreferences (userId)
     VALUES (?)`,
    [userId]
  );
}

export async function getUserPreferences():
  Promise<UserPreferences> {
  const userId = await requireUserId();
  const db = await dbPromise;

  await ensurePreferences(db, userId);

  const row = await db.getFirstAsync<Row>(
    'SELECT * FROM userPreferences WHERE userId = ?',
    [userId]
  );

  if (!row) {
    throw new Error('PREFERENCES_NOT_FOUND');
  }

  return mapPreferences(row);
}

export async function updateUserPreferences(
  input: UserPreferencesInput
): Promise<UserPreferences> {
  const userId = await requireUserId();
  const db = await dbPromise;

  let preferences: UserPreferences | null = null;

  await db.withExclusiveTransactionAsync(async txn => {
    await ensurePreferences(txn, userId);

    const row = await txn.getFirstAsync<Row>(
      'SELECT * FROM userPreferences WHERE userId = ?',
      [userId]
    );

    if (!row) {
      throw new Error('PREFERENCES_NOT_FOUND');
    }

    const next = {
      ...mapPreferences(row),
      ...input
    };

    if (!['el', 'en'].includes(next.language)) {
      throw new Error('INVALID_LANGUAGE');
    }

    if (!['light', 'dark', 'system'].includes(next.theme)) {
      throw new Error('INVALID_THEME');
    }

    if (![
      'EUR', 'USD', 'GBP', 'CHF',
      'CAD', 'AUD', 'JPY'
    ].includes(next.currency)) {
      throw new Error('INVALID_CURRENCY');
    }

    if (![0, 1].includes(next.firstDayOfWeek)) {
      throw new Error('INVALID_FIRST_DAY');
    }

    for (const value of [
      next.budgetWarnings,
      next.showBalance,
      next.showSavings,
      next.showBudget
    ]) {
      if (typeof value !== 'boolean') {
        throw new Error('INVALID_PREFERENCE');
      }
    }

    validateWarning(next.budgetWarningPercentage);

    await txn.runAsync(
      `UPDATE userPreferences
       SET language = ?, theme = ?, currency = ?,
           budgetWarnings = ?,
           budgetWarningPercentage = ?,
           showBalance = ?, showSavings = ?,
           showBudget = ?, firstDayOfWeek = ?,
           updatedAt = ?
       WHERE userId = ?`,
      [
        next.language,
        next.theme,
        next.currency,
        Number(next.budgetWarnings),
        next.budgetWarningPercentage,
        Number(next.showBalance),
        Number(next.showSavings),
        Number(next.showBudget),
        next.firstDayOfWeek,
        now(),
        userId
      ]
    );

    const updated = await txn.getFirstAsync<Row>(
      'SELECT * FROM userPreferences WHERE userId = ?',
      [userId]
    );

    preferences = mapPreferences(updated!);
  });

  return preferences!;
}

export function resetUserPreferences():
  Promise<UserPreferences> {
  return updateUserPreferences(
    DEFAULT_USER_PREFERENCES
  );
}

// ==========================================
// BACKUP DATA
// ==========================================

export async function exportUserData():
  Promise<BackupData> {
  const userId = await requireUserId();
  const db = await dbPromise;

  let backup: BackupData | null = null;

  await db.withExclusiveTransactionAsync(async txn => {
    const user = await txn.getFirstAsync<LocalUser>(
      `SELECT id, username, createdAt
       FROM users WHERE id = ?`,
      [userId]
    );

    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    const transactions = await txn.getAllAsync<Row>(
      'SELECT * FROM expenses WHERE userId = ?',
      [userId]
    );

    const categories = await readCustomCategories(
      txn, userId, true
    );

    const budgets = await txn.getAllAsync<Row>(
      'SELECT * FROM budgets WHERE userId = ?',
      [userId]
    );

    const categoryBudgets = await txn.getAllAsync<Row>(
      'SELECT * FROM categoryBudgets WHERE userId = ?',
      [userId]
    );

    const recurring = await txn.getAllAsync<Row>(
      'SELECT * FROM recurringTransactions WHERE userId = ?',
      [userId]
    );

    const goals = await txn.getAllAsync<Row>(
      'SELECT * FROM savingsGoals WHERE userId = ?',
      [userId]
    );

    const contributions = await txn.getAllAsync<Row>(
      'SELECT * FROM savingsContributions WHERE userId = ?',
      [userId]
    );

    const preferences = await txn.getFirstAsync<Row>(
      'SELECT * FROM userPreferences WHERE userId = ?',
      [userId]
    );

    const occurrences = await txn.getAllAsync<Row>(
      `SELECT recurringId, occurrenceDate
       FROM recurringOccurrences WHERE userId = ?`,
      [userId]
    );

    backup = {
      application: 'ExpensesCalculator',
      version: 1,
      exportedAt: now(),
      username: user.username,
      data: {
        transactions: transactions.map(mapTransaction),
        categories,
        budgets: budgets.map(
          row => mapAmount<Budget>(row)
        ),
        categoryBudgets: categoryBudgets.map(
          row => mapAmount<CategoryBudget>(row)
        ),
        recurringTransactions: recurring.map(
          row => mapAmount<RecurringTransaction>(row)
        ),
        savingsGoals: goals.map(mapGoal),
        savingsContributions: contributions.map(
          row => mapAmount<SavingsContribution>(row)
        ),
        preferences: preferences
          ? mapPreferences(preferences)
          : null
      }
    };

    // Preserve occurrence history, including deleted
    // generated transactions, in exported JSON.

    Object.assign(backup.data, {
      recurringOccurrences: occurrences
    });
  });

  return backup!;
}

// ==========================================
// DELETE ALL FINANCIAL DATA
// ==========================================

async function clearFinancialData(
  db: Database,
  userId: number
): Promise<void> {
  const tables = [
    'savingsContributions',
    'savingsGoals',
    'expenses',
    'recurringOccurrences',
    'recurringTransactions',
    'categoryBudgets',
    'budgets',
    'categories',
    'userPreferences'
  ];

  for (const table of tables) {
    await db.runAsync(
      `DELETE FROM ${table} WHERE userId = ?`,
      [userId]
    );
  }
}

export async function deleteAllUserData(
  expectedUserId: number
): Promise<void> {
  const userId = await requireUserId();

  if (expectedUserId !== userId) {
    throw new Error('INVALID_SESSION');
  }

  await (await dbPromise).withExclusiveTransactionAsync(
    async txn => {
      await clearFinancialData(txn, userId);
    }
  );
}

// ==========================================
// DELETE ACCOUNT
// ==========================================

export async function deleteAccount(
  expectedUserId?: number
): Promise<void> {
  const userId = await requireUserId();

  if (
    expectedUserId !== undefined &&
    expectedUserId !== userId
  ) {
    throw new Error('INVALID_SESSION');
  }

  await (await dbPromise).withExclusiveTransactionAsync(
    async txn => {
      await clearFinancialData(txn, userId);

      await txn.runAsync(
        'DELETE FROM users WHERE id = ?',
        [userId]
      );
    }
  );
}

export async function getMonthlyBudgetOverview(
  year: number, month: number
): Promise<import('../types/finance').MonthlyBudgetOverview> {
  const [budget, categoryBudgets, categories, transactions] =
    await Promise.all([
      getBudget(year, month),
      getCategoryBudgets(year, month),
      getCategories('expense', true),
      getTransactionsByDateRange(
        `${year}-${String(month).padStart(2, '0')}-01`,
        `${year}-${String(month).padStart(2, '0')}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`
      )
    ]);

  const expenses = transactions.filter(t => t.type === 'expense');
  const totalCents = expenses.reduce((sum, t) => sum + t.amountCents, 0);

  function progress(
    item: Budget | CategoryBudget, spentCents: number
  ): import('../types/finance').BudgetProgress {
    const percentage = item.amountCents > 0
      ? spentCents / item.amountCents * 100 : 0;

    return {
      budgetId: item.id,
      limit: item.amount,
      spent: fromCents(spentCents),
      remaining: fromCents(item.amountCents - spentCents),
      percentage,
      warningPercentage: item.warningPercentage,
      exceeded: spentCents > item.amountCents,
      status: spentCents > item.amountCents ? 'exceeded'
        : spentCents === item.amountCents ? 'limit-reached'
        : percentage >= item.warningPercentage ? 'warning' : 'safe'
    };
  }

  return {
    year,
    month,
    monthlyBudget: budget ? progress(budget, totalCents) : null,
    categoryBudgets: categoryBudgets.map(item => {
      const category = categories.find(c => c.id === item.categoryId);
      const spentCents = expenses
        .filter(t => t.categoryId === item.categoryId)
        .reduce((sum, t) => sum + t.amountCents, 0);

      return {
        ...progress(item, spentCents),
        categoryId: item.categoryId,
        category: category?.name ?? item.categoryId,
        icon: category?.icon ?? 'pricetag-outline',
        color: category?.color ?? '#557CF5'
      };
    })
  };
}

export async function restoreUserData(
  backup: BackupData,
  expectedUserId: number
): Promise<import('../types/finance').RestoreResult> {
  if (
    !backup ||
    backup.application !== 'ExpensesCalculator' ||
    backup.version !== 1 ||
    !backup.data
  ) {
    throw new Error('INVALID_BACKUP');
  }

  const data = backup.data;
  const arrays = [
    data.transactions,
    data.categories,
    data.budgets,
    data.categoryBudgets,
    data.recurringTransactions,
    data.savingsGoals,
    data.savingsContributions
  ];

  if (arrays.some(items => !Array.isArray(items))) {
    throw new Error('INVALID_BACKUP');
  }

  const occurrences = (
    data as typeof data & {
      recurringOccurrences?: {
        recurringId: number;
        occurrenceDate: string;
      }[];
    }
  ).recurringOccurrences;

  if (!Array.isArray(occurrences)) {
    throw new Error('INVALID_BACKUP_OCCURRENCES');
  }

  const userId = await requireUserId();

  if (userId !== expectedUserId) {
    throw new Error('INVALID_SESSION');
  }

  const result: import('../types/finance').RestoreResult = {
    success: false,
    transactions: 0,
    categories: 0,
    budgets: 0,
    categoryBudgets: 0,
    recurringTransactions: 0,
    savingsGoals: 0,
    savingsContributions: 0,
    skipped: 0,
    warnings: []
  };

  const categoryMap = new Map<string, string>();
  const recurringMap = new Map<number, number>();
  const goalMap = new Map<number, number>();

  function validId(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error('INVALID_BACKUP_ID');
    }
  }

  function validCents(cents: number): number {
    if (!Number.isSafeInteger(cents) || cents <= 0) {
      throw new Error('INVALID_AMOUNT');
    }
    return cents;
  }

  function timestamp(value?: string): string {
    return typeof value === 'string' &&
      Number.isFinite(Date.parse(value))
      ? value
      : now();
  }

  function description(value: unknown): string | null {
    if (value == null) return null;
    if (typeof value !== 'string') {
      throw new Error('INVALID_BACKUP_DESCRIPTION');
    }
    return value.trim() || null;
  }

  function resolveCategoryId(
    id: string,
    type: TransactionType,
    allowLegacy = false
  ): string {
    if (typeof id !== 'string') {
      throw new Error('INVALID_CATEGORY_ID');
    }

    if (id.startsWith('custom:')) {
      const mapped = categoryMap.get(id);
      const original = data.categories.find(c => c.id === id);

      if (!mapped || original?.type !== type) {
        throw new Error('CATEGORY_NOT_FOUND');
      }
      return mapped;
    }

    const builtIn = getDefaultCategoryById(id);
    if (builtIn?.type === type) return id;

    if (allowLegacy && id.startsWith(`legacy:${type}:`)) {
      return id;
    }

    throw new Error('CATEGORY_NOT_FOUND');
  }

  for (const items of [
    data.transactions,
    data.budgets,
    data.categoryBudgets,
    data.recurringTransactions,
    data.savingsGoals,
    data.savingsContributions
  ]) {
    const ids = new Set<number>();

    for (const item of items) {
      validId(item.id);
      if (ids.has(item.id)) {
        throw new Error('DUPLICATE_BACKUP_ID');
      }
      ids.add(item.id);
    }
  }

  const db = await dbPromise;

  await db.withExclusiveTransactionAsync(async txn => {
    const user = await txn.getFirstAsync(
      'SELECT id FROM users WHERE id = ?',
      [userId]
    );

    if (!user) throw new Error('USER_NOT_FOUND');

    async function insert(
      table: string,
      values: Record<string, SqlValue>
    ): Promise<number> {
      const columns = Object.keys(values);
      const placeholders = columns.map(() => '?').join(', ');

      const inserted = await txn.runAsync(
        `INSERT INTO ${table} (${columns.join(', ')})
         VALUES (${placeholders})`,
        Object.values(values)
      );

      return inserted.lastInsertRowId;
    }

    await clearFinancialData(txn, userId);

    // Categories
    const restoredCategories: CustomCategory[] = [];

    for (const item of data.categories) {
      customNumericId(item.id);

      if (categoryMap.has(item.id)) {
        throw new Error('DUPLICATE_BACKUP_ID');
      }

      validateType(item.type);

      const category = validateCategoryInput({
        type: item.type,
        name: item.name,
        icon: item.icon,
        color: item.color
      });

      if (categoryNameExists(
        category.name,
        category.type,
        restoredCategories
      )) {
        throw new Error('CATEGORY_ALREADY_EXISTS');
      }

      const id = await insert('categories', {
        userId,
        type: category.type,
        name: category.name,
        nameKey: normalizeCategoryName(category.name),
        icon: category.icon,
        color: category.color,
        isArchived: item.isArchived ? 1 : 0,
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      const newId = `custom:${id}`;

      categoryMap.set(item.id, newId);

      restoredCategories.push({
        ...category,
        id: newId,
        userId,
        isDefault: false,
        isArchived: Boolean(item.isArchived),
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      result.categories++;
    }

    // Recurring transactions
    for (const item of data.recurringTransactions) {
      validateType(item.type);

      const cents = validCents(item.amountCents);
      const categoryId = resolveCategoryId(
        item.categoryId,
        item.type
      );

      validateRecurring({
        type: item.type,
        amount: fromCents(cents),
        categoryId,
        description: description(item.description) ?? '',
        frequency: item.frequency,
        startDate: item.startDate,
        endDate: item.endDate
      });

      if (!['active', 'paused', 'completed'].includes(item.status)) {
        throw new Error('INVALID_STATUS');
      }

      if (item.nextRunDate) validateDate(item.nextRunDate);
      if (item.lastRunDate) validateDate(item.lastRunDate);

      if (item.status !== 'completed' && !item.nextRunDate) {
        throw new Error('INVALID_RECURRING_DATE');
      }

      if (
        item.nextRunDate &&
        item.lastRunDate &&
        item.nextRunDate <= item.lastRunDate
      ) {
        throw new Error('INVALID_RECURRING_DATE');
      }

      const category =
        getDefaultCategoryById(categoryId) ??
        restoredCategories.find(c => c.id === categoryId);

      if (!category) throw new Error('CATEGORY_NOT_FOUND');

      const status =
        category.isArchived && item.status === 'active'
          ? 'paused'
          : item.status;

      const id = await insert('recurringTransactions', {
        userId,
        type: item.type,
        amountCents: cents,
        categoryId,
        category: category.name,
        description: description(item.description),
        frequency: item.frequency,
        startDate: item.startDate,
        endDate: item.endDate ?? null,
        nextRunDate: status === 'completed'
          ? null
          : item.nextRunDate,
        lastRunDate: item.lastRunDate ?? null,
        status,
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      recurringMap.set(item.id, id);
      result.recurringTransactions++;
    }

    // Income and expenses
    for (const item of data.transactions) {
      validateType(item.type);
      validateDate(item.date);

      const cents = validCents(item.amountCents);
      const categoryId = resolveCategoryId(
        item.categoryId,
        item.type,
        true
      );

      const recurringId = item.recurringId == null
        ? null
        : recurringMap.get(item.recurringId) ?? null;

      if (item.recurringOccurrence) {
        validateDate(item.recurringOccurrence);
      }

      if (typeof item.category !== 'string') {
        throw new Error('INVALID_CATEGORY');
      }

      await insert('expenses', {
        userId,
        type: item.type,
        amount: fromCents(cents),
        amountCents: cents,
        categoryId,
        category: item.category,
        description: description(item.description),
        date: item.date,
        recurringId,
        recurringOccurrence: recurringId !== null
          ? item.recurringOccurrence ?? null
          : null,
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      result.transactions++;
    }

    // Recurring occurrence history
    async function restoreOccurrence(
      oldId: number,
      occurrenceDate: string
    ): Promise<void> {
      validId(oldId);
      validateDate(occurrenceDate);

      const recurringId = recurringMap.get(oldId);
      if (recurringId === undefined) return;

      await txn.runAsync(
        `INSERT OR IGNORE INTO recurringOccurrences
         (userId, recurringId, occurrenceDate)
         VALUES (?, ?, ?)`,
        [userId, recurringId, occurrenceDate]
      );
    }

    for (const item of occurrences) {
      await restoreOccurrence(
        item.recurringId,
        item.occurrenceDate
      );
    }

    for (const item of data.transactions) {
      if (
        item.recurringId != null &&
        item.recurringOccurrence
      ) {
        await restoreOccurrence(
          item.recurringId,
          item.recurringOccurrence
        );
      }
    }

    // Monthly budgets
    for (const item of data.budgets) {
      validateMonth(item.year, item.month);

      await insert('budgets', {
        userId,
        year: item.year,
        month: item.month,
        amountCents: validCents(item.amountCents),
        warningPercentage: validateWarning(
          item.warningPercentage
        ),
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      result.budgets++;
    }

    // Category budgets
    for (const item of data.categoryBudgets) {
      validateMonth(item.year, item.month);

      await insert('categoryBudgets', {
        userId,
        categoryId: resolveCategoryId(
          item.categoryId,
          'expense'
        ),
        year: item.year,
        month: item.month,
        amountCents: validCents(item.amountCents),
        warningPercentage: validateWarning(
          item.warningPercentage
        ),
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      result.categoryBudgets++;
    }

    // Savings goals
    for (const item of data.savingsGoals) {
      const cents = validCents(item.targetAmountCents);

      validateSavingsGoal({
        name: item.name,
        targetAmount: fromCents(cents),
        description: description(item.description) ?? '',
        icon: item.icon,
        color: item.color,
        targetDate: item.targetDate
      });

      if (!['active', 'completed', 'archived'].includes(item.status)) {
        throw new Error('INVALID_STATUS');
      }

      const id = await insert('savingsGoals', {
        userId,
        name: item.name.trim(),
        description: description(item.description),
        targetAmountCents: cents,
        icon: getSafeCategoryIcon(item.icon),
        color: getSafeCategoryColor(item.color),
        targetDate: item.targetDate ?? null,
        status: item.status,
        createdAt: timestamp(item.createdAt),
        updatedAt: timestamp(item.updatedAt)
      });

      goalMap.set(item.id, id);
      result.savingsGoals++;
    }

    // Savings contributions
    for (const item of data.savingsContributions) {
      const goalId = goalMap.get(item.goalId);

      if (goalId === undefined) {
        throw new Error('GOAL_NOT_FOUND');
      }

      if (!['deposit', 'withdrawal'].includes(item.type)) {
        throw new Error('INVALID_CONTRIBUTION_TYPE');
      }

      validateDate(item.date);

      await insert('savingsContributions', {
        userId,
        goalId,
        type: item.type,
        amountCents: validCents(item.amountCents),
        description: description(item.description),
        date: item.date,
        createdAt: timestamp(item.createdAt)
      });

      result.savingsContributions++;
    }

    for (const goalId of goalMap.values()) {
      const saved = await getSavedCents(
        txn,
        userId,
        goalId
      );

      if (!Number.isSafeInteger(saved) || saved < 0) {
        throw new Error('INVALID_SAVINGS_BALANCE');
      }

      await refreshGoalStatus(txn, userId, goalId);
    }

    // User preferences
    const p = data.preferences ?? DEFAULT_USER_PREFERENCES;

    if (
      !['el', 'en'].includes(p.language) ||
      !['light', 'dark', 'system'].includes(p.theme) ||
      !['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY'].includes(p.currency) ||
      ![0, 1].includes(p.firstDayOfWeek)
    ) {
      throw new Error('INVALID_PREFERENCE');
    }

    for (const value of [
      p.budgetWarnings,
      p.showBalance,
      p.showSavings,
      p.showBudget
    ]) {
      if (typeof value !== 'boolean') {
        throw new Error('INVALID_PREFERENCE');
      }
    }

    await insert('userPreferences', {
      userId,
      language: p.language,
      theme: p.theme,
      currency: p.currency,
      budgetWarnings: p.budgetWarnings ? 1 : 0,
      budgetWarningPercentage: validateWarning(
        p.budgetWarningPercentage
      ),
      showBalance: p.showBalance ? 1 : 0,
      showSavings: p.showSavings ? 1 : 0,
      showBudget: p.showBudget ? 1 : 0,
      firstDayOfWeek: p.firstDayOfWeek,
      createdAt: now(),
      updatedAt: now()
    });
  });

  result.success = true;
  return result;
}