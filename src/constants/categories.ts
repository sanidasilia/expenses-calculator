import type {
    Category,
    CategoryId,
    CategoryInput,
    CustomCategory,
    Language,
    TransactionType
} from '../types/finance';

// ==========================================
// EXPENSES CALCULATOR
// Made by Silia
// Shared Categories Configuration
// ==========================================

// ==========================================
// DEFAULT VALUES
// ==========================================

export const DEFAULT_CATEGORY_ICON =
  'pricetag-outline';

export const DEFAULT_CATEGORY_COLOR =
  '#557CF5';

export const DEFAULT_EXPENSE_CATEGORY_ID =
  'expense-food';

export const DEFAULT_INCOME_CATEGORY_ID =
  'income-salary';

export const OTHER_EXPENSE_CATEGORY_ID =
  'expense-other';

export const OTHER_INCOME_CATEGORY_ID =
  'income-other';

// ==========================================
// CATEGORY COLORS
// ==========================================

export const CATEGORY_COLORS = [
  '#557CF5',
  '#4B9CF5',
  '#36BC91',
  '#16805E',
  '#2CB8C5',
  '#14B8A6',
  '#84CC16',
  '#F5A623',
  '#F59E0B',
  '#F97316',
  '#EF7388',
  '#EF4444',
  '#EC81CF',
  '#DB2777',
  '#8B7CF6',
  '#A855F7',
  '#6366F1',
  '#8894A7',
  '#64748B',
  '#A16207'
] as const;

// ==========================================
// AVAILABLE CATEGORY ICONS
// ==========================================

export const CATEGORY_ICONS = [
  'pricetag-outline',
  'wallet-outline',
  'cash-outline',
  'card-outline',
  'cafe-outline',
  'restaurant-outline',
  'fast-food-outline',
  'cart-outline',
  'bag-handle-outline',
  'shirt-outline',
  'car-outline',
  'bus-outline',
  'train-outline',
  'airplane-outline',
  'bicycle-outline',
  'home-outline',
  'business-outline',
  'receipt-outline',
  'flash-outline',
  'water-outline',
  'wifi-outline',
  'phone-portrait-outline',
  'medkit-outline',
  'heart-outline',
  'fitness-outline',
  'football-outline',
  'school-outline',
  'book-outline',
  'laptop-outline',
  'briefcase-outline',
  'game-controller-outline',
  'musical-notes-outline',
  'film-outline',
  'gift-outline',
  'paw-outline',
  'construct-outline',
  'trending-up-outline',
  'return-down-back-outline',
  'people-outline',
  'ellipsis-horizontal-outline'
] as const;

export type CategoryIcon =
  typeof CATEGORY_ICONS[number];

export type CategoryColor =
  typeof CATEGORY_COLORS[number];

// ==========================================
// DEFAULT CATEGORY FACTORY
// ==========================================

function createDefaultCategory(
  id: CategoryId,
  type: TransactionType,
  nameEn: string,
  nameEl: string,
  icon: CategoryIcon,
  color: string
): Category {

  return {
    id,
    userId: null,
    type,
    name: nameEn,
    nameEn,
    nameEl,
    icon,
    color,
    isDefault: true,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z'
  };

}

// ==========================================
// DEFAULT EXPENSE CATEGORIES
// ==========================================

export const EXPENSE_CATEGORIES:
  readonly Category[] = [

  createDefaultCategory(
    'expense-food',
    'expense',
    'Food & Drinks',
    'Φαγητό & Ποτά',
    'cafe-outline',
    '#F5A623'
  ),

  createDefaultCategory(
    'expense-shopping',
    'expense',
    'Shopping',
    'Αγορές',
    'cart-outline',
    '#8B7CF6'
  ),

  createDefaultCategory(
    'expense-transport',
    'expense',
    'Transport',
    'Μεταφορές',
    'car-outline',
    '#4B9CF5'
  ),

  createDefaultCategory(
    'expense-bills',
    'expense',
    'Bills',
    'Λογαριασμοί',
    'receipt-outline',
    '#EF7388'
  ),

  createDefaultCategory(
    'expense-health',
    'expense',
    'Health',
    'Υγεία',
    'medkit-outline',
    '#36BC91'
  ),

  createDefaultCategory(
    'expense-entertainment',
    'expense',
    'Entertainment',
    'Διασκέδαση',
    'game-controller-outline',
    '#EC81CF'
  ),

  createDefaultCategory(
    'expense-housing',
    'expense',
    'Housing',
    'Στέγαση',
    'home-outline',
    '#6366F1'
  ),

  createDefaultCategory(
    'expense-groceries',
    'expense',
    'Groceries',
    'Σούπερ μάρκετ',
    'bag-handle-outline',
    '#84CC16'
  ),

  createDefaultCategory(
    'expense-sports',
    'expense',
    'Sports & Fitness',
    'Αθλητισμός',
    'fitness-outline',
    '#14B8A6'
  ),

  createDefaultCategory(
    'expense-education',
    'expense',
    'Education',
    'Εκπαίδευση',
    'school-outline',
    '#A855F7'
  ),

  createDefaultCategory(
    'expense-travel',
    'expense',
    'Travel',
    'Ταξίδια',
    'airplane-outline',
    '#2CB8C5'
  ),

  createDefaultCategory(
    'expense-subscriptions',
    'expense',
    'Subscriptions',
    'Συνδρομές',
    'phone-portrait-outline',
    '#557CF5'
  ),

  createDefaultCategory(
    'expense-clothing',
    'expense',
    'Clothing',
    'Ρούχα & Παπούτσια',
    'shirt-outline',
    '#DB2777'
  ),

  createDefaultCategory(
    'expense-pets',
    'expense',
    'Pets',
    'Κατοικίδια',
    'paw-outline',
    '#A16207'
  ),

  createDefaultCategory(
    'expense-gifts',
    'expense',
    'Gifts',
    'Δώρα',
    'gift-outline',
    '#F97316'
  ),

  createDefaultCategory(
    'expense-taxes',
    'expense',
    'Taxes',
    'Φόροι',
    'business-outline',
    '#EF4444'
  ),

  createDefaultCategory(
    'expense-maintenance',
    'expense',
    'Maintenance',
    'Συντήρηση & Επισκευές',
    'construct-outline',
    '#64748B'
  ),

  createDefaultCategory(
    'expense-other',
    'expense',
    'Other',
    'Άλλα',
    'ellipsis-horizontal-outline',
    '#8894A7'
  )

];

// ==========================================
// DEFAULT INCOME CATEGORIES
// ==========================================

export const INCOME_CATEGORIES:
  readonly Category[] = [

  createDefaultCategory(
    'income-salary',
    'income',
    'Salary',
    'Μισθός',
    'wallet-outline',
    '#36BC91'
  ),

  createDefaultCategory(
    'income-freelance',
    'income',
    'Freelance',
    'Ελεύθερο επάγγελμα',
    'laptop-outline',
    '#4B9CF5'
  ),

  createDefaultCategory(
    'income-bonus',
    'income',
    'Bonus',
    'Bonus',
    'gift-outline',
    '#F5A623'
  ),

  createDefaultCategory(
    'income-investments',
    'income',
    'Investments',
    'Επενδύσεις',
    'trending-up-outline',
    '#8B7CF6'
  ),

  createDefaultCategory(
    'income-refund',
    'income',
    'Refund',
    'Επιστροφή χρημάτων',
    'return-down-back-outline',
    '#EC81CF'
  ),

  createDefaultCategory(
    'income-rental',
    'income',
    'Rental Income',
    'Ενοίκια',
    'home-outline',
    '#2CB8C5'
  ),

  createDefaultCategory(
    'income-sales',
    'income',
    'Sales',
    'Πωλήσεις',
    'bag-handle-outline',
    '#14B8A6'
  ),

  createDefaultCategory(
    'income-gifts',
    'income',
    'Gifts',
    'Δώρα',
    'gift-outline',
    '#F97316'
  ),

  createDefaultCategory(
    'income-pension',
    'income',
    'Pension',
    'Σύνταξη',
    'cash-outline',
    '#16805E'
  ),

  createDefaultCategory(
    'income-benefits',
    'income',
    'Benefits',
    'Επιδόματα',
    'people-outline',
    '#6366F1'
  ),

  createDefaultCategory(
    'income-interest',
    'income',
    'Interest',
    'Τόκοι',
    'trending-up-outline',
    '#84CC16'
  ),

  createDefaultCategory(
    'income-other',
    'income',
    'Other Income',
    'Άλλα έσοδα',
    'ellipsis-horizontal-outline',
    '#8894A7'
  )

];

// ==========================================
// ALL DEFAULT CATEGORIES
// ==========================================

export const DEFAULT_CATEGORIES:
  readonly Category[] = [

  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES

];

// ==========================================
// CATEGORY NAME HELPERS
// ==========================================

export function cleanCategoryName(
  name: string
): string {

  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFC');

}

export function normalizeCategoryName(
  name: string
): string {

  return cleanCategoryName(name)
    .toLowerCase();

}

// ==========================================
// CATEGORY TRANSLATION
// ==========================================

export function getCategoryLabel(
  category: Category,
  language: Language = 'el'
): string {

  if (!category.isDefault) {

    return category.name;

  }

  if (language === 'el') {

    return category.nameEl ??
      category.name;

  }

  return category.nameEn ??
    category.name;

}

// ==========================================
// GET DEFAULT CATEGORIES
// ==========================================

export function getDefaultCategories(
  type?: TransactionType
): Category[] {

  const categories =
    type === 'expense'
      ? EXPENSE_CATEGORIES
      : type === 'income'
        ? INCOME_CATEGORIES
        : DEFAULT_CATEGORIES;

  return categories.map(
    category => ({ ...category })
  );

}

// ==========================================
// FIND DEFAULT CATEGORY BY ID
// ==========================================

export function getDefaultCategoryById(
  id: CategoryId
): Category | null {

  const category =
    DEFAULT_CATEGORIES.find(
      item => item.id === id
    );

  return category
    ? { ...category }
    : null;

}

// ==========================================
// LEGACY CATEGORY ALIASES
// ==========================================

const LEGACY_CATEGORY_ALIASES:
  Record<
    TransactionType,
    Record<string, CategoryId>
  > = {

  expense: {

    'food': 'expense-food',

    'food and drinks': 'expense-food',

    'food & drink': 'expense-food',

    'φαγητό': 'expense-food',

    'φαγητό και ποτά': 'expense-food',

    'μετακίνηση': 'expense-transport',

    'μετακινήσεις': 'expense-transport',

    'σούπερ μάρκετ': 'expense-groceries',

    'supermarket': 'expense-groceries',

    'sports': 'expense-sports',

    'fitness': 'expense-sports',

    'gym': 'expense-sports',

    'γυμναστήριο': 'expense-sports',

    'λοιπά': 'expense-other'

  },

  income: {

    'other': 'income-other',

    'άλλα': 'income-other',

    'λοιπά': 'income-other',

    'rental': 'income-rental',

    'rent': 'income-rental',

    'freelancing': 'income-freelance',

    'επιστροφή': 'income-refund'

  }

};

// ==========================================
// FIND DEFAULT CATEGORY BY NAME
// ==========================================

export function findDefaultCategoryByName(
  name: string,
  type: TransactionType
): Category | null {

  const normalized =
    normalizeCategoryName(name);

  const directMatch =
    DEFAULT_CATEGORIES.find(category => {

      if (category.type !== type) {

        return false;

      }

      const names = [
        category.name,
        category.nameEl ?? '',
        category.nameEn ?? ''
      ];

      return names.some(
        item =>
          normalizeCategoryName(item) ===
          normalized
      );

    });

  if (directMatch) {

    return { ...directMatch };

  }

  const aliasId =
    LEGACY_CATEGORY_ALIASES[type][normalized];

  if (aliasId) {

    return getDefaultCategoryById(aliasId);

  }

  return null;

}

// ==========================================
// GET FALLBACK CATEGORY
// ==========================================

export function getFallbackCategory(
  type: TransactionType
): Category {

  const id =
    type === 'income'
      ? OTHER_INCOME_CATEGORY_ID
      : OTHER_EXPENSE_CATEGORY_ID;

  const category =
    getDefaultCategoryById(id);

  if (!category) {

    throw new Error(
      'DEFAULT_CATEGORY_NOT_FOUND'
    );

  }

  return category;

}

// ==========================================
// GET INITIAL CATEGORY ID
// ==========================================

export function getInitialCategoryId(
  type: TransactionType
): CategoryId {

  return type === 'income'
    ? DEFAULT_INCOME_CATEGORY_ID
    : DEFAULT_EXPENSE_CATEGORY_ID;

}

// ==========================================
// MERGE DEFAULT AND CUSTOM CATEGORIES
// ==========================================

export function mergeCategories(
  customCategories:
    readonly CustomCategory[] = [],
  type?: TransactionType,
  includeArchived = false
): Category[] {

  const merged = new Map<
    CategoryId,
    Category
  >();

  for (const category of getDefaultCategories(type)) {

    merged.set(
      category.id,
      category
    );

  }

  for (const category of customCategories) {

    if (
      type !== undefined &&
      category.type !== type
    ) {

      continue;

    }

    if (
      !includeArchived &&
      category.isArchived
    ) {

      continue;

    }

    // Custom categories must never override
    // built-in category IDs.

    if (merged.has(category.id)) {

      continue;

    }

    merged.set(
      category.id,
      { ...category }
    );

  }

  return Array.from(merged.values());

}

// ==========================================
// FIND CATEGORY BY ID
// ==========================================

export function findCategoryById(
  id: CategoryId,
  customCategories:
    readonly CustomCategory[] = []
): Category | null {

  const defaultCategory =
    getDefaultCategoryById(id);

  if (defaultCategory) {

    return defaultCategory;

  }

  const customCategory =
    customCategories.find(
      category => category.id === id
    );

  return customCategory
    ? { ...customCategory }
    : null;

}

// ==========================================
// FIND CATEGORY BY NAME
// ==========================================

export function findCategoryByName(
  name: string,
  type: TransactionType,
  customCategories:
    readonly CustomCategory[] = []
): Category | null {

  const normalized =
    normalizeCategoryName(name);

  const defaultCategory =
    findDefaultCategoryByName(
      name,
      type
    );

  if (defaultCategory) {

    return defaultCategory;

  }

  const customCategory =
    customCategories.find(
      category =>
        category.type === type &&
        normalizeCategoryName(
          category.name
        ) === normalized
    );

  return customCategory
    ? { ...customCategory }
    : null;

}

// ==========================================
// RESOLVE TRANSACTION CATEGORY
// ==========================================

export function resolveCategory(
  categoryId: CategoryId | null | undefined,
  categoryName: string,
  type: TransactionType,
  customCategories:
    readonly CustomCategory[] = []
): Category {

  if (categoryId) {

    const byId =
      findCategoryById(
        categoryId,
        customCategories
      );

    if (
      byId &&
      byId.type === type
    ) {

      return byId;

    }

  }

  const byName =
    findCategoryByName(
      categoryName,
      type,
      customCategories
    );

  if (byName) {

    return byName;

  }

  const fallback =
    getFallbackCategory(type);

  const name =
    cleanCategoryName(categoryName);

  // Preserve the original name of legacy
  // or unavailable categories.

  if (name) {

    return {
      ...fallback,
      id: categoryId ||
        `legacy:${type}:${encodeURIComponent(
          normalizeCategoryName(name)
        )}`,
      name,
      nameEl: name,
      nameEn: name,
      isDefault: false,
      isArchived: true
    };

  }

  return fallback;

}

// ==========================================
// VALIDATE CATEGORY ICON
// ==========================================

export function isValidCategoryIcon(
  icon: string
): icon is CategoryIcon {

  return (
    CATEGORY_ICONS as readonly string[]
  ).includes(icon);

}

// ==========================================
// VALIDATE CATEGORY COLOR
// ==========================================

export function isValidCategoryColor(
  color: string
): boolean {

  return /^#[0-9A-Fa-f]{6}$/.test(
    color
  );

}

// ==========================================
// SAFE CATEGORY ICON
// ==========================================

export function getSafeCategoryIcon(
  icon: string | null | undefined
): CategoryIcon {

  if (
    icon &&
    isValidCategoryIcon(icon)
  ) {

    return icon;

  }

  return DEFAULT_CATEGORY_ICON;

}

// ==========================================
// SAFE CATEGORY COLOR
// ==========================================

export function getSafeCategoryColor(
  color: string | null | undefined
): string {

  if (
    color &&
    isValidCategoryColor(color)
  ) {

    return color.toUpperCase();

  }

  return DEFAULT_CATEGORY_COLOR;

}

// ==========================================
// CATEGORY DUPLICATE CHECK
// ==========================================

export function categoryNameExists(
  name: string,
  type: TransactionType,
  customCategories:
    readonly CustomCategory[] = [],
  excludeId?: CategoryId
): boolean {

  const normalized =
    normalizeCategoryName(name);

  const defaultCategory =
    findDefaultCategoryByName(
      name,
      type
    );

  if (
    defaultCategory &&
    defaultCategory.id !== excludeId
  ) {

    return true;

  }

  return customCategories.some(
    category =>
      category.type === type &&
      category.id !== excludeId &&
      normalizeCategoryName(
        category.name
      ) === normalized
  );

}

// ==========================================
// VALIDATE CATEGORY INPUT
// ==========================================

export function validateCategoryInput(
  input: CategoryInput
): CategoryInput {

  if (
    input.type !== 'expense' &&
    input.type !== 'income'
  ) {

    throw new Error(
      'INVALID_CATEGORY_TYPE'
    );

  }

  const name =
    cleanCategoryName(input.name);

  if (name.length < 2) {

    throw new Error(
      'CATEGORY_NAME_TOO_SHORT'
    );

  }

  if (name.length > 40) {

    throw new Error(
      'CATEGORY_NAME_TOO_LONG'
    );

  }

  if (!isValidCategoryIcon(input.icon)) {

    throw new Error(
      'INVALID_CATEGORY_ICON'
    );

  }

  if (!isValidCategoryColor(input.color)) {

    throw new Error(
      'INVALID_CATEGORY_COLOR'
    );

  }

  return {
    type: input.type,
    name,
    icon: input.icon,
    color: input.color.toUpperCase()
  };

}

// ==========================================
// SORT CATEGORIES
// ==========================================

export function sortCategories(
  categories: readonly Category[],
  language: Language = 'el'
): Category[] {

  return [...categories].sort(
    (a, b) => {

      // Default categories first.

      if (
        a.isDefault !== b.isDefault
      ) {

        return a.isDefault
          ? -1
          : 1;

      }

      // Archived categories last.

      if (
        a.isArchived !== b.isArchived
      ) {

        return a.isArchived
          ? 1
          : -1;

      }

      return getCategoryLabel(
        a,
        language
      ).localeCompare(
        getCategoryLabel(
          b,
          language
        ),
        language === 'el'
          ? 'el-GR'
          : 'en-IE'
      );

    }
  );

}

// ==========================================
// CATEGORY GROUPS
// ==========================================

export interface CategoryGroups {
  expenses: Category[];
  incomes: Category[];
}

export function getCategoryGroups(
  customCategories:
    readonly CustomCategory[] = [],
  includeArchived = false
): CategoryGroups {

  return {

    expenses: mergeCategories(
      customCategories,
      'expense',
      includeArchived
    ),

    incomes: mergeCategories(
      customCategories,
      'income',
      includeArchived
    )

  };

}

// ==========================================
// SAVINGS GOAL ICONS
// ==========================================

export const SAVINGS_GOAL_ICONS = [
  'wallet-outline',
  'home-outline',
  'car-outline',
  'airplane-outline',
  'school-outline',
  'laptop-outline',
  'phone-portrait-outline',
  'gift-outline',
  'heart-outline',
  'fitness-outline',
  'football-outline',
  'trending-up-outline',
  'business-outline',
  'cash-outline',
  'briefcase-outline'
] as const;

// ==========================================
// SUGGESTED SAVINGS GOALS
// ==========================================

export const SAVINGS_GOAL_TEMPLATES = [

  {
    id: 'emergency',
    nameEl: 'Ταμείο έκτακτης ανάγκης',
    nameEn: 'Emergency Fund',
    icon: 'wallet-outline',
    color: '#36BC91'
  },

  {
    id: 'travel',
    nameEl: 'Ταξίδι',
    nameEn: 'Travel',
    icon: 'airplane-outline',
    color: '#4B9CF5'
  },

  {
    id: 'car',
    nameEl: 'Αυτοκίνητο',
    nameEn: 'Car',
    icon: 'car-outline',
    color: '#8B7CF6'
  },

  {
    id: 'house',
    nameEl: 'Σπίτι',
    nameEn: 'Home',
    icon: 'home-outline',
    color: '#F5A623'
  },

  {
    id: 'education',
    nameEl: 'Σπουδές',
    nameEn: 'Education',
    icon: 'school-outline',
    color: '#2CB8C5'
  },

  {
    id: 'technology',
    nameEl: 'Τεχνολογία',
    nameEn: 'Technology',
    icon: 'laptop-outline',
    color: '#6366F1'
  },

  {
    id: 'sports',
    nameEl: 'Αθλητισμός',
    nameEn: 'Sports',
    icon: 'football-outline',
    color: '#EC81CF'
  },

  {
    id: 'investment',
    nameEl: 'Επένδυση',
    nameEn: 'Investment',
    icon: 'trending-up-outline',
    color: '#16805E'
  }

] as const;