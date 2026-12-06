import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode
} from 'react';

import {
    Appearance,
    useColorScheme
} from 'react-native';

import { useTranslation } from 'react-i18next';

import { useAuth } from './AuthContext';

import {
    getUserPreferences,
    resetUserPreferences,
    updateUserPreferences
} from '../database/expensesdb';

import {
    DEFAULT_USER_PREFERENCES
} from '../types/finance';

import type {
    UserPreferences,
    UserPreferencesInput
} from '../types/finance';

import i18n, {
    setAppLanguage
} from '../locales/i18n';

// ==========================================
// TYPES
// ==========================================

type ThemeMode = UserPreferences['theme'];

type AppLanguage = UserPreferences['language'];

type CurrencyCode = UserPreferences['currency'];

type FirstDayOfWeek =
  UserPreferences['firstDayOfWeek'];

type ResolvedTheme = 'light' | 'dark';

interface ThemeColors {
  background: string;
  surface: string;
  card: string;
  text: string;
  muted: string;
  secondaryText: string;
  border: string;
  accent: string;
  accentSoft: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  success: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  input: string;
  track: string;
  overlay: string;
  navigation: string;
  white: string;
}

interface MoneyFormatOptions {
  hideAmount?: boolean;
  showSign?: boolean;
  compact?: boolean;
}

interface PreferencesContextType {
  preferences: UserPreferences | null;

  loading: boolean;
  saving: boolean;
  error: string | null;

  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  dark: boolean;
  colors: ThemeColors;

  language: AppLanguage;
  greek: boolean;
  locale: string;

  currency: CurrencyCode;
  currencySymbol: string;

  firstDayOfWeek: FirstDayOfWeek;

  budgetWarnings: boolean;
  budgetWarningPercentage: number;

  showBalance: boolean;
  showSavings: boolean;
  showBudget: boolean;

  setTheme: (
    value: ThemeMode
  ) => Promise<void>;

  setLanguage: (
    value: AppLanguage
  ) => Promise<void>;

  setCurrency: (
    value: CurrencyCode
  ) => Promise<void>;

  setFirstDayOfWeek: (
    value: FirstDayOfWeek
  ) => Promise<void>;

  setBudgetWarnings: (
    value: boolean
  ) => Promise<void>;

  setBudgetWarningPercentage: (
    value: number
  ) => Promise<void>;

  setShowBalance: (
    value: boolean
  ) => Promise<void>;

  setShowSavings: (
    value: boolean
  ) => Promise<void>;

  setShowBudget: (
    value: boolean
  ) => Promise<void>;

  toggleBalanceVisibility:
    () => Promise<void>;

  updatePreferences: (
    input: UserPreferencesInput
  ) => Promise<void>;

  reloadPreferences:
    () => Promise<void>;

  resetPreferences:
    () => Promise<void>;

  clearError:
    () => void;

  formatMoney: (
    amount: number,
    options?: MoneyFormatOptions
  ) => string;

  formatNumber: (
    value: number,
    decimals?: number
  ) => string;

  formatDate: (
    value: string | Date,
    options?: Intl.DateTimeFormatOptions
  ) => string;

  formatMonth: (
    year: number,
    month: number
  ) => string;

  formatPercentage: (
    value: number,
    decimals?: number
  ) => string;
}

interface PreferencesProviderProps {
  children: ReactNode;
}

// ==========================================
// LIGHT THEME
// ==========================================

export const LIGHT_COLORS: ThemeColors = {
  background: '#F5F7FB',

  surface: '#FFFFFF',

  card: '#FFFFFF',

  text: '#172238',

  muted: '#718096',

  secondaryText: '#64748B',

  border: '#E9EDF5',

  accent: '#557CF5',

  accentSoft: '#EDF2FF',

  income: '#159A72',

  incomeSoft: '#E7F8F1',

  expense: '#E45869',

  expenseSoft: '#FDECEF',

  success: '#159A72',

  warning: '#D99018',

  warningSoft: '#FFF5DF',

  danger: '#E45869',

  dangerSoft: '#FDECEF',

  input: '#F5F7FB',

  track: '#EDF1F7',

  overlay: 'rgba(15, 23, 42, 0.48)',

  navigation: '#FFFFFF',

  white: '#FFFFFF'
};

// ==========================================
// DARK THEME
// ==========================================

export const DARK_COLORS: ThemeColors = {
  background: '#0B1120',

  surface: '#111B2E',

  card: '#172237',

  text: '#F8FAFC',

  muted: '#94A3B8',

  secondaryText: '#A8B5C9',

  border: '#273449',

  accent: '#7796FF',

  accentSoft: '#25365D',

  income: '#36BC91',

  incomeSoft: '#153D36',

  expense: '#F07889',

  expenseSoft: '#422A39',

  success: '#36BC91',

  warning: '#F5A623',

  warningSoft: '#42351F',

  danger: '#F07889',

  dangerSoft: '#422A39',

  input: '#111B2E',

  track: '#263449',

  overlay: 'rgba(0, 0, 0, 0.65)',

  navigation: '#111B2E',

  white: '#FFFFFF'
};

// ==========================================
// AVAILABLE CURRENCIES
// ==========================================

export const SUPPORTED_CURRENCIES: {
  code: CurrencyCode;
  symbol: string;
  en: string;
  el: string;
}[] = [
  {
    code: 'EUR',
    symbol: '€',
    en: 'Euro',
    el: 'Ευρώ'
  },
  {
    code: 'USD',
    symbol: '$',
    en: 'US Dollar',
    el: 'Δολάριο ΗΠΑ'
  },
  {
    code: 'GBP',
    symbol: '£',
    en: 'British Pound',
    el: 'Λίρα Αγγλίας'
  },
  {
    code: 'CHF',
    symbol: 'CHF',
    en: 'Swiss Franc',
    el: 'Ελβετικό Φράγκο'
  },
  {
    code: 'CAD',
    symbol: 'CA$',
    en: 'Canadian Dollar',
    el: 'Δολάριο Καναδά'
  },
  {
    code: 'AUD',
    symbol: 'A$',
    en: 'Australian Dollar',
    el: 'Δολάριο Αυστραλίας'
  },
  {
    code: 'JPY',
    symbol: '¥',
    en: 'Japanese Yen',
    el: 'Ιαπωνικό Γεν'
  }
];

// ==========================================
// CONTEXT
// ==========================================

const PreferencesContext =
  createContext<
    PreferencesContextType | undefined
  >(undefined);

// ==========================================
// HELPERS
// ==========================================

function getErrorMessage(
  error: unknown
): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

function getLocalDate(
  value: string | Date
): Date | null {

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {

    const [year, month, day] =
      value.split('-').map(Number);

    const date = new Date(0);

    date.setFullYear(
      year,
      month - 1,
      day
    );

    date.setHours(12, 0, 0, 0);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

function validatePreferencesInput(
  input: UserPreferencesInput
): void {

  if (
    input.theme !== undefined &&
    !['light', 'dark', 'system']
      .includes(input.theme)
  ) {
    throw new Error('INVALID_THEME');
  }

  if (
    input.language !== undefined &&
    !['el', 'en'].includes(input.language)
  ) {
    throw new Error('INVALID_LANGUAGE');
  }

  if (
    input.currency !== undefined &&
    !SUPPORTED_CURRENCIES.some(
      item => item.code === input.currency
    )
  ) {
    throw new Error('INVALID_CURRENCY');
  }

  if (
    input.firstDayOfWeek !== undefined &&
    ![0, 1].includes(input.firstDayOfWeek)
  ) {
    throw new Error('INVALID_FIRST_DAY');
  }

  if (
    input.budgetWarningPercentage !==
      undefined
  ) {
    const value =
      input.budgetWarningPercentage;

    if (
      !Number.isFinite(value) ||
      value < 1 ||
      value > 100
    ) {
      throw new Error(
        'INVALID_WARNING_PERCENTAGE'
      );
    }
  }

  const booleanValues = [
    input.budgetWarnings,
    input.showBalance,
    input.showSavings,
    input.showBudget
  ];

  for (const value of booleanValues) {
    if (
      value !== undefined &&
      typeof value !== 'boolean'
    ) {
      throw new Error(
        'INVALID_PREFERENCE'
      );
    }
  }
}

// ==========================================
// PROVIDER
// ==========================================

export function PreferencesProvider({
  children
}: PreferencesProviderProps) {

  const {
    user,
    loading: authLoading
  } = useAuth();

  useTranslation();

  const systemTheme =
    useColorScheme();

  const [
    preferences,
    setPreferences
  ] = useState<UserPreferences | null>(
    null
  );

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const mountedRef =
    useRef(true);

  const userIdRef =
    useRef<number | null>(
      user?.id ?? null
    );

  const savingLock =
    useRef(false);

  const loadVersion =
    useRef(0);

  userIdRef.current =
    user?.id ?? null;

  // ========================================
  // MOUNT STATE
  // ========================================

  useEffect(() => {

    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      loadVersion.current++;
    };

  }, []);

  // ========================================
  // LOAD USER PREFERENCES
  // ========================================

  const reloadPreferences =
    useCallback(async (): Promise<void> => {

      const version =
        ++loadVersion.current;

      const expectedUserId =
        userIdRef.current;

      if (!expectedUserId) {
        setPreferences(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const stored =
          await getUserPreferences();

        if (
          !mountedRef.current ||
          loadVersion.current !== version ||
          userIdRef.current !==
            expectedUserId ||
          stored.userId !== expectedUserId
        ) {
          return;
        }

        setPreferences(stored);

        await setAppLanguage(
          stored.language
        );

      } catch (error) {

        if (
          mountedRef.current &&
          loadVersion.current === version &&
          userIdRef.current ===
            expectedUserId
        ) {
          setError(
            getErrorMessage(error)
          );
        }

        console.error(
          '[PREFERENCES] Load failed:',
          error
        );

      } finally {

        if (
          mountedRef.current &&
          loadVersion.current === version
        ) {
          setLoading(false);
        }
      }

    }, []);

  // ========================================
  // LOAD AFTER LOGIN
  // ========================================

  useEffect(() => {

    if (authLoading) {
      setLoading(true);
      return;
    }

    setPreferences(null);

    setError(null);

    if (!user?.id) {
      loadVersion.current++;
      setLoading(false);
      return;
    }

    void reloadPreferences();

    return () => {
      loadVersion.current++;
    };

  }, [
    user?.id,
    authLoading,
    reloadPreferences
  ]);

  // ========================================
  // ACTIVE PREFERENCES
  // ========================================

  const activePreferences =
    useMemo(() => {

      const current =
        preferences?.userId === user?.id
          ? preferences
          : null;

      return {
        ...DEFAULT_USER_PREFERENCES,
        ...current
      };

    }, [
      preferences,
      user?.id
    ]);

  // ========================================
  // LANGUAGE
  // ========================================

  const language: AppLanguage =
    preferences?.userId === user?.id &&
    preferences
      ? preferences.language
      : i18n.resolvedLanguage === 'en'
        ? 'en'
        : 'el';

  const greek =
    language === 'el';

  const locale =
    greek ? 'el-GR' : 'en-GB';

  // ========================================
  // THEME
  // ========================================

  const theme =
    activePreferences.theme;

  const resolvedTheme: ResolvedTheme =
    theme === 'system'
      ? systemTheme === 'dark'
        ? 'dark'
        : 'light'
      : theme;

  const dark =
    resolvedTheme === 'dark';

  const colors =
    dark
      ? DARK_COLORS
      : LIGHT_COLORS;

  // Apply theme to React Native screens.

  useEffect(() => {

    Appearance.setColorScheme(
      theme === 'system'
        ? 'unspecified'
        : theme
    );

    return () => {
      Appearance.setColorScheme(
        'unspecified'
      );
    };

  }, [theme]);

  // ========================================
  // WEB THEME
  // ========================================

  useEffect(() => {

    if (
      typeof document === 'undefined'
    ) {
      return;
    }

    document.documentElement.style
      .colorScheme = resolvedTheme;

    document.documentElement.style
      .backgroundColor = colors.background;

    if (document.body) {
      document.body.style.backgroundColor =
        colors.background;
    }

    document.documentElement.setAttribute(
      'data-theme',
      resolvedTheme
    );

    document.documentElement.lang =
      language;

    let meta =
      document.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"]'
      );

    if (!meta) {
      meta =
        document.createElement('meta');

      meta.name = 'theme-color';

      document.head.appendChild(meta);
    }

    meta.content =
      colors.background;

  }, [
    resolvedTheme,
    colors.background,
    language
  ]);

  // ========================================
  // UPDATE PREFERENCES
  // ========================================

  const updatePreferences =
    useCallback(
      async (
        input: UserPreferencesInput
      ): Promise<void> => {

        validatePreferencesInput(input);

        const expectedUserId =
          userIdRef.current;

        if (!expectedUserId) {
          throw new Error(
            'AUTHENTICATION_REQUIRED'
          );
        }

        if (savingLock.current) {
          throw new Error(
            'OPERATION_IN_PROGRESS'
          );
        }

        savingLock.current = true;

        setSaving(true);
        setError(null);

        loadVersion.current++;

        try {

          const updated =
            await updateUserPreferences(
              input
            );

          if (
            !mountedRef.current ||
            userIdRef.current !==
              expectedUserId ||
            updated.userId !==
              expectedUserId
          ) {
            return;
          }

          setPreferences(updated);

          if (
            input.language !== undefined
          ) {
            await setAppLanguage(
              updated.language
            );
          }

        } catch (error) {

          if (
            mountedRef.current &&
            userIdRef.current ===
              expectedUserId
          ) {
            setError(
              getErrorMessage(error)
            );
          }

          throw error;

        } finally {

          savingLock.current = false;

          if (mountedRef.current) {
            setSaving(false);
            setLoading(false);
          }
        }
      },
      []
    );

  // ========================================
  // THEME SETTER
  // ========================================

  const setTheme =
    useCallback(
      async (value: ThemeMode) => {

        await updatePreferences({
          theme: value
        });

      },
      [updatePreferences]
    );

  // ========================================
  // LANGUAGE SETTER
  // ========================================

  const setLanguage =
    useCallback(
      async (value: AppLanguage) => {

        if (
          value !== 'el' &&
          value !== 'en'
        ) {
          throw new Error(
            'INVALID_LANGUAGE'
          );
        }

        // Allow language selection
        // before signing in.

        if (!userIdRef.current) {
          await setAppLanguage(value);
          return;
        }

        await updatePreferences({
          language: value
        });

      },
      [updatePreferences]
    );

  // ========================================
  // CURRENCY SETTER
  // ========================================

  const setCurrency =
    useCallback(
      async (value: CurrencyCode) => {

        await updatePreferences({
          currency: value
        });

      },
      [updatePreferences]
    );

  // ========================================
  // FIRST DAY OF WEEK
  // ========================================

  const setFirstDayOfWeek =
    useCallback(
      async (
        value: FirstDayOfWeek
      ) => {

        await updatePreferences({
          firstDayOfWeek: value
        });

      },
      [updatePreferences]
    );

  // ========================================
  // BUDGET WARNINGS
  // ========================================

  const setBudgetWarnings =
    useCallback(
      async (value: boolean) => {

        await updatePreferences({
          budgetWarnings: value
        });

      },
      [updatePreferences]
    );

  const setBudgetWarningPercentage =
    useCallback(
      async (value: number) => {

        await updatePreferences({
          budgetWarningPercentage: value
        });

      },
      [updatePreferences]
    );

  // ========================================
  // DASHBOARD SETTINGS
  // ========================================

  const setShowBalance =
    useCallback(
      async (value: boolean) => {

        await updatePreferences({
          showBalance: value
        });

      },
      [updatePreferences]
    );

  const setShowSavings =
    useCallback(
      async (value: boolean) => {

        await updatePreferences({
          showSavings: value
        });

      },
      [updatePreferences]
    );

  const setShowBudget =
    useCallback(
      async (value: boolean) => {

        await updatePreferences({
          showBudget: value
        });

      },
      [updatePreferences]
    );

  const toggleBalanceVisibility =
    useCallback(async () => {

      await updatePreferences({
        showBalance:
          !activePreferences.showBalance
      });

    }, [
      activePreferences.showBalance,
      updatePreferences
    ]);

  // ========================================
  // RESET PREFERENCES
  // ========================================

  const resetPreferences =
    useCallback(async (): Promise<void> => {

      const expectedUserId =
        userIdRef.current;

      if (!expectedUserId) {
        throw new Error(
          'AUTHENTICATION_REQUIRED'
        );
      }

      if (savingLock.current) {
        throw new Error(
          'OPERATION_IN_PROGRESS'
        );
      }

      savingLock.current = true;

      setSaving(true);
      setError(null);

      loadVersion.current++;

      try {

        const defaults =
          await resetUserPreferences();

        if (
          !mountedRef.current ||
          userIdRef.current !==
            expectedUserId ||
          defaults.userId !==
            expectedUserId
        ) {
          return;
        }

        setPreferences(defaults);

        await setAppLanguage(
          defaults.language
        );

      } catch (error) {

        if (
          mountedRef.current &&
          userIdRef.current ===
            expectedUserId
        ) {
          setError(
            getErrorMessage(error)
          );
        }

        throw error;

      } finally {

        savingLock.current = false;

        if (mountedRef.current) {
          setSaving(false);
          setLoading(false);
        }
      }

    }, []);

  // ========================================
  // CLEAR ERROR
  // ========================================

  const clearError =
    useCallback(() => {

      setError(null);

    }, []);

  // ========================================
  // CURRENCY
  // ========================================

  const currency =
    activePreferences.currency;

  const currencySymbol =
    SUPPORTED_CURRENCIES.find(
      item => item.code === currency
    )?.symbol ?? currency;

  // ========================================
  // FORMAT MONEY
  // ========================================

  const formatMoney =
    useCallback(
      (
        amount: number,
        options: MoneyFormatOptions = {}
      ): string => {

        if (
          options.hideAmount === true
        ) {
          return `•••• ${currencySymbol}`;
        }

        if (!Number.isFinite(amount)) {
          return '—';
        }

        try {

          return new Intl.NumberFormat(
            locale,
            {
              style: 'currency',

              currency,

              minimumFractionDigits: 2,

              maximumFractionDigits: 2,

              notation:
                options.compact
                  ? 'compact'
                  : 'standard',

              signDisplay:
                options.showSign
                  ? 'exceptZero'
                  : 'auto'
            }
          ).format(amount);

        } catch {

          const sign =
            options.showSign &&
            amount > 0
              ? '+'
              : '';

          return (
            `${sign}${amount.toFixed(2)}` +
            ` ${currencySymbol}`
          );
        }
      },
      [
        locale,
        currency,
        currencySymbol
      ]
    );

  // ========================================
  // FORMAT NUMBER
  // ========================================

  const formatNumber =
    useCallback(
      (
        value: number,
        decimals = 2
      ): string => {

        if (!Number.isFinite(value)) {
          return '—';
        }

        const digits = Number.isFinite(decimals)
          ? Math.max(
              0,
              Math.min(
                6,
                Math.trunc(decimals)
              )
            )
          : 2;

        return new Intl.NumberFormat(
          locale,
          {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
          }
        ).format(value);

      },
      [locale]
    );

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate =
    useCallback(
      (
        value: string | Date,
        options?: Intl.DateTimeFormatOptions
      ): string => {

        const date =
          getLocalDate(value);

        if (!date) {
          return '—';
        }

        return new Intl.DateTimeFormat(
          locale,
          options ?? {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          }
        ).format(date);

      },
      [locale]
    );

  // ========================================
  // FORMAT MONTH
  // ========================================

  const formatMonth =
    useCallback(
      (
        year: number,
        month: number
      ): string => {

        if (
          !Number.isInteger(year) ||
          year < 1000 ||
          year > 9999 ||
          !Number.isInteger(month) ||
          month < 1 ||
          month > 12
        ) {
          return '—';
        }

        const date =
          new Date(
            year,
            month - 1,
            1
          );

        return new Intl.DateTimeFormat(
          locale,
          {
            month: 'long',
            year: 'numeric'
          }
        ).format(date);

      },
      [locale]
    );

  // ========================================
  // FORMAT PERCENTAGE
  // ========================================

  const formatPercentage =
    useCallback(
      (
        value: number,
        decimals = 1
      ): string => {

        if (!Number.isFinite(value)) {
          return '—';
        }

        const digits =
          Number.isFinite(decimals)
            ? Math.max(
                0,
                Math.min(
                  4,
                  Math.trunc(decimals)
                )
              )
            : 1;

        return new Intl.NumberFormat(
          locale,
          {
            style: 'percent',
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
          }
        ).format(value / 100);

      },
      [locale]
    );

  // ========================================
  // CONTEXT VALUE
  // ========================================

  const value =
    useMemo<PreferencesContextType>(
      () => ({

        preferences:
          preferences?.userId === user?.id
            ? preferences
            : null,

        loading,
        saving,
        error,

        theme,
        resolvedTheme,
        dark,
        colors,

        language,
        greek,
        locale,

        currency,
        currencySymbol,

        firstDayOfWeek:
          activePreferences.firstDayOfWeek,

        budgetWarnings:
          activePreferences.budgetWarnings,

        budgetWarningPercentage:
          activePreferences
            .budgetWarningPercentage,

        showBalance:
          activePreferences.showBalance,

        showSavings:
          activePreferences.showSavings,

        showBudget:
          activePreferences.showBudget,

        setTheme,
        setLanguage,
        setCurrency,
        setFirstDayOfWeek,

        setBudgetWarnings,
        setBudgetWarningPercentage,

        setShowBalance,
        setShowSavings,
        setShowBudget,

        toggleBalanceVisibility,

        updatePreferences,
        reloadPreferences,
        resetPreferences,
        clearError,

        formatMoney,
        formatNumber,
        formatDate,
        formatMonth,
        formatPercentage

      }),
      [
        preferences,
        user?.id,

        loading,
        saving,
        error,

        theme,
        resolvedTheme,
        dark,
        colors,

        language,
        greek,
        locale,

        currency,
        currencySymbol,

        activePreferences,

        setTheme,
        setLanguage,
        setCurrency,
        setFirstDayOfWeek,

        setBudgetWarnings,
        setBudgetWarningPercentage,

        setShowBalance,
        setShowSavings,
        setShowBudget,

        toggleBalanceVisibility,

        updatePreferences,
        reloadPreferences,
        resetPreferences,
        clearError,

        formatMoney,
        formatNumber,
        formatDate,
        formatMonth,
        formatPercentage
      ]
    );

  return (
    <PreferencesContext.Provider
      value={value}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

// ==========================================
// PREFERENCES HOOK
// ==========================================

export function usePreferences():
  PreferencesContextType {

  const context =
    useContext(PreferencesContext);

  if (!context) {
    throw new Error(
      'usePreferences must be used ' +
      'inside PreferencesProvider'
    );
  }

  return context;
}