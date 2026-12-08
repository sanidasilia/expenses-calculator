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

const DB_NAME = 'ExpensesCalculator';

const DB_VERSION = 4;

const STORES = {
  users: 'users',
  expenses: 'expenses',
  categories: 'categories',
  budgets: 'budgets',
  categoryBudgets: 'categoryBudgets',
  recurring: 'recurringTransactions',
  occurrences: 'recurringOccurrences',
  goals: 'savingsGoals',
  contributions: 'savingsContributions',
  preferences: 'userPreferences'
} as const;

const FINANCIAL_STORES = [
  STORES.expenses,
  STORES.categories,
  STORES.budgets,
  STORES.categoryBudgets,
  STORES.recurring,
  STORES.occurrences,
  STORES.goals,
  STORES.contributions,
  STORES.preferences
];

type Row = Record<string, any>;

let databasePromise: Promise<IDBDatabase> | null = null;

const now = () => new Date().toISOString();

// ==========================================
// INDEXEDDB HELPERS
// ==========================================

function requestResult<T>(
  request: IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(
      request.error ?? new Error('DATABASE_REQUEST_FAILED')
    );
  });
}

function transactionDone(
  tx: IDBTransaction
): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();

    tx.onerror = () => reject(
      tx.error ?? new Error('DATABASE_TRANSACTION_FAILED')
    );

    tx.onabort = () => reject(
      tx.error ?? new Error('DATABASE_TRANSACTION_ABORTED')
    );
  });
}

async function runTransaction<T>(
  stores: string | string[],
  mode: IDBTransactionMode,
  operation: (tx: IDBTransaction) => Promise<T>
): Promise<T> {
  const db = await openDatabase();

  const tx = db.transaction(stores, mode);

  const completed = transactionDone(tx);

  try {
    const [result] = await Promise.all([
      operation(tx),
      completed
    ]);

    return result;

  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Transaction may already be closed.
    }

    await completed.catch(() => undefined);

    throw error;
  }
}

function ensureStore(
  db: IDBDatabase,
  tx: IDBTransaction,
  name: string,
  options: IDBObjectStoreParameters
): IDBObjectStore {
  return db.objectStoreNames.contains(name)
    ? tx.objectStore(name)
    : db.createObjectStore(name, options);
}

function ensureIndex(
  store: IDBObjectStore,
  name: string,
  keyPath: string | string[],
  unique = false
): void {
  if (!store.indexNames.contains(name)) {
    store.createIndex(name, keyPath, { unique });
  }
}

// ==========================================
// OPEN AND UPGRADE DATABASE
// ==========================================

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise<IDBDatabase>(
    (resolve, reject) => {

      if (typeof indexedDB === 'undefined') {
        reject(new Error('INDEXEDDB_NOT_AVAILABLE'));
        return;
      }

      const request = indexedDB.open(
        DB_NAME,
        DB_VERSION
      );

      request.onupgradeneeded = () => {
        const db = request.result;
        const tx = request.transaction!;

        // ==================================
        // USERS
        // ==================================

        const users = ensureStore(
          db,
          tx,
          STORES.users,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(
          users,
          'usernameKey',
          'usernameKey',
          true
        );

        // ==================================
        // TRANSACTIONS
        // ==================================

        const expenses = ensureStore(
          db,
          tx,
          STORES.expenses,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(expenses, 'userId', 'userId');
        ensureIndex(expenses, 'date', 'date');
        ensureIndex(expenses, 'type', 'type');

        ensureIndex(
          expenses,
          'userType',
          ['userId', 'type']
        );

        ensureIndex(
          expenses,
          'userDate',
          ['userId', 'date']
        );

        ensureIndex(
          expenses,
          'userCategory',
          ['userId', 'categoryId']
        );

        ensureIndex(
          expenses,
          'occurrence',
          ['userId', 'recurringId', 'recurringOccurrence'],
          true
        );

        // ==================================
        // CUSTOM CATEGORIES
        // ==================================

        const categories = ensureStore(
          db,
          tx,
          STORES.categories,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(categories, 'userId', 'userId');

        ensureIndex(
          categories,
          'userType',
          ['userId', 'type']
        );

        ensureIndex(
          categories,
          'uniqueName',
          ['userId', 'type', 'nameKey'],
          true
        );

        // ==================================
        // MONTHLY BUDGETS
        // ==================================

        const budgets = ensureStore(
          db,
          tx,
          STORES.budgets,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(budgets, 'userId', 'userId');

        ensureIndex(
          budgets,
          'uniqueMonth',
          ['userId', 'year', 'month'],
          true
        );

        // ==================================
        // CATEGORY BUDGETS
        // ==================================

        const categoryBudgets = ensureStore(
          db,
          tx,
          STORES.categoryBudgets,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(
          categoryBudgets,
          'userId',
          'userId'
        );

        ensureIndex(
          categoryBudgets,
          'uniqueCategoryMonth',
          ['userId', 'categoryId', 'year', 'month'],
          true
        );

        // ==================================
        // RECURRING TRANSACTIONS
        // ==================================

        const recurring = ensureStore(
          db,
          tx,
          STORES.recurring,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(recurring, 'userId', 'userId');

        // ==================================
        // RECURRING OCCURRENCES
        // ==================================

        const occurrences = ensureStore(
          db,
          tx,
          STORES.occurrences,
          {
            keyPath: [
              'userId',
              'recurringId',
              'occurrenceDate'
            ]
          }
        );

        ensureIndex(
          occurrences,
          'userId',
          'userId'
        );

        // ==================================
        // SAVINGS GOALS
        // ==================================

        const goals = ensureStore(
          db,
          tx,
          STORES.goals,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(goals, 'userId', 'userId');

        // ==================================
        // SAVINGS CONTRIBUTIONS
        // ==================================

        const contributions = ensureStore(
          db,
          tx,
          STORES.contributions,
          {
            keyPath: 'id',
            autoIncrement: true
          }
        );

        ensureIndex(
          contributions,
          'userId',
          'userId'
        );

        ensureIndex(
          contributions,
          'userGoal',
          ['userId', 'goalId']
        );

        // ==================================
        // USER PREFERENCES
        // ==================================

        ensureStore(
          db,
          tx,
          STORES.preferences,
          {
            keyPath: 'userId'
          }
        );

        // ==================================
        // MIGRATE EXISTING CATEGORIES
        // ==================================

        const categoryRowsRequest =
          categories.getAll();

        categoryRowsRequest.onsuccess = () => {
          const categoryRows =
            categoryRowsRequest.result as Row[];

          for (const row of categoryRows) {
            row.nameKey =
              normalizeCategoryName(row.name);

            row.isArchived =
              Boolean(row.isArchived);

            row.icon =
              getSafeCategoryIcon(row.icon);

            row.color =
              getSafeCategoryColor(row.color);

            categories.put(row);
          }

          // ================================
          // MIGRATE EXISTING TRANSACTIONS
          // ================================

          const cursorRequest =
            expenses.openCursor();

          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;

            if (!cursor) return;

            try {
              const row = cursor.value as Row;

              row.type =
                row.type === 'income'
                  ? 'income'
                  : 'expense';

              if (
                !Number.isSafeInteger(row.amountCents) ||
                (
                  row.amountCents === 0 &&
                  Number(row.amount) !== 0
                )
              ) {
                row.amountCents =
                  toCents(Number(row.amount));
              }

              row.amount =
                fromCents(row.amountCents);

              if (!row.categoryId) {
                const custom = categoryRows.find(
                  item =>
                    item.userId === row.userId &&
                    item.type === row.type &&
                    normalizeCategoryName(item.name) ===
                    normalizeCategoryName(row.category)
                );

                const builtIn =
                  findDefaultCategoryByName(
                    row.category,
                    row.type
                  );

                row.categoryId = custom
                  ? `custom:${custom.id}`
                  : builtIn
                    ? builtIn.id
                    : `legacy:${row.type}:${encodeURIComponent(
                        normalizeCategoryName(row.category)
                      )}`;
              }

              row.recurringId =
                row.recurringId ?? null;

              row.recurringOccurrence =
                row.recurringOccurrence ?? null;

              if (
                row.userId != null &&
                row.recurringId != null &&
                row.recurringOccurrence
              ) {
                occurrences.put({
                  userId: row.userId,
                  recurringId: row.recurringId,
                  occurrenceDate:
                    row.recurringOccurrence
                });
              }

              cursor.update(row);

              cursor.continue();

            } catch (error) {
              console.error(
                'Database migration failed:',
                error
              );

              tx.abort();
            }
          };
        };
      };

      request.onsuccess = () => {
        const db = request.result;

        db.onversionchange = () => {
          db.close();
          databasePromise = null;
        };

        resolve(db);
      };

      request.onerror = () => {
        reject(
          request.error ??
          new Error('DATABASE_OPEN_FAILED')
        );
      };

      request.onblocked = () => {
        console.warn(
          'Close other tabs to upgrade the database.'
        );
      };
    }
  ).catch(error => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

export async function initDatabase(): Promise<void> {
  await openDatabase();
}

// ==========================================
// GENERIC DATA HELPERS
// ==========================================

async function readUserRows(
  tx: IDBTransaction,
  storeName: string,
  userId: number
): Promise<Row[]> {
  return requestResult(
    tx.objectStore(storeName)
      .index('userId')
      .getAll(IDBKeyRange.only(userId))
  );
}

async function readOwnedRow(
  tx: IDBTransaction,
  storeName: string,
  id: number,
  userId: number
): Promise<Row | null> {
  const row = await requestResult(
    tx.objectStore(storeName).get(id)
  ) as Row | undefined;

  return row && row.userId === userId
    ? row
    : null;
}

async function addRow(
  tx: IDBTransaction,
  storeName: string,
  row: Row
): Promise<number> {
  const key = await requestResult(
    tx.objectStore(storeName).add(row)
  );

  return Number(key);
}

async function putRow(
  tx: IDBTransaction,
  storeName: string,
  row: Row
): Promise<void> {
  await requestResult(
    tx.objectStore(storeName).put(row)
  );
}

async function deleteOwnedRow(
  tx: IDBTransaction,
  storeName: string,
  id: number,
  userId: number
): Promise<boolean> {
  const row = await readOwnedRow(
    tx,
    storeName,
    id,
    userId
  );

  if (!row) return false;

  await requestResult(
    tx.objectStore(storeName).delete(id)
  );

  return true;
}

async function assertUserExists(
  tx: IDBTransaction,
  userId: number
): Promise<void> {
  const user = await requestResult(
    tx.objectStore(STORES.users).get(userId)
  );

  if (!user) {
    throw new Error('USER_NOT_FOUND');
  }
}

async function userTransaction<T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (
    tx: IDBTransaction,
    userId: number
  ) => Promise<T>
): Promise<T> {
  const userId = await requireUserId();

  const allStores = Array.from(
    new Set([STORES.users, ...stores])
  );

  return runTransaction(
    allStores,
    mode,
    async tx => {
      await assertUserExists(tx, userId);

      return operation(tx, userId);
    }
  );
}

// ==========================================
// VALIDATION HELPERS
// ==========================================

function validateDate(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('INVALID_DATE');
  }

  const parsed = new Date(
    `${value}T00:00:00Z`
  );

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('INVALID_DATE');
  }
}

function validateMonth(
  year: number,
  month: number
): void {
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

function positiveCents(
  amount: number
): number {
  const cents = toCents(amount);

  if (cents <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  return cents;
}

function validateType(
  type: TransactionType
): void {
  if (
    type !== 'expense' &&
    type !== 'income'
  ) {
    throw new Error(
      'INVALID_TRANSACTION_TYPE'
    );
  }
}

function validateWarning(
  value: number
): number {
  if (
    !Number.isFinite(value) ||
    value < 1 ||
    value > 100
  ) {
    throw new Error(
      'INVALID_WARNING_PERCENTAGE'
    );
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

function monthRange(
  year: number,
  month: number
) {
  validateMonth(year, month);

  const m =
    String(month).padStart(2, '0');

  const lastDay = new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

  return {
    startDate: `${year}-${m}-01`,
    endDate: `${year}-${m}-${String(lastDay).padStart(2, '0')}`
  };
}

// ==========================================
// AUTHENTICATION
// ==========================================

async function requireUserId():
  Promise<number> {
  await initDatabase();

  const userId =
    await getSessionUserId();

  if (
    !userId ||
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {
    throw new Error(
      'AUTHENTICATION_REQUIRED'
    );
  }

  return userId;
}

export async function getUserByUsername(
  username: string
): Promise<UserCredentials | null> {
  return runTransaction(
    STORES.users,
    'readonly',
    async tx => {
      const row = await requestResult(
        tx.objectStore(STORES.users)
          .index('usernameKey')
          .get(username.trim().toLowerCase())
      ) as Row | undefined;

      if (!row) return null;

      return {
        id: row.id,
        username: row.username,
        passwordHash: row.passwordHash,
        passwordSalt: row.passwordSalt,
        hashAlgorithm: row.hashAlgorithm
      };
    }
  );
}

export async function getUserById(
  id: number
): Promise<LocalUser | null> {
  return runTransaction(
    STORES.users,
    'readonly',
    async tx => {
      const row = await requestResult(
        tx.objectStore(STORES.users).get(id)
      ) as Row | undefined;

      return row
        ? {
            id: row.id,
            username: row.username,
            createdAt: row.createdAt
          }
        : null;
    }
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

  if (
    !passwordHash ||
    !passwordSalt ||
    !hashAlgorithm
  ) {
    throw new Error(
      'INVALID_PASSWORD_DATA'
    );
  }

  return runTransaction(
    STORES.users,
    'readwrite',
    async tx => {
      const existing = await requestResult(
        tx.objectStore(STORES.users)
          .index('usernameKey')
          .get(name.toLowerCase())
      );

      if (existing) {
        throw new Error(
          'USERNAME_ALREADY_EXISTS'
        );
      }

      return addRow(tx, STORES.users, {
        username: name,
        usernameKey: name.toLowerCase(),
        passwordHash,
        passwordSalt,
        hashAlgorithm,
        createdAt: now()
      });
    }
  );
}

export async function updatePassword(
  expectedUserId: number,
  currentPasswordHash: string,
  passwordHash: string,
  passwordSalt: string,
  hashAlgorithm: string
): Promise<void> {
  if (
    !currentPasswordHash ||
    !passwordHash ||
    !passwordSalt ||
    !hashAlgorithm
  ) {
    throw new Error(
      'INVALID_PASSWORD_DATA'
    );
  }

  return userTransaction(
    [],
    'readwrite',
    async (tx, userId) => {
      if (userId !== expectedUserId) {
        throw new Error('INVALID_SESSION');
      }

      const row = await requestResult(
        tx.objectStore(STORES.users)
          .get(userId)
      ) as Row;

      if (
        row.passwordHash !==
        currentPasswordHash
      ) {
        throw new Error(
          'PASSWORD_UPDATE_FAILED'
        );
      }

      await putRow(tx, STORES.users, {
        ...row,
        passwordHash,
        passwordSalt,
        hashAlgorithm
      });
    }
  );
}

// ==========================================
// DATA MAPPERS
// ==========================================

function mapTransaction(
  row: Row
): Transaction {
  return {
    ...row,
    amount: fromCents(row.amountCents),
    recurringId: row.recurringId ?? null,
    recurringOccurrence:
      row.recurringOccurrence ?? null
  } as Transaction;
}

function mapCategory(
  row: Row
): CustomCategory {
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

function mapAmount<T>(
  row: Row
): T {
  return {
    ...row,
    amount: fromCents(row.amountCents)
  } as T;
}

function mapGoal(
  row: Row
): SavingsGoal {
  return {
    ...row,
    targetAmount:
      fromCents(row.targetAmountCents)
  } as SavingsGoal;
}

function customNumericId(
  id: CategoryId
): number {
  if (!/^custom:\d+$/.test(id)) {
    throw new Error('INVALID_CATEGORY_ID');
  }

  const value = Number(id.slice(7));

  if (
    !Number.isSafeInteger(value) ||
    value <= 0
  ) {
    throw new Error('INVALID_CATEGORY_ID');
  }

  return value;
}

// ==========================================
// CUSTOM CATEGORIES
// ==========================================

async function readCustomCategories(
  tx: IDBTransaction,
  userId: number,
  includeArchived = false
): Promise<CustomCategory[]> {
  const rows = await readUserRows(
    tx,
    STORES.categories,
    userId
  );

  return rows
    .map(mapCategory)
    .filter(
      item =>
        includeArchived ||
        !item.isArchived
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name)
    );
}

export async function getCustomCategories(
  type?: TransactionType,
  includeArchived = false
): Promise<CustomCategory[]> {
  return userTransaction(
    [STORES.categories],
    'readonly',
    async (tx, userId) => {
      const categories =
        await readCustomCategories(
          tx,
          userId,
          includeArchived
        );

      return type
        ? categories.filter(
            item => item.type === type
          )
        : categories;
    }
  );
}

export async function getCategories(
  type?: TransactionType,
  includeArchived = false
): Promise<Category[]> {
  return mergeCategories(
    await getCustomCategories(
      type,
      includeArchived
    ),
    type,
    includeArchived
  );
}

async function resolveStoredCategory(
  tx: IDBTransaction,
  userId: number,
  id: CategoryId,
  type: TransactionType,
  allowArchived = false
): Promise<Category> {
  validateType(type);

  const builtIn =
    getDefaultCategoryById(id);

  if (
    builtIn &&
    builtIn.type === type
  ) {
    return builtIn;
  }

  if (!id.startsWith('custom:')) {
    throw new Error('CATEGORY_NOT_FOUND');
  }

  const row = await readOwnedRow(
    tx,
    STORES.categories,
    customNumericId(id),
    userId
  );

  if (
    !row ||
    row.type !== type ||
    (!allowArchived && row.isArchived)
  ) {
    throw new Error('CATEGORY_NOT_FOUND');
  }

  return mapCategory(row);
}

export async function getCategoryById(
  id: CategoryId
): Promise<Category | null> {
  return userTransaction(
    [STORES.categories],
    'readonly',
    async (tx, userId) => {
      const builtIn =
        getDefaultCategoryById(id);

      if (builtIn) return builtIn;

      if (!id.startsWith('custom:')) {
        return null;
      }

      const row = await readOwnedRow(
        tx,
        STORES.categories,
        customNumericId(id),
        userId
      );

      return row
        ? mapCategory(row)
        : null;
    }
  );
}

export async function createCategory(
  input: CategoryInput
): Promise<CategoryId> {
  const data =
    validateCategoryInput(input);

  return userTransaction(
    [STORES.categories],
    'readwrite',
    async (tx, userId) => {
      const categories =
        await readCustomCategories(
          tx,
          userId,
          true
        );

      if (
        categoryNameExists(
          data.name,
          data.type,
          categories
        )
      ) {
        throw new Error(
          'CATEGORY_ALREADY_EXISTS'
        );
      }

      const id = await addRow(
        tx,
        STORES.categories,
        {
          userId,
          ...data,
          nameKey:
            normalizeCategoryName(data.name),
          isArchived: false,
          createdAt: now()
        }
      );

      return `custom:${id}`;
    }
  );
}

export async function updateCategory(
  id: CategoryId,
  input: CategoryInput
): Promise<void> {
  const data =
    validateCategoryInput(input);

  return userTransaction(
    [
      STORES.categories,
      STORES.expenses,
      STORES.recurring
    ],
    'readwrite',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.categories,
        customNumericId(id),
        userId
      );

      if (!row) {
        throw new Error(
          'CATEGORY_NOT_FOUND'
        );
      }

      if (row.type !== data.type) {
        throw new Error(
          'CATEGORY_TYPE_CANNOT_CHANGE'
        );
      }

      const categories =
        await readCustomCategories(
          tx,
          userId,
          true
        );

      if (
        categoryNameExists(
          data.name,
          data.type,
          categories,
          id
        )
      ) {
        throw new Error(
          'CATEGORY_ALREADY_EXISTS'
        );
      }

      await putRow(
        tx,
        STORES.categories,
        {
          ...row,
          ...data,
          nameKey:
            normalizeCategoryName(data.name),
          updatedAt: now()
        }
      );

      for (const store of [
        STORES.expenses,
        STORES.recurring
      ]) {
        const rows = await readUserRows(
          tx,
          store,
          userId
        );

        for (const item of rows) {
          if (item.categoryId === id) {
            await putRow(tx, store, {
              ...item,
              category: data.name,
              updatedAt: now()
            });
          }
        }
      }
    }
  );
}

export async function archiveCategory(
  id: CategoryId
): Promise<void> {
  return userTransaction(
    [
      STORES.categories,
      STORES.recurring
    ],
    'readwrite',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.categories,
        customNumericId(id),
        userId
      );

      if (!row) {
        throw new Error(
          'CATEGORY_NOT_FOUND'
        );
      }

      await putRow(
        tx,
        STORES.categories,
        {
          ...row,
          isArchived: true,
          updatedAt: now()
        }
      );

      const rules = await readUserRows(
        tx,
        STORES.recurring,
        userId
      );

      for (const rule of rules) {
        if (
          rule.categoryId === id &&
          rule.status === 'active'
        ) {
          await putRow(
            tx,
            STORES.recurring,
            {
              ...rule,
              status: 'paused',
              updatedAt: now()
            }
          );
        }
      }
    }
  );
}

export function deleteCategory(
  id: CategoryId
): Promise<void> {
  return archiveCategory(id);
}

export async function restoreCategory(
  id: CategoryId
): Promise<void> {
  return userTransaction(
    [STORES.categories],
    'readwrite',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.categories,
        customNumericId(id),
        userId
      );

      if (!row) {
        throw new Error(
          'CATEGORY_NOT_FOUND'
        );
      }

      await putRow(
        tx,
        STORES.categories,
        {
          ...row,
          isArchived: false,
          updatedAt: now()
        }
      );
    }
  );
}

export async function getCategoryTransactionCount(
  id: CategoryId
): Promise<number> {
  return userTransaction(
    [STORES.expenses],
    'readonly',
    async (tx, userId) => {
      return requestResult(
        tx.objectStore(STORES.expenses)
          .index('userCategory')
          .count([userId, id])
      );
    }
  );
}

// ==========================================
// TRANSACTIONS
// ==========================================

async function resolveLegacyCategoryId(
  tx: IDBTransaction,
  userId: number,
  type: TransactionType,
  nameOrId: string
): Promise<CategoryId> {
  const builtIn =
    getDefaultCategoryById(nameOrId) ??
    findDefaultCategoryByName(
      nameOrId,
      type
    );

  if (
    builtIn &&
    builtIn.type === type
  ) {
    return builtIn.id;
  }

  const categories =
    await readCustomCategories(
      tx,
      userId
    );

  const match = categories.find(
    item =>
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
  tx: IDBTransaction,
  userId: number,
  input: TransactionInput,
  recurringId: number | null = null,
  occurrence: string | null = null
): Promise<WriteResult> {
  validateType(input.type);
  validateDate(input.date);

  const cents =
    positiveCents(input.amount);

  const category =
    await resolveStoredCategory(
      tx,
      userId,
      input.categoryId,
      input.type
    );

  const id = await addRow(
    tx,
    STORES.expenses,
    {
      userId,
      type: input.type,
      amount: fromCents(cents),
      amountCents: cents,
      categoryId: category.id,
      category: category.name,
      description:
        input.description?.trim() || null,
      date: input.date,
      recurringId,
      recurringOccurrence: occurrence,
      createdAt: now()
    }
  );

  return {
    lastInsertRowId: id,
    changes: 1
  };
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
  inputOrType:
    TransactionInput | TransactionType,
  amount?: number,
  category?: string,
  description?: string,
  date?: string
): Promise<WriteResult> {
  return userTransaction(
    [
      STORES.expenses,
      STORES.categories
    ],
    'readwrite',
    async (tx, userId) => {
      const input: TransactionInput =
        typeof inputOrType === 'string'
          ? {
              type: inputOrType,
              amount: amount!,
              categoryId:
                await resolveLegacyCategoryId(
                  tx,
                  userId,
                  inputOrType,
                  category!
                ),
              description,
              date: date!
            }
          : inputOrType;

      return insertTransaction(
        tx,
        userId,
        input
      );
    }
  );
}

export function addExpense(
  amount: number,
  category: string,
  description: string,
  date: string
) {
  return addTransaction(
    'expense',
    amount,
    category,
    description,
    date
  );
}

export function addIncome(
  amount: number,
  category: string,
  description: string,
  date: string
) {
  return addTransaction(
    'income',
    amount,
    category,
    description,
    date
  );
}

export async function getTransactions():
  Promise<Transaction[]> {
  return userTransaction(
    [STORES.expenses],
    'readonly',
    async (tx, userId) => {
      const rows = await readUserRows(
        tx,
        STORES.expenses,
        userId
      );

      return rows
        .map(mapTransaction)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            b.id - a.id
        );
    }
  );
}

export async function getExpenses():
  Promise<Expense[]> {
  return (await getTransactions()).filter(
    (item): item is Expense =>
      item.type === 'expense'
  );
}

export async function getIncomes():
  Promise<Income[]> {
  return (await getTransactions()).filter(
    (item): item is Income =>
      item.type === 'income'
  );
}

export async function getTransactionById(
  id: number
): Promise<Transaction | null> {
  return userTransaction(
    [STORES.expenses],
    'readonly',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.expenses,
        id,
        userId
      );

      return row
        ? mapTransaction(row)
        : null;
    }
  );
}

export async function getExpenseById(
  id: number
): Promise<Expense | null> {
  const item =
    await getTransactionById(id);

  return item?.type === 'expense'
    ? item as Expense
    : null;
}

export async function getIncomeById(
  id: number
): Promise<Income | null> {
  const item =
    await getTransactionById(id);

  return item?.type === 'income'
    ? item as Income
    : null;
}

// ==========================================
// UPDATE TRANSACTIONS
// ==========================================

async function updateStoredTransaction(
  id: number,
  inputOrType:
    TransactionInput | TransactionType,
  amount?: number,
  category?: string,
  description?: string,
  date?: string,
  expectedType?: TransactionType
): Promise<WriteResult> {
  return userTransaction(
    [
      STORES.expenses,
      STORES.categories
    ],
    'readwrite',
    async (tx, userId) => {
      const old = await readOwnedRow(
        tx,
        STORES.expenses,
        id,
        userId
      );

      if (
        !old ||
        (
          expectedType &&
          old.type !== expectedType
        )
      ) {
        throw new Error(
          'TRANSACTION_NOT_FOUND'
        );
      }

      const input: TransactionInput =
        typeof inputOrType === 'string'
          ? {
              type: inputOrType,
              amount: amount!,
              categoryId:
                old.type === inputOrType &&
                (
                  old.category === category ||
                  old.categoryId === category
                )
                  ? old.categoryId
                  : await resolveLegacyCategoryId(
                      tx,
                      userId,
                      inputOrType,
                      category!
                    ),
              description,
              date: date!
            }
          : inputOrType;

      validateType(input.type);
      validateDate(input.date);

      const cents =
        positiveCents(input.amount);

      const unchanged =
        old.categoryId === input.categoryId &&
        old.type === input.type;

      const selected = unchanged
        ? {
            id: old.categoryId,
            name: old.category
          }
        : await resolveStoredCategory(
            tx,
            userId,
            input.categoryId,
            input.type
          );

      await putRow(
        tx,
        STORES.expenses,
        {
          ...old,
          type: input.type,
          amount: fromCents(cents),
          amountCents: cents,
          categoryId: selected.id,
          category: selected.name,
          description:
            input.description?.trim() || null,
          date: input.date,
          updatedAt: now()
        }
      );

      return {
        lastInsertRowId: 0,
        changes: 1
      };
    }
  );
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
  inputOrType:
    TransactionInput | TransactionType,
  amount?: number,
  category?: string,
  description?: string,
  date?: string
): Promise<WriteResult> {
  return updateStoredTransaction(
    id,
    inputOrType,
    amount,
    category,
    description,
    date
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
    id,
    'expense',
    amount,
    category,
    description,
    date,
    'expense'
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
    id,
    'income',
    amount,
    category,
    description,
    date,
    'income'
  );
}

// ==========================================
// DELETE TRANSACTIONS
// ==========================================

async function deleteStoredTransaction(
  id: number,
  type?: TransactionType
): Promise<WriteResult> {
  return userTransaction(
    [STORES.expenses],
    'readwrite',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.expenses,
        id,
        userId
      );

      if (
        !row ||
        (type && row.type !== type)
      ) {
        return {
          lastInsertRowId: 0,
          changes: 0
        };
      }

      await requestResult(
        tx.objectStore(STORES.expenses)
          .delete(id)
      );

      return {
        lastInsertRowId: 0,
        changes: 1
      };
    }
  );
}

export function deleteTransaction(
  id: number
) {
  return deleteStoredTransaction(id);
}

export function deleteExpense(
  id: number
) {
  return deleteStoredTransaction(
    id,
    'expense'
  );
}

export function deleteIncome(
  id: number
) {
  return deleteStoredTransaction(
    id,
    'income'
  );
}

// ==========================================
// FINANCIAL SUMMARY
// ==========================================

export function summarizeTransactions(
  transactions: readonly Transaction[]
): FinancialSummary {
  const summary =
    createEmptyFinancialSummary();

  for (const item of transactions) {
    if (item.type === 'income') {
      summary.incomeCents +=
        item.amountCents;

      summary.incomeCount++;

    } else {
      summary.expenseCents +=
        item.amountCents;

      summary.expenseCount++;
    }
  }

  summary.balanceCents =
    summary.incomeCents -
    summary.expenseCents;

  summary.totalIncome =
    fromCents(summary.incomeCents);

  summary.totalExpenses =
    fromCents(summary.expenseCents);

  summary.balance =
    fromCents(summary.balanceCents);

  summary.transactionCount =
    transactions.length;

  return summary;
}

// ==========================================
// FILTERS AND SORTING
// ==========================================

export async function queryTransactions(
  filters: TransactionFilters = {}
): Promise<TransactionQueryResult> {
  let transactions =
    await getTransactions();

  if (
    filters.type &&
    filters.type !== 'all'
  ) {
    validateType(filters.type);

    transactions = transactions.filter(
      item => item.type === filters.type
    );
  }

  if (filters.categoryId) {
    transactions = transactions.filter(
      item =>
        item.categoryId ===
        filters.categoryId
    );
  }

  if (filters.startDate) {
    validateDate(filters.startDate);

    transactions = transactions.filter(
      item => item.date >= filters.startDate!
    );
  }

  if (filters.endDate) {
    validateDate(filters.endDate);

    transactions = transactions.filter(
      item => item.date <= filters.endDate!
    );
  }

  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    throw new Error('INVALID_DATE_RANGE');
  }

  if (filters.minAmount !== undefined) {
    const min =
      toCents(filters.minAmount);

    transactions = transactions.filter(
      item => item.amountCents >= min
    );
  }

  if (filters.maxAmount !== undefined) {
    const max =
      toCents(filters.maxAmount);

    transactions = transactions.filter(
      item => item.amountCents <= max
    );
  }

  const search =
    filters.search?.trim().toLowerCase();

  if (search) {
    transactions = transactions.filter(
      item => [
        item.category,
        item.description ?? '',
        item.date,
        String(item.amount)
      ].some(
        value =>
          value.toLowerCase().includes(search)
      )
    );
  }

  const direction =
    filters.sortDirection === 'asc'
      ? 1
      : -1;

  transactions.sort((a, b) => {
    let result = 0;

    switch (filters.sortBy) {
      case 'amount':
        result =
          a.amountCents - b.amountCents;
        break;

      case 'category':
        result =
          a.category < b.category
            ? -1
            : a.category > b.category
              ? 1
              : 0;
        break;

      case 'createdAt':
        result =
          a.createdAt.localeCompare(
            b.createdAt
          );
        break;

      default:
        result =
          a.date.localeCompare(b.date);
    }

    return (
      result || a.id - b.id
    ) * direction;
  });

  const summary =
    summarizeTransactions(transactions);

  const totalCount =
    transactions.length;

  const offset = Math.max(
    0,
    Math.trunc(filters.offset ?? 0)
  );

  const limit =
    filters.limit === undefined
      ? totalCount
      : Math.max(
          0,
          Math.trunc(filters.limit)
        );

  return {
    transactions:
      transactions.slice(
        offset,
        offset + limit
      ),
    totalCount,
    totalIncome: summary.totalIncome,
    totalExpenses: summary.totalExpenses,
    balance: summary.balance
  };
}

export async function getTransactionsByDateRange(
  startDate: string,
  endDate: string
): Promise<Transaction[]> {
  validateDate(startDate);
  validateDate(endDate);

  if (startDate > endDate) {
    throw new Error('INVALID_DATE_RANGE');
  }

  return userTransaction(
    [STORES.expenses],
    'readonly',
    async (tx, userId) => {
      const rows = await requestResult(
        tx.objectStore(STORES.expenses)
          .index('userDate')
          .getAll(
            IDBKeyRange.bound(
              [userId, startDate],
              [userId, endDate]
            )
          )
      ) as Row[];

      return rows
        .map(mapTransaction)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            b.id - a.id
        );
    }
  );
}

export async function getFinancialSummary(
  startDate: string,
  endDate: string
): Promise<FinancialSummary> {
  return summarizeTransactions(
    await getTransactionsByDateRange(
      startDate,
      endDate
    )
  );
}

export async function getOverallSummary():
  Promise<FinancialSummary> {
  return summarizeTransactions(
    await getTransactions()
  );
}

export async function getMonthlySummary(
  year: number,
  month: number
): Promise<FinancialSummary> {
  const range =
    monthRange(year, month);

  return getFinancialSummary(
    range.startDate,
    range.endDate
  );
}

export async function getYearlySummary(
  year: number
) {
  validateMonth(year, 1);

  const transactions =
    await getTransactionsByDateRange(
      `${year}-01-01`,
      `${year}-12-31`
    );

  const months = Array.from(
    { length: 12 },
    (_, index) => {
      const month = index + 1;

      const prefix =
        `${year}-${String(month).padStart(2, '0')}`;

      return {
        year,
        month,
        ...summarizeTransactions(
          transactions.filter(
            item =>
              item.date.startsWith(prefix)
          )
        )
      };
    }
  );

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
  validateMonth(
    input.year,
    input.month
  );

  const cents =
    positiveCents(input.amount);

  const warning =
    validateWarning(
      input.warningPercentage ?? 80
    );

  return userTransaction(
    [STORES.budgets],
    'readwrite',
    async (tx, userId) => {
      const old = await requestResult(
        tx.objectStore(STORES.budgets)
          .index('uniqueMonth')
          .get([
            userId,
            input.year,
            input.month
          ])
      ) as Row | undefined;

      const row = {
        userId,
        year: input.year,
        month: input.month,
        amountCents: cents,
        warningPercentage: warning
      };

      if (old) {
        await putRow(
          tx,
          STORES.budgets,
          {
            ...old,
            ...row,
            updatedAt: now()
          }
        );
      } else {
        await addRow(
          tx,
          STORES.budgets,
          {
            ...row,
            createdAt: now()
          }
        );
      }
    }
  );
}

export async function getBudget(
  year: number,
  month: number
): Promise<Budget | null> {
  validateMonth(year, month);

  return userTransaction(
    [STORES.budgets],
    'readonly',
    async (tx, userId) => {
      const row = await requestResult(
        tx.objectStore(STORES.budgets)
          .index('uniqueMonth')
          .get([userId, year, month])
      ) as Row | undefined;

      return row
        ? mapAmount<Budget>(row)
        : null;
    }
  );
}

export async function getBudgets():
  Promise<Budget[]> {
  return userTransaction(
    [STORES.budgets],
    'readonly',
    async (tx, userId) => {
      const rows = await readUserRows(
        tx,
        STORES.budgets,
        userId
      );

      return rows
        .map(row => mapAmount<Budget>(row))
        .sort(
          (a, b) =>
            b.year - a.year ||
            b.month - a.month
        );
    }
  );
}

export async function deleteBudget(
  id: number
): Promise<void> {
  return userTransaction(
    [STORES.budgets],
    'readwrite',
    async (tx, userId) => {
      await deleteOwnedRow(
        tx,
        STORES.budgets,
        id,
        userId
      );
    }
  );
}

// ==========================================
// CATEGORY BUDGETS
// ==========================================

export async function saveCategoryBudget(
  input: CategoryBudgetInput
): Promise<void> {
  validateMonth(
    input.year,
    input.month
  );

  const cents =
    positiveCents(input.amount);

  const warning =
    validateWarning(
      input.warningPercentage ?? 80
    );

  return userTransaction(
    [
      STORES.categoryBudgets,
      STORES.categories
    ],
    'readwrite',
    async (tx, userId) => {
      await resolveStoredCategory(
        tx,
        userId,
        input.categoryId,
        'expense'
      );

      const old = await requestResult(
        tx.objectStore(STORES.categoryBudgets)
          .index('uniqueCategoryMonth')
          .get([
            userId,
            input.categoryId,
            input.year,
            input.month
          ])
      ) as Row | undefined;

      const row = {
        userId,
        categoryId: input.categoryId,
        year: input.year,
        month: input.month,
        amountCents: cents,
        warningPercentage: warning
      };

      if (old) {
        await putRow(
          tx,
          STORES.categoryBudgets,
          {
            ...old,
            ...row,
            updatedAt: now()
          }
        );
      } else {
        await addRow(
          tx,
          STORES.categoryBudgets,
          {
            ...row,
            createdAt: now()
          }
        );
      }
    }
  );
}

export async function getCategoryBudgets(
  year?: number,
  month?: number
): Promise<CategoryBudget[]> {
  if (
    year !== undefined ||
    month !== undefined
  ) {
    validateMonth(year!, month!);
  }

  return userTransaction(
    [STORES.categoryBudgets],
    'readonly',
    async (tx, userId) => {
      let rows = await readUserRows(
        tx,
        STORES.categoryBudgets,
        userId
      );

      if (
        year !== undefined &&
        month !== undefined
      ) {
        rows = rows.filter(
          item =>
            item.year === year &&
            item.month === month
        );
      }

      return rows
        .map(
          row =>
            mapAmount<CategoryBudget>(row)
        )
        .sort(
          (a, b) =>
            b.year - a.year ||
            b.month - a.month
        );
    }
  );
}

export async function deleteCategoryBudget(
  id: number
): Promise<void> {
  return userTransaction(
    [STORES.categoryBudgets],
    'readwrite',
    async (tx, userId) => {
      await deleteOwnedRow(
        tx,
        STORES.categoryBudgets,
        id,
        userId
      );
    }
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
  const date = new Date(
    `${current}T00:00:00Z`
  );

  const originalDay =
    Number(anchor.slice(8, 10));

  if (
    frequency === 'daily' ||
    frequency === 'weekly' ||
    frequency === 'biweekly'
  ) {
    const days =
      frequency === 'daily'
        ? 1
        : frequency === 'weekly'
          ? 7
          : 14;

    date.setUTCDate(
      date.getUTCDate() + days
    );

  } else {
    const months =
      frequency === 'monthly'
        ? 1
        : frequency === 'quarterly'
          ? 3
          : frequency === 'yearly'
            ? 12
            : 0;

    if (!months) {
      throw new Error('INVALID_FREQUENCY');
    }

    date.setUTCDate(1);

    date.setUTCMonth(
      date.getUTCMonth() + months
    );

    const lastDay = new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    date.setUTCDate(
      Math.min(originalDay, lastDay)
    );
  }

  const result =
    date.toISOString().slice(0, 10);

  validateDate(result);

  return result;
}

export async function createRecurringTransaction(
  input: RecurringTransactionInput
): Promise<number> {
  validateRecurring(input);

  return userTransaction(
    [
      STORES.recurring,
      STORES.categories
    ],
    'readwrite',
    async (tx, userId) => {
      const category =
        await resolveStoredCategory(
          tx,
          userId,
          input.categoryId,
          input.type
        );

      return addRow(
        tx,
        STORES.recurring,
        {
          userId,
          type: input.type,
          amountCents:
            positiveCents(input.amount),
          categoryId: category.id,
          category: category.name,
          description:
            input.description?.trim() || null,
          frequency: input.frequency,
          startDate: input.startDate,
          endDate: input.endDate ?? null,
          nextRunDate: input.startDate,
          lastRunDate: null,
          status: 'active',
          createdAt: now()
        }
      );
    }
  );
}

export async function getRecurringTransactions():
  Promise<RecurringTransaction[]> {
  return userTransaction(
    [STORES.recurring],
    'readonly',
    async (tx, userId) => {
      const rows = await readUserRows(
        tx,
        STORES.recurring,
        userId
      );

      return rows
        .map(
          row =>
            mapAmount<RecurringTransaction>(row)
        )
        .sort(
          (a, b) =>
            (a.nextRunDate ?? '')
              .localeCompare(
                b.nextRunDate ?? ''
              ) ||
            b.id - a.id
        );
    }
  );
}

export async function updateRecurringTransaction(
  id: number,
  input: RecurringTransactionInput
): Promise<void> {
  validateRecurring(input);

  return userTransaction(
    [
      STORES.recurring,
      STORES.categories
    ],
    'readwrite',
    async (tx, userId) => {
      const old = await readOwnedRow(
        tx,
        STORES.recurring,
        id,
        userId
      );

      if (!old) {
        throw new Error(
          'RECURRING_NOT_FOUND'
        );
      }

      const category =
        await resolveStoredCategory(
          tx,
          userId,
          input.categoryId,
          input.type
        );

      let next = input.startDate;

      if (old.lastRunDate) {
        let iterations = 0;

        while (next <= old.lastRunDate) {
          next = nextOccurrence(
            next,
            input.frequency,
            input.startDate
          );

          if (++iterations > 100000) {
            throw new Error(
              'RECURRING_RANGE_TOO_LARGE'
            );
          }
        }
      }

      const completed =
        Boolean(
          input.endDate &&
          next > input.endDate
        );

      await putRow(
        tx,
        STORES.recurring,
        {
          ...old,
          type: input.type,
          amountCents:
            positiveCents(input.amount),
          categoryId: category.id,
          category: category.name,
          description:
            input.description?.trim() || null,
          frequency: input.frequency,
          startDate: input.startDate,
          endDate: input.endDate ?? null,
          nextRunDate:
            completed ? null : next,
          status:
            completed
              ? 'completed'
              : old.status === 'paused'
                ? 'paused'
                : 'active',
          updatedAt: now()
        }
      );
    }
  );
}

export async function setRecurringStatus(
  id: number,
  status: 'active' | 'paused'
): Promise<void> {
  if (
    status !== 'active' &&
    status !== 'paused'
  ) {
    throw new Error('INVALID_STATUS');
  }

  return userTransaction(
    [
      STORES.recurring,
      STORES.categories
    ],
    'readwrite',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.recurring,
        id,
        userId
      );

      if (
        !row ||
        row.status === 'completed'
      ) {
        throw new Error(
          'RECURRING_NOT_AVAILABLE'
        );
      }

      if (status === 'active') {
        await resolveStoredCategory(
          tx,
          userId,
          row.categoryId,
          row.type
        );
      }

      await putRow(
        tx,
        STORES.recurring,
        {
          ...row,
          status,
          updatedAt: now()
        }
      );
    }
  );
}

export async function deleteRecurringTransaction(
  id: number
): Promise<void> {
  return userTransaction(
    [STORES.recurring],
    'readwrite',
    async (tx, userId) => {
      await deleteOwnedRow(
        tx,
        STORES.recurring,
        id,
        userId
      );
    }
  );
}

// ==========================================
// PROCESS RECURRING TRANSACTIONS
// ==========================================

export async function processRecurringTransactions(
  today = localDate()
): Promise<RecurringExecutionResult> {
  validateDate(today);

  const userId =
    await requireUserId();

  const result: RecurringExecutionResult = {
    processed: 0,
    created: 0,
    skipped: 0,
    failed: 0,
    errors: []
  };

  const rules = await runTransaction(
    [STORES.users, STORES.recurring],
    'readonly',
    async tx => {
      await assertUserExists(tx, userId);

      return readUserRows(
        tx,
        STORES.recurring,
        userId
      );
    }
  );

  for (const rule of rules) {
    if (
      rule.status !== 'active' ||
      !rule.nextRunDate ||
      rule.nextRunDate > today
    ) {
      continue;
    }

    result.processed++;

    try {
      const counts = await runTransaction(
        [
          STORES.users,
          STORES.recurring,
          STORES.expenses,
          STORES.categories,
          STORES.occurrences
        ],
        'readwrite',
        async tx => {
          await assertUserExists(
            tx,
            userId
          );

          const row = await readOwnedRow(
            tx,
            STORES.recurring,
            rule.id,
            userId
          );

          let created = 0;
          let skipped = 0;

          if (
            !row ||
            row.status !== 'active'
          ) {
            return { created, skipped };
          }

          let next: string | null =
            row.nextRunDate;

          let last: string | null =
            row.lastRunDate;

          let iterations = 0;

          while (
            next &&
            next <= today
          ) {
            if (
              row.endDate &&
              next > row.endDate
            ) {
              next = null;
              break;
            }

            if (++iterations > 1000) {
              break;
            }

            const occurrenceKey = [
              userId,
              row.id,
              next
            ];

            const existing =
              await requestResult(
                tx.objectStore(STORES.occurrences)
                  .get(occurrenceKey)
              );

            if (!existing) {
              await insertTransaction(
                tx,
                userId,
                {
                  type: row.type,
                  amount:
                    fromCents(row.amountCents),
                  categoryId: row.categoryId,
                  description:
                    row.description ?? '',
                  date: next
                },
                row.id,
                next
              );

              await requestResult(
                tx.objectStore(STORES.occurrences)
                  .add({
                    userId,
                    recurringId: row.id,
                    occurrenceDate: next
                  })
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

            if (
              row.endDate &&
              next > row.endDate
            ) {
              next = null;
            }
          }

          await putRow(
            tx,
            STORES.recurring,
            {
              ...row,
              nextRunDate: next,
              lastRunDate: last,
              status:
                next
                  ? 'active'
                  : 'completed',
              updatedAt: now()
            }
          );

          return { created, skipped };
        }
      );

      result.created += counts.created;
      result.skipped += counts.skipped;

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

  if (
    name.length < 2 ||
    name.length > 80
  ) {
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
  validateSavingsGoal(input);

  return userTransaction(
    [STORES.goals],
    'readwrite',
    async (tx, userId) => {
      return addRow(
        tx,
        STORES.goals,
        {
          userId,
          name: input.name.trim(),
          description:
            input.description?.trim() || null,
          targetAmountCents:
            positiveCents(input.targetAmount),
          icon:
            getSafeCategoryIcon(input.icon),
          color:
            getSafeCategoryColor(input.color),
          targetDate:
            input.targetDate ?? null,
          status: 'active',
          createdAt: now()
        }
      );
    }
  );
}

export async function getSavingsGoals(
  includeArchived = false
): Promise<SavingsGoal[]> {
  return userTransaction(
    [STORES.goals],
    'readonly',
    async (tx, userId) => {
      const rows = await readUserRows(
        tx,
        STORES.goals,
        userId
      );

      return rows
        .map(mapGoal)
        .filter(
          item =>
            includeArchived ||
            item.status !== 'archived'
        )
        .sort(
          (a, b) =>
            b.createdAt.localeCompare(
              a.createdAt
            ) ||
            b.id - a.id
        );
    }
  );
}

export async function getSavingsGoalById(
  id: number
): Promise<SavingsGoal | null> {
  return userTransaction(
    [STORES.goals],
    'readonly',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.goals,
        id,
        userId
      );

      return row
        ? mapGoal(row)
        : null;
    }
  );
}

async function getSavedCents(
  tx: IDBTransaction,
  userId: number,
  goalId: number
): Promise<number> {
  const rows = await requestResult(
    tx.objectStore(STORES.contributions)
      .index('userGoal')
      .getAll([userId, goalId])
  ) as Row[];

  return rows.reduce(
    (total, row) =>
      total +
      (
        row.type === 'deposit'
          ? row.amountCents
          : -row.amountCents
      ),
    0
  );
}

async function refreshGoalStatus(
  tx: IDBTransaction,
  userId: number,
  goalId: number
): Promise<void> {
  const goal = await readOwnedRow(
    tx,
    STORES.goals,
    goalId,
    userId
  );

  if (
    !goal ||
    goal.status === 'archived'
  ) {
    return;
  }

  const saved = await getSavedCents(
    tx,
    userId,
    goalId
  );

  await putRow(
    tx,
    STORES.goals,
    {
      ...goal,
      status:
        saved >= goal.targetAmountCents
          ? 'completed'
          : 'active',
      updatedAt: now()
    }
  );
}

export async function updateSavingsGoal(
  id: number,
  input: SavingsGoalInput
): Promise<void> {
  validateSavingsGoal(input);

  return userTransaction(
    [
      STORES.goals,
      STORES.contributions
    ],
    'readwrite',
    async (tx, userId) => {
      const goal = await readOwnedRow(
        tx,
        STORES.goals,
        id,
        userId
      );

      if (!goal) {
        throw new Error('GOAL_NOT_FOUND');
      }

      await putRow(
        tx,
        STORES.goals,
        {
          ...goal,
          name: input.name.trim(),
          description:
            input.description?.trim() || null,
          targetAmountCents:
            positiveCents(input.targetAmount),
          icon:
            getSafeCategoryIcon(input.icon),
          color:
            getSafeCategoryColor(input.color),
          targetDate:
            input.targetDate ?? null,
          updatedAt: now()
        }
      );

      await refreshGoalStatus(
        tx,
        userId,
        id
      );
    }
  );
}

export async function archiveSavingsGoal(
  id: number
): Promise<void> {
  return userTransaction(
    [STORES.goals],
    'readwrite',
    async (tx, userId) => {
      const goal = await readOwnedRow(
        tx,
        STORES.goals,
        id,
        userId
      );

      if (!goal) return;

      await putRow(
        tx,
        STORES.goals,
        {
          ...goal,
          status: 'archived',
          updatedAt: now()
        }
      );
    }
  );
}

export async function restoreSavingsGoal(
  id: number
): Promise<void> {
  return userTransaction(
    [
      STORES.goals,
      STORES.contributions
    ],
    'readwrite',
    async (tx, userId) => {
      const goal = await readOwnedRow(
        tx,
        STORES.goals,
        id,
        userId
      );

      if (!goal) return;

      await putRow(
        tx,
        STORES.goals,
        {
          ...goal,
          status: 'active',
          updatedAt: now()
        }
      );

      await refreshGoalStatus(
        tx,
        userId,
        id
      );
    }
  );
}

export async function deleteSavingsGoal(
  id: number
): Promise<void> {
  return userTransaction(
    [
      STORES.goals,
      STORES.contributions
    ],
    'readwrite',
    async (tx, userId) => {
      const keys = await requestResult(
        tx.objectStore(STORES.contributions)
          .index('userGoal')
          .getAllKeys([userId, id])
      );

      for (const key of keys) {
        await requestResult(
          tx.objectStore(STORES.contributions)
            .delete(key)
        );
      }

      await deleteOwnedRow(
        tx,
        STORES.goals,
        id,
        userId
      );
    }
  );
}

// ==========================================
// SAVINGS CONTRIBUTIONS
// ==========================================

export async function addSavingsContribution(
  input: SavingsContributionInput
): Promise<number> {
  validateDate(input.date);

  const cents =
    positiveCents(input.amount);

  if (
    input.type !== 'deposit' &&
    input.type !== 'withdrawal'
  ) {
    throw new Error(
      'INVALID_CONTRIBUTION_TYPE'
    );
  }

  return userTransaction(
    [
      STORES.goals,
      STORES.contributions
    ],
    'readwrite',
    async (tx, userId) => {
      const goal = await readOwnedRow(
        tx,
        STORES.goals,
        input.goalId,
        userId
      );

      if (
        !goal ||
        goal.status === 'archived'
      ) {
        throw new Error(
          'GOAL_NOT_AVAILABLE'
        );
      }

      const saved = await getSavedCents(
        tx,
        userId,
        input.goalId
      );

      if (
        input.type === 'withdrawal' &&
        cents > saved
      ) {
        throw new Error(
          'INSUFFICIENT_SAVINGS'
        );
      }

      const id = await addRow(
        tx,
        STORES.contributions,
        {
          userId,
          goalId: input.goalId,
          type: input.type,
          amountCents: cents,
          description:
            input.description?.trim() || null,
          date: input.date,
          createdAt: now()
        }
      );

      await refreshGoalStatus(
        tx,
        userId,
        input.goalId
      );

      return id;
    }
  );
}

export async function getSavingsContributions(
  goalId?: number
): Promise<SavingsContribution[]> {
  return userTransaction(
    [STORES.contributions],
    'readonly',
    async (tx, userId) => {
      let rows = await readUserRows(
        tx,
        STORES.contributions,
        userId
      );

      if (goalId !== undefined) {
        rows = rows.filter(
          item => item.goalId === goalId
        );
      }

      return rows
        .map(
          row =>
            mapAmount<SavingsContribution>(row)
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            b.id - a.id
        );
    }
  );
}

export async function deleteSavingsContribution(
  id: number
): Promise<void> {
  return userTransaction(
    [
      STORES.goals,
      STORES.contributions
    ],
    'readwrite',
    async (tx, userId) => {
      const row = await readOwnedRow(
        tx,
        STORES.contributions,
        id,
        userId
      );

      if (!row) {
        throw new Error(
          'CONTRIBUTION_NOT_FOUND'
        );
      }

      const saved = await getSavedCents(
        tx,
        userId,
        row.goalId
      );

      if (
        row.type === 'deposit' &&
        saved < row.amountCents
      ) {
        throw new Error(
          'INSUFFICIENT_SAVINGS'
        );
      }

      await requestResult(
        tx.objectStore(STORES.contributions)
          .delete(id)
      );

      await refreshGoalStatus(
        tx,
        userId,
        row.goalId
      );
    }
  );
}

// ==========================================
// USER PREFERENCES
// ==========================================

async function ensurePreferences(
  tx: IDBTransaction,
  userId: number
): Promise<UserPreferences> {
  const existing = await requestResult(
    tx.objectStore(STORES.preferences)
      .get(userId)
  ) as UserPreferences | undefined;

  if (existing) {
    return existing;
  }

  const preferences: UserPreferences = {
    userId,
    ...DEFAULT_USER_PREFERENCES,
    createdAt: now()
  };

  await requestResult(
    tx.objectStore(STORES.preferences)
      .add(preferences)
  );

  return preferences;
}

export async function getUserPreferences():
  Promise<UserPreferences> {
  return userTransaction(
    [STORES.preferences],
    'readwrite',
    async (tx, userId) => {
      return ensurePreferences(
        tx,
        userId
      );
    }
  );
}

export async function updateUserPreferences(
  input: UserPreferencesInput
): Promise<UserPreferences> {
  return userTransaction(
    [STORES.preferences],
    'readwrite',
    async (tx, userId) => {
      const old = await ensurePreferences(
        tx,
        userId
      );

      const next: UserPreferences = {
        ...old,
        ...input,
        userId,
        createdAt: old.createdAt,
        updatedAt: now()
      };

      if (
        !['el', 'en'].includes(
          next.language
        )
      ) {
        throw new Error(
          'INVALID_LANGUAGE'
        );
      }

      if (
        !['light', 'dark', 'system']
          .includes(next.theme)
      ) {
        throw new Error('INVALID_THEME');
      }

      if (
        ![
          'EUR',
          'USD',
          'GBP',
          'CHF',
          'CAD',
          'AUD',
          'JPY'
        ].includes(next.currency)
      ) {
        throw new Error('INVALID_CURRENCY');
      }

      if (
        ![0, 1].includes(
          next.firstDayOfWeek
        )
      ) {
        throw new Error(
          'INVALID_FIRST_DAY'
        );
      }

      for (const value of [
        next.budgetWarnings,
        next.showBalance,
        next.showSavings,
        next.showBudget
      ]) {
        if (typeof value !== 'boolean') {
          throw new Error(
            'INVALID_PREFERENCE'
          );
        }
      }

      validateWarning(
        next.budgetWarningPercentage
      );

      await requestResult(
        tx.objectStore(STORES.preferences)
          .put(next)
      );

      return next;
    }
  );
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
  return userTransaction(
    FINANCIAL_STORES,
    'readonly',
    async (tx, userId) => {
      const user = await requestResult(
        tx.objectStore(STORES.users)
          .get(userId)
      ) as Row;

      const transactions =
        await readUserRows(
          tx,
          STORES.expenses,
          userId
        );

      const categories =
        await readCustomCategories(
          tx,
          userId,
          true
        );

      const budgets =
        await readUserRows(
          tx,
          STORES.budgets,
          userId
        );

      const categoryBudgets =
        await readUserRows(
          tx,
          STORES.categoryBudgets,
          userId
        );

      const recurring =
        await readUserRows(
          tx,
          STORES.recurring,
          userId
        );

      const goals =
        await readUserRows(
          tx,
          STORES.goals,
          userId
        );

      const contributions =
        await readUserRows(
          tx,
          STORES.contributions,
          userId
        );

      const occurrences =
        await readUserRows(
          tx,
          STORES.occurrences,
          userId
        );

      const preferences =
        await requestResult(
          tx.objectStore(STORES.preferences)
            .get(userId)
        ) as UserPreferences | undefined;

      const backup: BackupData = {
        application: 'ExpensesCalculator',
        version: 1,
        exportedAt: now(),
        username: user.username,
        data: {
          transactions:
            transactions.map(mapTransaction),

          categories,

          budgets:
            budgets.map(
              row => mapAmount<Budget>(row)
            ),

          categoryBudgets:
            categoryBudgets.map(
              row =>
                mapAmount<CategoryBudget>(row)
            ),

          recurringTransactions:
            recurring.map(
              row =>
                mapAmount<RecurringTransaction>(row)
            ),

          savingsGoals:
            goals.map(mapGoal),

          savingsContributions:
            contributions.map(
              row =>
                mapAmount<SavingsContribution>(row)
            ),

          preferences:
            preferences ?? null
        }
      };

      Object.assign(backup.data, {
        recurringOccurrences:
          occurrences.map(row => ({
            recurringId: row.recurringId,
            occurrenceDate: row.occurrenceDate
          }))
      });

      return backup;
    }
  );
}

// ==========================================
// DELETE ALL FINANCIAL DATA
// ==========================================

async function clearFinancialData(
  tx: IDBTransaction,
  userId: number
): Promise<void> {
  for (const storeName of FINANCIAL_STORES) {
    const store =
      tx.objectStore(storeName);

    if (storeName === STORES.preferences) {
      await requestResult(
        store.delete(userId)
      );

      continue;
    }

    const keys = await requestResult(
      store.index('userId')
        .getAllKeys(
          IDBKeyRange.only(userId)
        )
    );

    for (const key of keys) {
      await requestResult(
        store.delete(key)
      );
    }
  }
}

export async function deleteAllUserData(
  expectedUserId: number
): Promise<void> {
  return userTransaction(
    FINANCIAL_STORES,
    'readwrite',
    async (tx, userId) => {
      if (userId !== expectedUserId) {
        throw new Error('INVALID_SESSION');
      }

      await clearFinancialData(
        tx,
        userId
      );
    }
  );
}

// ==========================================
// DELETE ACCOUNT
// ==========================================

export async function deleteAccount(
  expectedUserId?: number
): Promise<void> {
  return userTransaction(
    FINANCIAL_STORES,
    'readwrite',
    async (tx, userId) => {
      if (
        expectedUserId !== undefined &&
        expectedUserId !== userId
      ) {
        throw new Error('INVALID_SESSION');
      }

      await clearFinancialData(
        tx,
        userId
      );

      await requestResult(
        tx.objectStore(STORES.users)
          .delete(userId)
      );
    }
  );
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

  return userTransaction(
    FINANCIAL_STORES,
    'readwrite',
    async (tx, userId) => {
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
        if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
          return now();
        }
        return value;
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

      await clearFinancialData(tx, userId);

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
          await readCustomCategories(tx, userId, true)
        )) {
          throw new Error('CATEGORY_ALREADY_EXISTS');
        }

        const id = await addRow(tx, STORES.categories, {
          userId,
          ...category,
          nameKey: normalizeCategoryName(category.name),
          isArchived: Boolean(item.isArchived),
          createdAt: timestamp(item.createdAt),
          updatedAt: timestamp(item.updatedAt)
        });

        categoryMap.set(item.id, `custom:${id}`);
        result.categories++;
      }

      for (const item of data.recurringTransactions) {
        validateType(item.type);

        const cents = validCents(item.amountCents);
        const categoryId = resolveCategoryId(item.categoryId, item.type);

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

        if (
          item.status !== 'completed' &&
          !item.nextRunDate
        ) {
          throw new Error('INVALID_RECURRING_DATE');
        }

        if (
          item.nextRunDate &&
          item.lastRunDate &&
          item.nextRunDate <= item.lastRunDate
        ) {
          throw new Error('INVALID_RECURRING_DATE');
        }

        const category = await resolveStoredCategory(
          tx, userId, categoryId, item.type, true
        );

        const status =
          category.isArchived && item.status === 'active'
            ? 'paused'
            : item.status;

        const id = await addRow(tx, STORES.recurring, {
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

      for (const item of data.transactions) {
        validateType(item.type);
        validateDate(item.date);

        const cents = validCents(item.amountCents);
        const categoryId = resolveCategoryId(
          item.categoryId, item.type, true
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

        await addRow(tx, STORES.expenses, {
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

      for (const item of occurrences) {
        validId(item.recurringId);
        validateDate(item.occurrenceDate);

        const recurringId = recurringMap.get(item.recurringId);

        if (recurringId === undefined) continue;

        await putRow(tx, STORES.occurrences, {
          userId,
          recurringId,
          occurrenceDate: item.occurrenceDate
        });
      }

      for (const item of data.transactions) {
        if (item.recurringId == null || !item.recurringOccurrence) {
          continue;
        }

        const recurringId = recurringMap.get(item.recurringId);
        if (recurringId === undefined) continue;

        await putRow(tx, STORES.occurrences, {
          userId,
          recurringId,
          occurrenceDate: item.recurringOccurrence
        });
      }

      for (const item of data.budgets) {
        validateMonth(item.year, item.month);

        await addRow(tx, STORES.budgets, {
          userId,
          year: item.year,
          month: item.month,
          amountCents: validCents(item.amountCents),
          warningPercentage: validateWarning(item.warningPercentage),
          createdAt: timestamp(item.createdAt),
          updatedAt: timestamp(item.updatedAt)
        });

        result.budgets++;
      }

      for (const item of data.categoryBudgets) {
        validateMonth(item.year, item.month);

        await addRow(tx, STORES.categoryBudgets, {
          userId,
          categoryId: resolveCategoryId(item.categoryId, 'expense'),
          year: item.year,
          month: item.month,
          amountCents: validCents(item.amountCents),
          warningPercentage: validateWarning(item.warningPercentage),
          createdAt: timestamp(item.createdAt),
          updatedAt: timestamp(item.updatedAt)
        });

        result.categoryBudgets++;
      }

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

        const id = await addRow(tx, STORES.goals, {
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

      for (const item of data.savingsContributions) {
        const goalId = goalMap.get(item.goalId);

        if (goalId === undefined) {
          throw new Error('GOAL_NOT_FOUND');
        }

        if (!['deposit', 'withdrawal'].includes(item.type)) {
          throw new Error('INVALID_CONTRIBUTION_TYPE');
        }

        validateDate(item.date);

        await addRow(tx, STORES.contributions, {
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
        const saved = await getSavedCents(tx, userId, goalId);

        if (!Number.isSafeInteger(saved) || saved < 0) {
          throw new Error('INVALID_SAVINGS_BALANCE');
        }

        await refreshGoalStatus(tx, userId, goalId);
      }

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

      await putRow(tx, STORES.preferences, {
        userId,
        language: p.language,
        theme: p.theme,
        currency: p.currency,
        budgetWarnings: p.budgetWarnings,
        budgetWarningPercentage: validateWarning(
          p.budgetWarningPercentage
        ),
        showBalance: p.showBalance,
        showSavings: p.showSavings,
        showBudget: p.showBudget,
        firstDayOfWeek: p.firstDayOfWeek,
        createdAt: now(),
        updatedAt: now()
      });

      result.success = true;
      return result;
    }
  );
}

export async function getMonthlyBudgetOverview(
  year: number, month: number
): Promise<import('../types/finance').MonthlyBudgetOverview> {
  const { startDate, endDate } = monthRange(year, month);
  const [budget, categoryBudgets, transactions, categories] = await Promise.all([
    getBudget(year, month),
    getCategoryBudgets(year, month),
    getTransactionsByDateRange(startDate, endDate),
    getCategories('expense', true)
  ]);
  const expenses = transactions.filter(t => t.type === 'expense');
  const totalSpent = expenses.reduce((sum, t) => sum + t.amountCents, 0);

  function progress(b: Budget | CategoryBudget, spentCents: number): import('../types/finance').BudgetProgress {
    const limit = fromCents(b.amountCents);
    const spent = fromCents(spentCents);
    const percentage = limit > 0 ? spent / limit * 100 : 0;
    const warningPercentage = b.warningPercentage ?? 80;
    return {
      budgetId: b.id,
      limit,
      spent,
      remaining: fromCents(b.amountCents - spentCents),
      percentage,
      warningPercentage,
      exceeded: spentCents > b.amountCents,
      status: spentCents > b.amountCents ? 'exceeded'
        : spentCents === b.amountCents ? 'limit-reached'
        : percentage >= warningPercentage ? 'warning' : 'safe'
    };
  }

  return {
    year,
    month,
    monthlyBudget: budget ? progress(budget, totalSpent) : null,
    categoryBudgets: categoryBudgets.map(b => {
      const category = categories.find(c => c.id === b.categoryId);
      const items = expenses.filter(t => t.categoryId === b.categoryId);
      const spent = items.reduce((sum, t) => sum + t.amountCents, 0);
      return {
        ...progress(b, spent),
        categoryId: b.categoryId,
        category: category?.name ?? items[0]?.category ?? b.categoryId,
        icon: category?.icon ?? 'pricetag-outline',
        color: category?.color ?? '#557CF5'
      };
    })
  };
}