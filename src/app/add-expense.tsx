import { Ionicons } from '@expo/vector-icons';

import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter
} from 'expo-router';

import {
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions
} from 'react-native';

import { useTranslation } from 'react-i18next';

import { usePreferences } from '../context/PreferencesContext';

import {
  addTransaction,
  createCategory,
  createRecurringTransaction,
  getCategories,
  getMonthlyBudgetOverview,
  initDatabase,
  processRecurringTransactions
} from '../database/expensesdb';

import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  DEFAULT_CATEGORY_COLOR,
  DEFAULT_CATEGORY_ICON,
  getCategoryLabel
} from '../constants/categories';

import {
  translateError,
  translateFrequency
} from '../locales/i18n';

import type {
  Category,
  CategoryId,
  RecurringFrequency,
  TransactionType
} from '../types/finance';

// ==========================================
// TYPES
// ==========================================

type IconName = keyof typeof Ionicons.glyphMap;

interface Notice {
  type: 'success' | 'error' | 'warning';
  title: string;
  message: string;
  saved?: boolean;
}

const FREQUENCIES: RecurringFrequency[] = [
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly'
];

// ==========================================
// HELPERS
// ==========================================

function getToday(): string {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    date.getDate()
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] =
    value.split('-').map(Number);

  if (year < 1900 || year > 9999) {
    return false;
  }

  const date = new Date(
    year,
    month - 1,
    day
  );

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function parseAmount(value: string): number {
  const normalized = value
    .trim()
    .replace(',', '.');

  if (
    !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/
      .test(normalized)
  ) {
    return NaN;
  }

  const amount = Number(normalized);

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(
      Math.round(amount * 100)
    )
  ) {
    return NaN;
  }

  return amount;
}

function safeIcon(value: string): IconName {
  return Object.prototype.hasOwnProperty.call(
    Ionicons.glyphMap,
    value
  )
    ? value as IconName
    : 'pricetag-outline';
}

// ==========================================
// MAIN SCREEN
// ==========================================

export default function AddExpenseScreen() {

  const router = useRouter();

  const params = useLocalSearchParams<{
    type?: string;
  }>();

  const { t } = useTranslation();

  const {
    colors,
    dark,
    greek,
    language,
    currencySymbol,
    budgetWarnings,
    formatMoney
  } = usePreferences();

  const { width } = useWindowDimensions();

  const initialType: TransactionType =
    params.type === 'income'
      ? 'income'
      : 'expense';

  // ========================================
  // STATE
  // ========================================

  const [type, setType] =
    useState<TransactionType>(initialType);

  const [amount, setAmount] =
    useState('');

  const [description, setDescription] =
    useState('');

  const [date, setDate] =
    useState(getToday());

  const [categories, setCategories] =
    useState<Category[]>([]);

  const [categoryId, setCategoryId] =
    useState<CategoryId | null>(null);

  const [loadingCategories, setLoadingCategories] =
    useState(true);

  const [categoryLoadFailed, setCategoryLoadFailed] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [notice, setNotice] =
    useState<Notice | null>(null);

  // Recurring transactions

  const [recurring, setRecurring] =
    useState(false);

  const [frequency, setFrequency] =
    useState<RecurringFrequency>('monthly');

  const [hasEndDate, setHasEndDate] =
    useState(false);

  const [endDate, setEndDate] =
    useState('');

  // Category creation

  const [categoryModal, setCategoryModal] =
    useState(false);

  const [newCategoryName, setNewCategoryName] =
    useState('');

  const [newCategoryIcon, setNewCategoryIcon] =
    useState<string>(DEFAULT_CATEGORY_ICON);

  const [newCategoryColor, setNewCategoryColor] =
    useState<string>(DEFAULT_CATEGORY_COLOR);

  const [categoryError, setCategoryError] =
    useState('');

  const [creatingCategory, setCreatingCategory] =
    useState(false);

  // Prevent duplicate operations

  const saveLock = useRef(false);

  const categoryLock = useRef(false);

  const categoryRequest = useRef(0);

  // ========================================
  // DERIVED VALUES
  // ========================================

  const isIncome =
    type === 'income';

  const transactionColor =
    isIncome
      ? colors.income
      : colors.expense;

  const transactionSoft =
    isIncome
      ? colors.incomeSoft
      : colors.expenseSoft;

  const categoryWidth =
    width >= 700
      ? '23.5%'
      : width >= 370
        ? '31.5%'
        : '48%';

  const selectedCategory =
    categories.find(
      item => item.id === categoryId
    );

  const amountValue =
    parseAmount(amount);

  // ========================================
  // LOAD CATEGORIES
  // ========================================

  const loadCategories = useCallback(
    async (
      requestedType: TransactionType,
      preferredId?: CategoryId
    ) => {

      const request =
        ++categoryRequest.current;

      setLoadingCategories(true);
      setCategoryLoadFailed(false);

      try {
        await initDatabase();

        const result =
          await getCategories(
            requestedType,
            false
          );

        if (
          request !== categoryRequest.current
        ) {
          return;
        }

        const activeCategories =
          result.filter(
            item =>
              item.type === requestedType &&
              !item.isArchived
          );

        setCategories(activeCategories);

        setCategoryId(previous => {

          if (
            preferredId &&
            activeCategories.some(
              item => item.id === preferredId
            )
          ) {
            return preferredId;
          }

          if (
            previous &&
            activeCategories.some(
              item => item.id === previous
            )
          ) {
            return previous;
          }

          return activeCategories[0]?.id ?? null;
        });

      } catch (error) {

        if (
          request !== categoryRequest.current
        ) {
          return;
        }

        console.error(
          '[ADD TRANSACTION] Categories:',
          error
        );

        setCategoryLoadFailed(true);
        setCategories([]);
        setCategoryId(null);

      } finally {

        if (
          request === categoryRequest.current
        ) {
          setLoadingCategories(false);
        }
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {

      void loadCategories(type);

      return () => {
        categoryRequest.current++;
      };

    }, [type, loadCategories])
  );

  useEffect(() => {

    if (
      params.type === 'income' ||
      params.type === 'expense'
    ) {
      setType(params.type);
    }

  }, [params.type]);

  // ========================================
  // CHANGE TRANSACTION TYPE
  // ========================================

  function changeType(
    value: TransactionType
  ) {

    if (
      saving ||
      creatingCategory ||
      value === type
    ) {
      return;
    }

    categoryRequest.current++;

    setCategories([]);
    setCategoryId(null);
    setLoadingCategories(true);
    setType(value);
  }

  // ========================================
  // NAVIGATION
  // ========================================

  function goBack() {

    if (
      saveLock.current ||
      categoryLock.current
    ) {
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  // ========================================
  // NOTICE HELPERS
  // ========================================

  function showError(
    message: string
  ) {

    setNotice({
      type: 'error',
      title: t('error'),
      message
    });
  }

  function resetForm() {

    setAmount('');
    setDescription('');
    setDate(getToday());

    setRecurring(false);
    setFrequency('monthly');

    setHasEndDate(false);
    setEndDate('');

    setNotice(null);
  }

  function closeNotice() {

    const wasSaved =
      notice?.saved === true;

    setNotice(null);

    if (wasSaved) {
      goBack();
    }
  }

  // ========================================
  // OPEN CATEGORY MODAL
  // ========================================

  function openCategoryModal() {

    if (saving || creatingCategory) {
      return;
    }

    setNewCategoryName('');

    setNewCategoryIcon(
      DEFAULT_CATEGORY_ICON
    );

    setNewCategoryColor(
      DEFAULT_CATEGORY_COLOR
    );

    setCategoryError('');

    setCategoryModal(true);
  }

  function closeCategoryModal() {

    if (categoryLock.current) {
      return;
    }

    setCategoryModal(false);
    setCategoryError('');
  }

  // ========================================
  // CREATE CATEGORY
  // ========================================

  async function handleCreateCategory() {

    if (categoryLock.current) {
      return;
    }

    const name =
      newCategoryName
        .trim()
        .replace(/\s+/g, ' ');

    if (name.length < 2) {

      setCategoryError(
        t('errors.CATEGORY_NAME_TOO_SHORT')
      );

      return;
    }

    if (name.length > 40) {

      setCategoryError(
        t('errors.CATEGORY_NAME_TOO_LONG')
      );

      return;
    }

    categoryLock.current = true;

    setCreatingCategory(true);
    setCategoryError('');

    try {

      const newId =
        await createCategory({
          type,
          name,
          icon: newCategoryIcon,
          color: newCategoryColor
        });

      setCategoryModal(false);

      await loadCategories(
        type,
        newId
      );

    } catch (error) {

      setCategoryError(
        translateError(error, 'saveError')
      );

      console.error(
        '[ADD TRANSACTION] Create category:',
        error
      );

    } finally {

      categoryLock.current = false;

      setCreatingCategory(false);
    }
  }

  // ========================================
  // BUDGET WARNINGS
  // ========================================

  async function getBudgetWarningMessage():
    Promise<string> {

    if (
      type !== 'expense' ||
      !budgetWarnings ||
      !categoryId
    ) {
      return '';
    }

    const [year, month] =
      date.split('-').map(Number);

    try {

      const overview =
        await getMonthlyBudgetOverview(
          year,
          month
        );

      const warnings: string[] = [];

      const monthly =
        overview.monthlyBudget;

      if (
        monthly &&
        monthly.status !== 'safe'
      ) {

        const label =
          t('budgets.monthlyBudget');

        if (monthly.exceeded) {

          warnings.push(
            `${label}: ` +
            t('budgets.exceededMessage', {
              amount: formatMoney(
                monthly.spent - monthly.limit
              )
            })
          );

        } else {

          warnings.push(
            `${label}: ` +
            t('budgets.warningMessage', {
              percentage:
                Math.round(monthly.percentage)
            })
          );
        }
      }

      const categoryBudget =
        overview.categoryBudgets.find(
          item =>
            item.categoryId === categoryId
        );

      if (
        categoryBudget &&
        categoryBudget.status !== 'safe'
      ) {

        const label =
          selectedCategory
            ? getCategoryLabel(
                selectedCategory,
                language
              )
            : categoryBudget.category;

        if (categoryBudget.exceeded) {

          warnings.push(
            `${label}: ` +
            t('budgets.exceededMessage', {
              amount: formatMoney(
                categoryBudget.spent -
                categoryBudget.limit
              )
            })
          );

        } else {

          warnings.push(
            `${label}: ` +
            t('budgets.warningMessage', {
              percentage:
                Math.round(
                  categoryBudget.percentage
                )
            })
          );
        }
      }

      return warnings.join('\n\n');

    } catch (error) {

      console.warn(
        '[ADD TRANSACTION] Budget check:',
        error
      );

      return '';
    }
  }

  // ========================================
  // SAVE TRANSACTION
  // ========================================

  async function handleSave() {

    if (
      saveLock.current ||
      categoryLock.current ||
      notice
    ) {
      return;
    }

    const value =
      parseAmount(amount);

    if (!Number.isFinite(value)) {

      showError(
        t('invalidAmount')
      );

      return;
    }

    if (
      !categoryId ||
      !selectedCategory ||
      selectedCategory.isArchived ||
      selectedCategory.type !== type
    ) {

      showError(
        t('selectCategory')
      );

      return;
    }

    if (!isValidDate(date)) {

      showError(
        t('invalidDate')
      );

      return;
    }

    if (
      recurring &&
      hasEndDate
    ) {

      if (
        !isValidDate(endDate) ||
        endDate < date
      ) {

        showError(
          t('errors.INVALID_DATE_RANGE')
        );

        return;
      }
    }

    saveLock.current = true;

    setSaving(true);

    let committed = false;

    try {

      await initDatabase();

      if (recurring) {

        // The recurring rule creates its own
        // occurrences. Do not insert a separate
        // transaction here.

        await createRecurringTransaction({
          type,
          amount: value,
          categoryId,
          description: description.trim(),
          frequency,
          startDate: date,
          endDate:
            hasEndDate
              ? endDate
              : null
        });

        committed = true;

        try {

          const result =
            await processRecurringTransactions(
              getToday()
            );

          if (result.failed > 0) {

            setNotice({
              type: 'warning',
              title: t('warning'),
              message:
                t('recurring.created') +
                '\n\n' +
                t('recurring.processingFailed'),
              saved: true
            });

            return;
          }

        } catch (error) {

          console.error(
            '[ADD TRANSACTION] Recurring processing:',
            error
          );

          setNotice({
            type: 'warning',
            title: t('warning'),
            message:
              t('recurring.created') +
              '\n\n' +
              t('recurring.processingFailed'),
            saved: true
          });

          return;
        }

      } else {

        await addTransaction({
          type,
          amount: value,
          categoryId,
          description: description.trim(),
          date
        });

        committed = true;
      }

      const budgetMessage =
        await getBudgetWarningMessage();

      const signedAmount =
        formatMoney(
          type === 'income'
            ? value
            : -value,
          { showSign: true }
        );

      const categoryLabel =
        getCategoryLabel(
          selectedCategory,
          language
        );

      const message =
        (
          recurring
            ? t('recurring.created')
            : t('transactionSaved')
        ) +
        '\n\n' +
        signedAmount +
        ' · ' +
        categoryLabel;

      setNotice({
        type:
          budgetMessage
            ? 'warning'
            : 'success',

        title:
          budgetMessage
            ? t('warning')
            : t('success'),

        message:
          budgetMessage
            ? `${message}\n\n${budgetMessage}`
            : message,

        saved: true
      });

    } catch (error) {

      console.error(
        '[ADD TRANSACTION] Save:',
        error
      );

      if (committed) {

        setNotice({
          type: 'warning',
          title: t('warning'),
          message:
            t('saved') +
            '\n\n' +
            t('loadError'),
          saved: true
        });

      } else {

        showError(
          translateError(
            error,
            'saveError'
          )
        );
      }

    } finally {

      saveLock.current = false;

      setSaving(false);
    }
  }

  // ========================================
  // RENDER
  // ========================================

  return (
    <KeyboardAvoidingView
      style={[
        styles.container,
        {
          backgroundColor:
            colors.background
        }
      ]}
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : undefined
      }
    >

      <Stack.Screen
        options={{
          headerShown: false
        }}
      />

      <StatusBar
        barStyle={
          dark
            ? 'light-content'
            : 'dark-content'
        }
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={
          styles.scrollContent
        }
      >

        <View style={styles.content}>

          {/* HEADER */}

          <View style={styles.header}>

            <Pressable
              onPress={goBack}
              disabled={saving}
              accessibilityLabel={t('back')}
              style={[
                styles.backButton,
                {
                  backgroundColor:
                    colors.card
                }
              ]}
            >
              <Ionicons
                name="arrow-back"
                size={23}
                color={colors.text}
              />
            </Pressable>

            <View style={styles.headerText}>

              <Text
                style={[
                  styles.title,
                  { color: colors.text }
                ]}
              >
                {t('addTransaction')}
              </Text>

              <Text
                style={[
                  styles.subtitle,
                  { color: colors.muted }
                ]}
              >
                {
                  greek
                    ? 'Καταχώρησε τα έσοδα και τα έξοδά σου.'
                    : 'Record your income and expenses.'
                }
              </Text>

            </View>

            <View
              style={[
                styles.headerIcon,
                {
                  backgroundColor:
                    colors.accentSoft
                }
              ]}
            >
              <Ionicons
                name="wallet-outline"
                size={25}
                color={colors.accent}
              />
            </View>

          </View>

          {/* TRANSACTION TYPE */}

          <View
            style={[
              styles.typeSelector,
              {
                backgroundColor:
                  colors.card
              }
            ]}
          >

            {(
              [
                'expense',
                'income'
              ] as TransactionType[]
            ).map(item => {

              const active =
                item === type;

              const color =
                item === 'income'
                  ? colors.income
                  : colors.expense;

              const soft =
                item === 'income'
                  ? colors.incomeSoft
                  : colors.expenseSoft;

              return (
                <Pressable
                  key={item}
                  disabled={saving}
                  onPress={() =>
                    changeType(item)
                  }
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: active
                  }}
                  style={[
                    styles.typeButton,
                    {
                      backgroundColor:
                        active
                          ? soft
                          : 'transparent',

                      borderColor:
                        active
                          ? color
                          : 'transparent'
                    }
                  ]}
                >

                  <Ionicons
                    name={
                      item === 'income'
                        ? 'arrow-down-circle-outline'
                        : 'arrow-up-circle-outline'
                    }
                    size={25}
                    color={
                      active
                        ? color
                        : colors.muted
                    }
                  />

                  <Text
                    style={[
                      styles.typeText,
                      {
                        color:
                          active
                            ? color
                            : colors.muted
                      }
                    ]}
                  >
                    {t(item)}
                  </Text>

                </Pressable>
              );
            })}

          </View>

          {/* AMOUNT */}

          <View
            style={[
              styles.amountCard,
              {
                backgroundColor:
                  transactionSoft,

                borderColor:
                  transactionColor
              }
            ]}
          >

            <Text
              style={[
                styles.amountLabel,
                { color: transactionColor }
              ]}
            >
              {
                isIncome
                  ? t('addIncome')
                  : t('addExpense')
              }
            </Text>

            <View style={styles.amountRow}>

              <Text
                style={[
                  styles.currency,
                  { color: transactionColor }
                ]}
              >
                {currencySymbol}
              </Text>

              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={
                  colors.muted
                }
                keyboardType="decimal-pad"
                editable={!saving}
                maxLength={18}
                selectTextOnFocus
                accessibilityLabel={t('amount')}
                style={[
                  styles.amountInput,
                  { color: colors.text }
                ]}
              />

            </View>

            <Text
              style={[
                styles.amountHint,
                { color: colors.muted }
              ]}
            >
              {
                Number.isFinite(amountValue)
                  ? formatMoney(
                      isIncome
                        ? amountValue
                        : -amountValue,
                      { showSign: true }
                    )
                  : t('enterAmount')
              }
            </Text>

          </View>

          {/* CATEGORIES */}

          <View style={styles.sectionHeader}>

            <Text
              style={[
                styles.sectionTitle,
                { color: colors.text }
              ]}
            >
              {t('category')}
            </Text>

            <Pressable
              onPress={openCategoryModal}
              disabled={saving}
              style={styles.inlineButton}
            >

              <Ionicons
                name="add-circle-outline"
                size={20}
                color={colors.accent}
              />

              <Text
                style={[
                  styles.inlineButtonText,
                  { color: colors.accent }
                ]}
              >
                {t('categoryManagement.newCategory')}
              </Text>

            </Pressable>

          </View>

          {loadingCategories ? (

            <View style={styles.loadingArea}>

              <ActivityIndicator
                color={colors.accent}
              />

              <Text
                style={{
                  color: colors.muted
                }}
              >
                {t('loading')}
              </Text>

            </View>

          ) : categoryLoadFailed ? (

            <Pressable
              onPress={() =>
                loadCategories(type)
              }
              style={[
                styles.card,
                {
                  backgroundColor:
                    colors.card
                }
              ]}
            >

              <Text
                style={{
                  color: colors.danger
                }}
              >
                {t('loadError')}
              </Text>

              <Text
                style={{
                  color: colors.accent,
                  marginTop: 10
                }}
              >
                {t('retry')}
              </Text>

            </Pressable>

          ) : (

            <View style={styles.categoryGrid}>

              {categories.map(item => {

                const active =
                  categoryId === item.id;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      setCategoryId(item.id)
                    }
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: active
                    }}
                    style={[
                      styles.categoryCard,
                      {
                        width: categoryWidth,

                        backgroundColor:
                          active
                            ? colors.accentSoft
                            : colors.card,

                        borderColor:
                          active
                            ? colors.accent
                            : colors.border
                      }
                    ]}
                  >

                    {active ? (
                      <View
                        style={[
                          styles.selectedMark,
                          {
                            backgroundColor:
                              colors.accent
                          }
                        ]}
                      >
                        <Ionicons
                          name="checkmark"
                          size={12}
                          color="#FFFFFF"
                        />
                      </View>
                    ) : null}

                    <View
                      style={[
                        styles.categoryIcon,
                        {
                          backgroundColor:
                            `${item.color}22`
                        }
                      ]}
                    >

                      <Ionicons
                        name={safeIcon(item.icon)}
                        size={25}
                        color={item.color}
                      />

                    </View>

                    <Text
                      numberOfLines={2}
                      style={[
                        styles.categoryName,
                        { color: colors.text }
                      ]}
                    >
                      {
                        getCategoryLabel(
                          item,
                          language
                        )
                      }
                    </Text>

                  </Pressable>
                );
              })}

              {/* NEW CATEGORY */}

              <Pressable
                onPress={openCategoryModal}
                disabled={saving}
                style={[
                  styles.categoryCard,
                  {
                    width: categoryWidth,

                    backgroundColor:
                      colors.card,

                    borderColor:
                      colors.accent,

                    borderStyle: 'dashed'
                  }
                ]}
              >

                <View
                  style={[
                    styles.categoryIcon,
                    {
                      backgroundColor:
                        colors.accentSoft
                    }
                  ]}
                >
                  <Ionicons
                    name="add"
                    size={28}
                    color={colors.accent}
                  />
                </View>

                <Text
                  style={[
                    styles.categoryName,
                    { color: colors.accent }
                  ]}
                >
                  {t('categoryManagement.newCategory')}
                </Text>

              </Pressable>

            </View>

          )}

          {/* TRANSACTION DETAILS */}

          <Text
            style={[
              styles.sectionTitle,
              { color: colors.text }
            ]}
          >
            {t('details')}
          </Text>

          <View
            style={[
              styles.card,
              {
                backgroundColor:
                  colors.card
              }
            ]}
          >

            <Text
              style={[
                styles.fieldLabel,
                { color: colors.text }
              ]}
            >
              {t('date')}
            </Text>

            <View style={styles.dateRow}>

              <View
                style={[
                  styles.dateInputWrapper,
                  {
                    backgroundColor:
                      colors.input,

                    borderColor:
                      colors.border
                  }
                ]}
              >

                <Ionicons
                  name="calendar-outline"
                  size={20}
                  color={colors.accent}
                />

                <TextInput
                  value={date}
                  onChangeText={setDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={
                    colors.muted
                  }
                  editable={!saving}
                  maxLength={10}
                  autoCorrect={false}
                  autoCapitalize="none"
                  accessibilityLabel={t('date')}
                  style={[
                    styles.dateInput,
                    { color: colors.text }
                  ]}
                />

              </View>

              <Pressable
                onPress={() =>
                  setDate(getToday())
                }
                disabled={saving}
                style={[
                  styles.todayButton,
                  {
                    backgroundColor:
                      colors.accentSoft
                  }
                ]}
              >

                <Text
                  style={[
                    styles.todayText,
                    { color: colors.accent }
                  ]}
                >
                  {t('today')}
                </Text>

              </Pressable>

            </View>

            <Text
              style={[
                styles.fieldHint,
                { color: colors.muted }
              ]}
            >
              {t('dateHint')}
            </Text>

            <Text
              style={[
                styles.fieldLabel,
                {
                  color: colors.text,
                  marginTop: 22
                }
              ]}
            >
              {t('notes')}
            </Text>

            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={t('descriptionHint')}
              placeholderTextColor={
                colors.muted
              }
              editable={!saving}
              multiline
              maxLength={1000}
              textAlignVertical="top"
              accessibilityLabel={t('notes')}
              style={[
                styles.descriptionInput,
                {
                  backgroundColor:
                    colors.input,

                  borderColor:
                    colors.border,

                  color:
                    colors.text
                }
              ]}
            />

            <Text
              style={[
                styles.characterCount,
                { color: colors.muted }
              ]}
            >
              {`${description.length}/1000`}
            </Text>

          </View>

          {/* RECURRING TRANSACTIONS */}

          <Text
            style={[
              styles.sectionTitle,
              { color: colors.text }
            ]}
          >
            {t('recurring.title')}
          </Text>

          <View
            style={[
              styles.card,
              {
                backgroundColor:
                  colors.card
              }
            ]}
          >

            <View style={styles.switchRow}>

              <View
                style={[
                  styles.smallIcon,
                  {
                    backgroundColor:
                      colors.accentSoft
                  }
                ]}
              >
                <Ionicons
                  name="repeat-outline"
                  size={24}
                  color={colors.accent}
                />
              </View>

              <View style={styles.flex}>

                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      color: colors.text,
                      marginBottom: 4
                    }
                  ]}
                >
                  {
                    greek
                      ? 'Επανάληψη συναλλαγής'
                      : 'Repeat transaction'
                  }
                </Text>

                <Text
                  style={[
                    styles.fieldHint,
                    { color: colors.muted }
                  ]}
                >
                  {
                    greek
                      ? 'Για μισθούς, συνδρομές και τακτικές πληρωμές.'
                      : 'For salaries, subscriptions and regular payments.'
                  }
                </Text>

              </View>

              <Switch
                value={recurring}
                onValueChange={setRecurring}
                disabled={saving}
                trackColor={{
                  false: colors.track,
                  true: colors.accent
                }}
                thumbColor="#FFFFFF"
              />

            </View>

            {recurring ? (

              <View
                style={[
                  styles.recurringOptions,
                  {
                    borderTopColor:
                      colors.border
                  }
                ]}
              >

                <Text
                  style={[
                    styles.fieldLabel,
                    { color: colors.text }
                  ]}
                >
                  {t('recurring.frequency')}
                </Text>

                <View style={styles.frequencyGrid}>

                  {FREQUENCIES.map(item => {

                    const active =
                      frequency === item;

                    return (
                      <Pressable
                        key={item}
                        onPress={() =>
                          setFrequency(item)
                        }
                        disabled={saving}
                        style={[
                          styles.frequencyButton,
                          {
                            backgroundColor:
                              active
                                ? colors.accentSoft
                                : colors.input,

                            borderColor:
                              active
                                ? colors.accent
                                : colors.border
                          }
                        ]}
                      >

                        <Text
                          style={[
                            styles.frequencyText,
                            {
                              color:
                                active
                                  ? colors.accent
                                  : colors.text
                            }
                          ]}
                        >
                          {translateFrequency(item)}
                        </Text>

                      </Pressable>
                    );
                  })}

                </View>

                <View
                  style={[
                    styles.switchRow,
                    { marginTop: 20 }
                  ]}
                >

                  <Text
                    style={[
                      styles.flex,
                      styles.fieldLabel,
                      {
                        color: colors.text,
                        marginBottom: 0
                      }
                    ]}
                  >
                    {t('recurring.endDate')}
                  </Text>

                  <Switch
                    value={hasEndDate}
                    onValueChange={value => {

                      setHasEndDate(value);

                      if (
                        value &&
                        !endDate
                      ) {
                        setEndDate(date);
                      }
                    }}
                    disabled={saving}
                    trackColor={{
                      false: colors.track,
                      true: colors.accent
                    }}
                    thumbColor="#FFFFFF"
                  />

                </View>

                {hasEndDate ? (

                  <TextInput
                    value={endDate}
                    onChangeText={setEndDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={
                      colors.muted
                    }
                    maxLength={10}
                    editable={!saving}
                    style={[
                      styles.standardInput,
                      {
                        marginTop: 12,

                        backgroundColor:
                          colors.input,

                        borderColor:
                          colors.border,

                        color:
                          colors.text
                      }
                    ]}
                  />

                ) : null}

                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor:
                        colors.accentSoft
                    }
                  ]}
                >

                  <Ionicons
                    name="information-circle-outline"
                    size={21}
                    color={colors.accent}
                  />

                  <Text
                    style={[
                      styles.infoText,
                      { color: colors.text }
                    ]}
                  >
                    {t('recurring.automaticHint')}
                  </Text>

                </View>

              </View>

            ) : null}

          </View>

          {/* SAVE BUTTON */}

          <Pressable
            onPress={handleSave}
            disabled={
              saving ||
              loadingCategories ||
              categoryLoadFailed ||
              creatingCategory
            }
            style={[
              styles.saveButton,
              {
                backgroundColor:
                  transactionColor,

                opacity:
                  saving ||
                  loadingCategories ||
                  categoryLoadFailed
                    ? 0.6
                    : 1
              }
            ]}
          >

            {saving ? (

              <ActivityIndicator
                color="#FFFFFF"
              />

            ) : (

              <Ionicons
                name={
                  recurring
                    ? 'repeat-outline'
                    : 'checkmark-circle-outline'
                }
                size={24}
                color="#FFFFFF"
              />

            )}

            <Text style={styles.saveButtonText}>
              {
                saving
                  ? t('saving')
                  : recurring
                    ? t('recurring.newRecurring')
                    : t('save')
              }
            </Text>

          </Pressable>

          <Pressable
            onPress={goBack}
            disabled={saving}
            style={styles.cancelButton}
          >

            <Text
              style={[
                styles.cancelText,
                { color: colors.muted }
              ]}
            >
              {t('cancel')}
            </Text>

          </Pressable>

          <Text
            style={[
              styles.footer,
              { color: colors.muted }
            ]}
          >
            Expenses Calculator · Made by Silia
          </Text>

        </View>

      </ScrollView>

      {/* ================================== */}
      {/* CREATE CATEGORY MODAL              */}
      {/* ================================== */}

      <Modal
        visible={categoryModal}
        transparent
        animationType="fade"
        onRequestClose={closeCategoryModal}
      >

        <KeyboardAvoidingView
          behavior={
            Platform.OS === 'ios'
              ? 'padding'
              : undefined
          }
          style={[
            styles.modalOverlay,
            {
              backgroundColor:
                colors.overlay
            }
          ]}
        >

          <View
            style={[
              styles.categoryModal,
              {
                backgroundColor:
                  colors.card,

                borderColor:
                  colors.border
              }
            ]}
          >

            <View style={styles.modalHeader}>

              <View style={styles.flex}>

                <Text
                  style={[
                    styles.modalTitle,
                    { color: colors.text }
                  ]}
                >
                  {t('categoryManagement.newCategory')}
                </Text>

                <Text
                  style={[
                    styles.fieldHint,
                    { color: colors.muted }
                  ]}
                >
                  {
                    type === 'income'
                      ? t('categoryManagement.incomeCategories')
                      : t('categoryManagement.expenseCategories')
                  }
                </Text>

              </View>

              <Pressable
                onPress={closeCategoryModal}
                disabled={creatingCategory}
                accessibilityLabel={t('close')}
              >

                <Ionicons
                  name="close"
                  size={26}
                  color={colors.muted}
                />

              </Pressable>

            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingBottom: 10
              }}
            >

              {/* CATEGORY PREVIEW */}

              <View
                style={[
                  styles.categoryPreview,
                  {
                    backgroundColor:
                      colors.input
                  }
                ]}
              >

                <View
                  style={[
                    styles.previewIcon,
                    {
                      backgroundColor:
                        `${newCategoryColor}22`
                    }
                  ]}
                >

                  <Ionicons
                    name={
                      safeIcon(newCategoryIcon)
                    }
                    size={34}
                    color={newCategoryColor}
                  />

                </View>

                <Text
                  style={[
                    styles.previewName,
                    { color: colors.text }
                  ]}
                >
                  {
                    newCategoryName.trim() ||
                    t('categoryManagement.preview')
                  }
                </Text>

              </View>

              {/* CATEGORY NAME */}

              <Text
                style={[
                  styles.fieldLabel,
                  { color: colors.text }
                ]}
              >
                {t('categoryManagement.categoryName')}
              </Text>

              <TextInput
                value={newCategoryName}
                onChangeText={value => {

                  setNewCategoryName(value);
                  setCategoryError('');

                }}
                placeholder={
                  t('categoryManagement.nameHint')
                }
                placeholderTextColor={
                  colors.muted
                }
                editable={!creatingCategory}
                maxLength={40}
                style={[
                  styles.standardInput,
                  {
                    backgroundColor:
                      colors.input,

                    borderColor:
                      colors.border,

                    color:
                      colors.text
                  }
                ]}
              />

              {/* COLOR PICKER */}

              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: colors.text,
                    marginTop: 22
                  }
                ]}
              >
                {t('categoryManagement.selectColor')}
              </Text>

              <View style={styles.colorGrid}>

                {CATEGORY_COLORS.map(color => (

                  <Pressable
                    key={color}
                    onPress={() =>
                      setNewCategoryColor(color)
                    }
                    disabled={creatingCategory}
                    accessibilityLabel={color}
                    accessibilityState={{
                      selected:
                        color === newCategoryColor
                    }}
                    style={[
                      styles.colorOption,
                      {
                        backgroundColor:
                          color,

                        borderColor:
                          color === newCategoryColor
                            ? colors.text
                            : 'transparent'
                      }
                    ]}
                  >

                    {color === newCategoryColor ? (

                      <Ionicons
                        name="checkmark"
                        size={22}
                        color="#FFFFFF"
                      />

                    ) : null}

                  </Pressable>

                ))}

              </View>

              {/* ICON PICKER */}

              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: colors.text,
                    marginTop: 22
                  }
                ]}
              >
                {t('categoryManagement.selectIcon')}
              </Text>

              <View style={styles.iconGrid}>

                {CATEGORY_ICONS.map(icon => {

                  const active =
                    icon === newCategoryIcon;

                  return (
                    <Pressable
                      key={icon}
                      onPress={() =>
                        setNewCategoryIcon(icon)
                      }
                      disabled={creatingCategory}
                      accessibilityLabel={icon}
                      accessibilityState={{
                        selected: active
                      }}
                      style={[
                        styles.iconOption,
                        {
                          backgroundColor:
                            active
                              ? `${newCategoryColor}22`
                              : colors.input,

                          borderColor:
                            active
                              ? newCategoryColor
                              : colors.border
                        }
                      ]}
                    >

                      <Ionicons
                        name={safeIcon(icon)}
                        size={24}
                        color={
                          active
                            ? newCategoryColor
                            : colors.muted
                        }
                      />

                    </Pressable>
                  );
                })}

              </View>

              {categoryError ? (

                <View
                  style={[
                    styles.errorBox,
                    {
                      backgroundColor:
                        colors.dangerSoft
                    }
                  ]}
                >

                  <Text
                    style={{
                      color: colors.danger,
                      lineHeight: 21
                    }}
                  >
                    {categoryError}
                  </Text>

                </View>

              ) : null}

            </ScrollView>

            <Pressable
              onPress={handleCreateCategory}
              disabled={creatingCategory}
              style={[
                styles.modalPrimaryButton,
                {
                  backgroundColor:
                    colors.accent,

                  opacity:
                    creatingCategory
                      ? 0.6
                      : 1
                }
              ]}
            >

              {creatingCategory ? (

                <ActivityIndicator
                  color="#FFFFFF"
                />

              ) : (

                <Ionicons
                  name="add-circle-outline"
                  size={22}
                  color="#FFFFFF"
                />

              )}

              <Text style={styles.saveButtonText}>
                {
                  creatingCategory
                    ? t('saving')
                    : t('create')
                }
              </Text>

            </Pressable>

          </View>

        </KeyboardAvoidingView>

      </Modal>

      {/* ================================== */}
      {/* SUCCESS / ERROR / WARNING MODAL    */}
      {/* ================================== */}

      <Modal
        visible={notice !== null}
        transparent
        animationType="fade"
        onRequestClose={closeNotice}
      >

        <View
          style={[
            styles.modalOverlay,
            {
              backgroundColor:
                colors.overlay
            }
          ]}
        >

          {notice ? (

            <View
              style={[
                styles.noticeModal,
                {
                  backgroundColor:
                    colors.card,

                  borderColor:
                    colors.border
                }
              ]}
            >

              <View
                style={[
                  styles.noticeIcon,
                  {
                    backgroundColor:
                      notice.type === 'success'
                        ? colors.incomeSoft
                        : notice.type === 'warning'
                          ? colors.warningSoft
                          : colors.dangerSoft
                  }
                ]}
              >

                <Ionicons
                  name={
                    notice.type === 'success'
                      ? 'checkmark-circle-outline'
                      : notice.type === 'warning'
                        ? 'warning-outline'
                        : 'alert-circle-outline'
                  }
                  size={42}
                  color={
                    notice.type === 'success'
                      ? colors.success
                      : notice.type === 'warning'
                        ? colors.warning
                        : colors.danger
                  }
                />

              </View>

              <Text
                style={[
                  styles.noticeTitle,
                  { color: colors.text }
                ]}
              >
                {notice.title}
              </Text>

              <Text
                style={[
                  styles.noticeMessage,
                  { color: colors.muted }
                ]}
              >
                {notice.message}
              </Text>

              <Pressable
                onPress={closeNotice}
                style={[
                  styles.modalPrimaryButton,
                  {
                    backgroundColor:
                      colors.accent
                  }
                ]}
              >

                <Text style={styles.saveButtonText}>
                  {
                    notice.saved
                      ? t('done')
                      : 'OK'
                  }
                </Text>

              </Pressable>

              {notice.saved ? (

                <Pressable
                  onPress={resetForm}
                  style={[
                    styles.secondaryButton,
                    {
                      borderColor:
                        colors.border
                    }
                  ]}
                >

                  <Ionicons
                    name="add"
                    size={21}
                    color={colors.accent}
                  />

                  <Text
                    style={[
                      styles.secondaryButtonText,
                      { color: colors.accent }
                    ]}
                  >
                    {t('addAnother')}
                  </Text>

                </Pressable>

              ) : null}

            </View>

          ) : null}

        </View>

      </Modal>

    </KeyboardAvoidingView>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({

  container: {
    flex: 1
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 45,
    paddingBottom: 35
  },

  content: {
    width: '100%',
    maxWidth: 850,
    alignSelf: 'center'
  },

  flex: {
    flex: 1
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 28
  },

  backButton: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center'
  },

  headerText: {
    flex: 1
  },

  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },

  title: {
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: -0.5
  },

  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5
  },

  typeSelector: {
    flexDirection: 'row',
    borderRadius: 20,
    padding: 6,
    gap: 6,
    marginBottom: 20
  },

  typeButton: {
    flex: 1,
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 15
  },

  typeText: {
    fontSize: 16,
    fontWeight: '700'
  },

  amountCard: {
    borderRadius: 25,
    borderWidth: 1,
    padding: 25,
    alignItems: 'center',
    marginBottom: 30
  },

  amountLabel: {
    fontSize: 15,
    fontWeight: '600'
  },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    marginVertical: 15
  },

  currency: {
    fontSize: 30,
    fontWeight: '600'
  },

  amountInput: {
    flexShrink: 1,
    minWidth: 100,
    maxWidth: '80%',
    fontSize: 42,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 5
  },

  amountHint: {
    fontSize: 13,
    textAlign: 'center'
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12
  },

  inlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 12
  },

  inlineButtonText: {
    fontSize: 13,
    fontWeight: '600'
  },

  loadingArea: {
    minHeight: 130,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 20
  },

  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 28
  },

  categoryCard: {
    minHeight: 115,
    borderWidth: 1,
    borderRadius: 17,
    paddingHorizontal: 8,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative'
  },

  categoryIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },

  categoryName: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17
  },

  selectedMark: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center'
  },

  card: {
    borderRadius: 22,
    padding: 18,
    marginBottom: 26
  },

  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10
  },

  fieldHint: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5
  },

  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },

  dateInputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 13,
    minHeight: 52
  },

  dateInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    paddingVertical: 14
  },

  todayButton: {
    minHeight: 52,
    paddingHorizontal: 15,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center'
  },

  todayText: {
    fontSize: 13,
    fontWeight: '600'
  },

  descriptionInput: {
    minHeight: 105,
    borderWidth: 1,
    borderRadius: 15,
    padding: 15,
    fontSize: 15,
    lineHeight: 22
  },

  characterCount: {
    fontSize: 11,
    textAlign: 'right',
    marginTop: 7
  },

  standardInput: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 15
  },

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },

  smallIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center'
  },

  recurringOptions: {
    borderTopWidth: 1,
    marginTop: 20,
    paddingTop: 20
  },

  frequencyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },

  frequencyButton: {
    flexGrow: 1,
    minWidth: '30%',
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },

  frequencyText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center'
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 13,
    padding: 13,
    marginTop: 18
  },

  infoText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 19
  },

  saveButton: {
    minHeight: 58,
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },

  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700'
  },

  cancelButton: {
    paddingVertical: 18,
    alignItems: 'center'
  },

  cancelText: {
    fontSize: 14,
    fontWeight: '500'
  },

  footer: {
    textAlign: 'center',
    fontSize: 11,
    marginTop: 12,
    opacity: 0.8
  },

  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18
  },

  categoryModal: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderWidth: 1,
    borderRadius: 25,
    padding: 22
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20
  },

  modalTitle: {
    fontSize: 21,
    fontWeight: '700'
  },

  categoryPreview: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    padding: 20,
    marginBottom: 20
  },

  previewIcon: {
    width: 65,
    height: 65,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },

  previewName: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center'
  },

  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },

  colorOption: {
    width: 39,
    height: 39,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center'
  },

  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },

  iconOption: {
    width: 45,
    height: 45,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },

  errorBox: {
    padding: 13,
    borderRadius: 12,
    marginTop: 18
  },

  modalPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 14,
    gap: 9,
    marginTop: 18
  },

  noticeModal: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 25,
    padding: 25,
    alignItems: 'center'
  },

  noticeIcon: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18
  },

  noticeTitle: {
    fontSize: 23,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12
  },

  noticeMessage: {
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center'
  },

  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 13,
    marginTop: 10,
    alignSelf: 'stretch'
  },

  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '600'
  }

});