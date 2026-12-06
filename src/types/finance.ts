// ==========================================
// EXPENSES CALCULATOR
// Made by Silia
// Shared Finance Types
// ==========================================

// ==========================================
// BASIC TYPES
// ==========================================

export type TransactionType =
  | 'expense'
  | 'income';

export type Language =
  | 'el'
  | 'en';

export type ThemeMode =
  | 'light'
  | 'dark'
  | 'system';

export type Currency =
  | 'EUR'
  | 'USD'
  | 'GBP'
  | 'CHF'
  | 'CAD'
  | 'AUD'
  | 'JPY';

export type SortDirection =
  | 'asc'
  | 'desc';

export type DateString = string;

export type CategoryId = string;

// ==========================================
// USER ACCOUNT
// ==========================================

export interface LocalUser {
  id: number;
  username: string;
  createdAt: string;
}

export interface UserCredentials {
  id: number;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  hashAlgorithm: string;
}

export interface StoredUser
  extends UserCredentials {

  createdAt: string;
  usernameKey?: string;
}

export interface RegisterInput {
  username: string;
  password: string;
  confirmPassword: string;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

// ==========================================
// CATEGORY
// ==========================================

export interface Category {
  id: CategoryId;

  userId: number | null;

  type: TransactionType;

  name: string;

  nameEl?: string;

  nameEn?: string;

  icon: string;

  color: string;

  isDefault: boolean;

  isArchived: boolean;

  createdAt: string;

  updatedAt?: string;
}

export interface CustomCategory
  extends Category {

  userId: number;

  isDefault: false;
}

export interface CategoryInput {
  type: TransactionType;
  name: string;
  icon: string;
  color: string;
}

export interface CategorySummary {
  categoryId: CategoryId;

  category: string;

  icon: string;

  color: string;

  type: TransactionType;

  total: number;

  totalCents: number;

  count: number;

  percentage: number;
}

// ==========================================
// TRANSACTIONS
// ==========================================

export interface Transaction {
  id: number;

  userId: number | null;

  type: TransactionType;

  amount: number;

  amountCents: number;

  categoryId: CategoryId;

  category: string;

  description: string | null;

  date: DateString;

  recurringId: number | null;

  recurringOccurrence: DateString | null;

  createdAt: string;

  updatedAt?: string;
}

export interface Expense
  extends Transaction {

  type: 'expense';
}

export interface Income
  extends Transaction {

  type: 'income';
}

export interface TransactionInput {
  type: TransactionType;

  amount: number;

  categoryId: CategoryId;

  description?: string;

  date: DateString;
}

export interface TransactionUpdateInput
  extends TransactionInput {

  id: number;
}

// ==========================================
// TRANSACTION FILTERS
// ==========================================

export type TransactionFilterType =
  | 'all'
  | 'expense'
  | 'income';

export type TransactionSortBy =
  | 'date'
  | 'amount'
  | 'category'
  | 'createdAt';

export interface TransactionFilters {
  search?: string;

  type?: TransactionFilterType;

  categoryId?: CategoryId;

  startDate?: DateString;

  endDate?: DateString;

  minAmount?: number;

  maxAmount?: number;

  sortBy?: TransactionSortBy;

  sortDirection?: SortDirection;

  limit?: number;

  offset?: number;
}

export interface TransactionQueryResult {
  transactions: Transaction[];

  totalCount: number;

  totalIncome: number;

  totalExpenses: number;

  balance: number;
}

// ==========================================
// FINANCIAL SUMMARY
// ==========================================

export interface FinancialSummary {
  totalIncome: number;

  totalExpenses: number;

  balance: number;

  incomeCents: number;

  expenseCents: number;

  balanceCents: number;

  incomeCount: number;

  expenseCount: number;

  transactionCount: number;
}

export interface MonthlySummary
  extends FinancialSummary {

  year: number;

  month: number;
}

export interface YearlySummary
  extends FinancialSummary {

  year: number;

  months: MonthlySummary[];
}

export interface DailySummary
  extends FinancialSummary {

  date: DateString;
}

export interface WeeklySummary
  extends FinancialSummary {

  startDate: DateString;

  endDate: DateString;
}

// ==========================================
// BUDGETS
// ==========================================

export type BudgetStatus =
  | 'safe'
  | 'warning'
  | 'limit-reached'
  | 'exceeded';

export interface Budget {
  id: number;

  userId: number;

  year: number;

  month: number;

  amount: number;

  amountCents: number;

  warningPercentage: number;

  createdAt: string;

  updatedAt?: string;
}

export interface BudgetInput {
  year: number;

  month: number;

  amount: number;

  warningPercentage?: number;
}

// ==========================================
// CATEGORY BUDGETS
// ==========================================

export interface CategoryBudget {
  id: number;

  userId: number;

  categoryId: CategoryId;

  year: number;

  month: number;

  amount: number;

  amountCents: number;

  warningPercentage: number;

  createdAt: string;

  updatedAt?: string;
}

export interface CategoryBudgetInput {
  categoryId: CategoryId;

  year: number;

  month: number;

  amount: number;

  warningPercentage?: number;
}

// ==========================================
// BUDGET PROGRESS
// ==========================================

export interface BudgetProgress {
  budgetId: number;

  limit: number;

  spent: number;

  remaining: number;

  percentage: number;

  warningPercentage: number;

  status: BudgetStatus;

  exceeded: boolean;
}

export interface CategoryBudgetProgress
  extends BudgetProgress {

  categoryId: CategoryId;

  category: string;

  icon: string;

  color: string;
}

export interface MonthlyBudgetOverview {
  year: number;

  month: number;

  monthlyBudget: BudgetProgress | null;

  categoryBudgets: CategoryBudgetProgress[];
}

// ==========================================
// RECURRING TRANSACTIONS
// ==========================================

export type RecurringFrequency =
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export type RecurringStatus =
  | 'active'
  | 'paused'
  | 'completed';

export interface RecurringTransaction {
  id: number;

  userId: number;

  type: TransactionType;

  amount: number;

  amountCents: number;

  categoryId: CategoryId;

  category: string;

  description: string | null;

  frequency: RecurringFrequency;

  startDate: DateString;

  endDate: DateString | null;

  nextRunDate: DateString | null;

  lastRunDate: DateString | null;

  status: RecurringStatus;

  createdAt: string;

  updatedAt?: string;
}

export interface RecurringTransactionInput {
  type: TransactionType;

  amount: number;

  categoryId: CategoryId;

  description?: string;

  frequency: RecurringFrequency;

  startDate: DateString;

  endDate?: DateString | null;
}

export interface RecurringExecutionResult {
  processed: number;

  created: number;

  skipped: number;

  failed: number;

  errors: string[];
}

// ==========================================
// SAVINGS GOALS
// ==========================================

export type SavingsGoalStatus =
  | 'active'
  | 'completed'
  | 'archived';

export interface SavingsGoal {
  id: number;

  userId: number;

  name: string;

  description: string | null;

  targetAmount: number;

  targetAmountCents: number;

  icon: string;

  color: string;

  targetDate: DateString | null;

  status: SavingsGoalStatus;

  createdAt: string;

  updatedAt?: string;
}

export interface SavingsGoalInput {
  name: string;

  description?: string;

  targetAmount: number;

  icon: string;

  color: string;

  targetDate?: DateString | null;
}

// ==========================================
// SAVINGS CONTRIBUTIONS
// ==========================================

export type SavingsContributionType =
  | 'deposit'
  | 'withdrawal';

export interface SavingsContribution {
  id: number;

  userId: number;

  goalId: number;

  type: SavingsContributionType;

  amount: number;

  amountCents: number;

  description: string | null;

  date: DateString;

  createdAt: string;
}

export interface SavingsContributionInput {
  goalId: number;

  type: SavingsContributionType;

  amount: number;

  description?: string;

  date: DateString;
}

// ==========================================
// SAVINGS PROGRESS
// ==========================================

export interface SavingsGoalProgress
  extends SavingsGoal {

  savedAmount: number;

  remainingAmount: number;

  percentage: number;

  contributionCount: number;

  completed: boolean;
}

export interface SavingsOverview {
  totalGoals: number;

  activeGoals: number;

  completedGoals: number;

  totalTargetAmount: number;

  totalSavedAmount: number;

  totalRemainingAmount: number;

  overallPercentage: number;

  goals: SavingsGoalProgress[];
}

// ==========================================
// USER PREFERENCES
// ==========================================

export interface UserPreferences {
  userId: number;

  language: Language;

  theme: ThemeMode;

  currency: Currency;

  budgetWarnings: boolean;

  budgetWarningPercentage: number;

  showBalance: boolean;

  showSavings: boolean;

  showBudget: boolean;

  firstDayOfWeek: 0 | 1;

  createdAt: string;

  updatedAt?: string;
}

export type UserPreferencesInput = Partial<
  Omit<
    UserPreferences,
    'userId' | 'createdAt' | 'updatedAt'
  >
>;

// ==========================================
// DEFAULT USER PREFERENCES
// ==========================================

export const DEFAULT_USER_PREFERENCES:
  Omit<
    UserPreferences,
    'userId' | 'createdAt' | 'updatedAt'
  > = {

    language: 'el',

    theme: 'system',

    currency: 'EUR',

    budgetWarnings: true,

    budgetWarningPercentage: 80,

    showBalance: true,

    showSavings: true,

    showBudget: true,

    firstDayOfWeek: 1

  };

// ==========================================
// DASHBOARD
// ==========================================

export interface DashboardData {
  year: number;

  month: number;

  overallSummary: FinancialSummary;

  monthlySummary: FinancialSummary;

  todaySummary: FinancialSummary;

  weeklySummary: FinancialSummary;

  previousMonthSummary: FinancialSummary;

  expenseCategories: CategorySummary[];

  incomeCategories: CategorySummary[];

  recentTransactions: Transaction[];

  budgetOverview: MonthlyBudgetOverview;

  savingsOverview: SavingsOverview;

  upcomingRecurringTransactions:
    RecurringTransaction[];
}

// ==========================================
// ANALYTICS
// ==========================================

export type AnalyticsPeriod =
  | 'month'
  | 'year'
  | 'custom';

export interface AnalyticsFilters {
  period: AnalyticsPeriod;

  year?: number;

  month?: number;

  startDate?: DateString;

  endDate?: DateString;
}

export interface MonthlyChartPoint {
  year: number;

  month: number;

  income: number;

  expenses: number;

  balance: number;
}

export interface DailyChartPoint {
  date: DateString;

  income: number;

  expenses: number;

  balance: number;
}

export interface AnalyticsData {
  summary: FinancialSummary;

  previousPeriodSummary: FinancialSummary;

  expenseCategories: CategorySummary[];

  incomeCategories: CategorySummary[];

  monthlyChart: MonthlyChartPoint[];

  dailyChart: DailyChartPoint[];

  averageDailyExpense: number;

  averageMonthlyExpense: number;

  largestExpense: Transaction | null;

  largestIncome: Transaction | null;

  savingsRate: number | null;

  incomeChangePercentage: number | null;

  expenseChangePercentage: number | null;

  balanceChange: number;
}

// ==========================================
// BACKUP AND RESTORE
// ==========================================

export const BACKUP_VERSION = 1;

export const BACKUP_APPLICATION =
  'ExpensesCalculator';

export interface BackupData {
  application: typeof BACKUP_APPLICATION;

  version: number;

  exportedAt: string;

  username: string;

  data: {

    transactions: Transaction[];

    categories: CustomCategory[];

    budgets: Budget[];

    categoryBudgets: CategoryBudget[];

    recurringTransactions:
      RecurringTransaction[];

    savingsGoals: SavingsGoal[];

    savingsContributions:
      SavingsContribution[];

    preferences: UserPreferences | null;

  };
}

export type RestoreMode =
  | 'replace'
  | 'merge';

export interface RestoreOptions {
  mode: RestoreMode;

  restoreTransactions: boolean;

  restoreCategories: boolean;

  restoreBudgets: boolean;

  restoreRecurringTransactions: boolean;

  restoreSavings: boolean;

  restorePreferences: boolean;
}

export interface RestoreResult {
  success: boolean;

  transactions: number;

  categories: number;

  budgets: number;

  categoryBudgets: number;

  recurringTransactions: number;

  savingsGoals: number;

  savingsContributions: number;

  skipped: number;

  warnings: string[];
}

export interface BackupValidationResult {
  valid: boolean;

  version: number | null;

  errors: string[];

  warnings: string[];
}

// ==========================================
// CSV EXPORT
// ==========================================

export interface CSVExportOptions {
  language: Language;

  currency: Currency;

  delimiter?: ',' | ';';

  includeDescription?: boolean;

  filters?: TransactionFilters;
}

// ==========================================
// NOTIFICATIONS
// ==========================================

export type NotificationType =
  | 'success'
  | 'error'
  | 'warning'
  | 'info';

export interface AppNotification {
  type: NotificationType;

  title: string;

  message: string;
}

export interface BudgetWarning {
  type: 'monthly' | 'category';

  categoryId?: CategoryId;

  category?: string;

  status: BudgetStatus;

  limit: number;

  spent: number;

  percentage: number;
}

// ==========================================
// DATABASE WRITE RESULT
// ==========================================

export interface WriteResult {
  lastInsertRowId: number;

  changes: number;
}

// ==========================================
// MONEY HELPERS
// ==========================================

export function toCents(
  amount: number
): number {

  if (!Number.isFinite(amount)) {

    throw new Error('INVALID_AMOUNT');

  }

  const cents = Math.round(
    (Math.abs(amount) + Number.EPSILON) * 100
  ) * Math.sign(amount);

  if (!Number.isSafeInteger(cents)) {

    throw new Error('AMOUNT_OUT_OF_RANGE');

  }

  return cents === 0 ? 0 : cents;
}

export function fromCents(
  cents: number
): number {

  if (!Number.isSafeInteger(cents)) {

    throw new Error('INVALID_AMOUNT_CENTS');

  }

  return cents / 100;
}

export function formatMoney(
  amount: number,
  currency: Currency = 'EUR',
  language: Language = 'el'
): string {

  return new Intl.NumberFormat(
    language === 'el'
      ? 'el-GR'
      : 'en-IE',
    {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }
  ).format(amount);

}

export function formatCents(
  cents: number,
  currency: Currency = 'EUR',
  language: Language = 'el'
): string {

  return formatMoney(
    fromCents(cents),
    currency,
    language
  );

}

// ==========================================
// PERCENTAGE HELPERS
// ==========================================

export function calculatePercentage(
  value: number,
  total: number
): number {

  if (
    !Number.isFinite(value) ||
    !Number.isFinite(total) ||
    total <= 0
  ) {

    return 0;

  }

  return (value / total) * 100;

}

export function calculateSavingsRate(
  income: number,
  expenses: number
): number | null {

  if (
    !Number.isFinite(income) ||
    !Number.isFinite(expenses) ||
    income <= 0
  ) {

    return null;

  }

  return (
    (income - expenses) / income
  ) * 100;

}

export function calculateChangePercentage(
  current: number,
  previous: number
): number | null {

  if (
    !Number.isFinite(current) ||
    !Number.isFinite(previous) ||
    previous === 0
  ) {

    return null;

  }

  return (
    (current - previous) /
    Math.abs(previous)
  ) * 100;

}

// ==========================================
// EMPTY FINANCIAL SUMMARY
// ==========================================

export function createEmptyFinancialSummary():
  FinancialSummary {

  return {

    totalIncome: 0,

    totalExpenses: 0,

    balance: 0,

    incomeCents: 0,

    expenseCents: 0,

    balanceCents: 0,

    incomeCount: 0,

    expenseCount: 0,

    transactionCount: 0

  };

}