import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { deleteBudget, deleteCategoryBudget, getCategories, getMonthlyBudgetOverview, saveBudget, saveCategoryBudget } from '../database/expensesdb';
import { translateError } from '../locales/i18n';
import type { BudgetProgress, Category, MonthlyBudgetOverview } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type BudgetKind = 'monthly' | 'category';
type BudgetEditor = { kind: BudgetKind; categoryId?: string; progress?: BudgetProgress };
type DeleteTarget = { kind: BudgetKind; id: number; name: string };

const safeIcon = (name: string): IconName =>
  Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, name)
    ? name as IconName : 'pricetag-outline';

export default function BudgetsScreen() {
  const router = useRouter();
  const { colors: c, greek, language, currencySymbol, formatMoney, formatMonth, budgetWarningPercentage } = usePreferences();
  const tr = (el: string, en: string) => greek ? el : en;
  const now = new Date();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [overview, setOverview] = useState<MonthlyBudgetOverview | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<BudgetEditor | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [warning, setWarning] = useState('80');
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState<DeleteTarget | null>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const lock = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setLoadError(false);
    try {
      const [data, items] = await Promise.all([
        getMonthlyBudgetOverview(year, month),
        getCategories('expense', true)
      ]);
      if (current !== request.current) return;
      setOverview(data);
      setCategories(items);
    } catch (error) {
      if (current === request.current) {
        setOverview(null);
        setLoadError(true);
      }
      console.error('[BUDGETS]', error);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [year, month]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current++; };
  }, [load]));

  const monthly = overview?.monthlyBudget ?? null;
  const categoryBudgets = overview?.categoryBudgets ?? [];
  const activeCategories = categories.filter(x => !x.isArchived);
  const availableCategories = activeCategories.filter(x =>
    !categoryBudgets.some(b => b.categoryId === x.id)
  );

  const totalCategoryLimits = categoryBudgets.reduce((sum, x) => sum + x.limit, 0);
  const totalCategorySpent = categoryBudgets.reduce((sum, x) => sum + x.spent, 0);
  const exceededCount = categoryBudgets.filter(x => x.exceeded).length;
  const warningCount = categoryBudgets.filter(x => x.status === 'warning' || x.status === 'limit-reached').length;

  function changeMonth(direction: number) {
    if (busy) return;
    const date = new Date(year, month - 1 + direction, 1);
    request.current++;
    setLoading(true);
    setOverview(null);
    setYear(date.getFullYear());
    setMonth(date.getMonth() + 1);
  }

  function resetMonth() {
    if (busy) return;
    const date = new Date();
    if (year === date.getFullYear() && month === date.getMonth() + 1) return;
    request.current++;
    setLoading(true);
    setOverview(null);
    setYear(date.getFullYear());
    setMonth(date.getMonth() + 1);
  }

  function categoryName(id: string, fallback = '') {
    const item = categories.find(x => x.id === id);
    return item ? getCategoryLabel(item, language) : fallback || id;
  }

  function statusColor(progress: BudgetProgress) {
    return progress.status === 'exceeded' ? c.danger
      : progress.status === 'warning' || progress.status === 'limit-reached'
        ? c.warning : c.income;
  }

  function statusLabel(progress: BudgetProgress) {
    switch (progress.status) {
      case 'exceeded': return tr('Υπέρβαση ορίου', 'Over budget');
      case 'limit-reached': return tr('Εξαντλήθηκε το όριο', 'Limit reached');
      case 'warning': return tr('Πλησιάζεις το όριο', 'Near limit');
      default: return tr('Εντός προϋπολογισμού', 'Within budget');
    }
  }

  function openEditor(kind: BudgetKind, progress?: BudgetProgress, id?: string) {
    if (lock.current) return;
    setEditor({ kind, progress, categoryId: id });
    setCategoryId(id ?? availableCategories[0]?.id ?? '');
    setAmount(progress ? progress.limit.toFixed(2) : '');
    setWarning(String(progress?.warningPercentage ?? budgetWarningPercentage));
    setFormError('');
  }

  async function save() {
    if (!editor || lock.current) return;
    const normalized = amount.trim().replace(',', '.');
    const value = Number(normalized);
    const threshold = Number(warning);

    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized) ||
        !Number.isFinite(value) || value <= 0 ||
        !Number.isSafeInteger(Math.round(value * 100))) {
      setFormError(tr('Εισάγετε έγκυρο ποσό μεγαλύτερο από μηδέν.', 'Enter a valid amount greater than zero.'));
      return;
    }

    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) {
      setFormError(tr('Το ποσοστό πρέπει να είναι από 1 έως 100.', 'Percentage must be between 1 and 100.'));
      return;
    }

    if (editor.kind === 'category' && !activeCategories.some(x => x.id === categoryId)) {
      setFormError(tr('Επιλέξτε ενεργή κατηγορία.', 'Select an active category.'));
      return;
    }

    lock.current = true;
    setBusy(true);
    setFormError('');
    try {
      const input = { year, month, amount: value, warningPercentage: threshold };
      if (editor.kind === 'monthly') await saveBudget(input);
      else await saveCategoryBudget({ ...input, categoryId });

      setEditor(null);
      setNotice({ message: tr('Ο προϋπολογισμός αποθηκεύτηκε.', 'Budget saved successfully.'), error: false });
      await load();
    } catch (error) {
      setFormError(translateError(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmation || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      if (confirmation.kind === 'monthly') await deleteBudget(confirmation.id);
      else await deleteCategoryBudget(confirmation.id);

      setConfirmation(null);
      setNotice({ message: tr('Ο προϋπολογισμός διαγράφηκε.', 'Budget deleted successfully.'), error: false });
      await load();
    } catch (error) {
      setConfirmation(null);
      setNotice({ message: translateError(error), error: true });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const card = { backgroundColor: c.card, borderColor: c.border };
  const inputStyle = { backgroundColor: c.input, borderColor: c.border, color: c.text };

  function renderProgress(progress: BudgetProgress) {
    const tint = statusColor(progress);
    const percent = Math.max(0, Math.min(100, progress.percentage));
    return (
      <View>
        <View style={[s.row, { justifyContent: 'space-between', marginTop: 16 }]}>
          <Text style={{ color: c.muted, fontSize: 13 }}>{tr('Χρησιμοποιήθηκαν', 'Spent')}</Text>
          <Text style={{ color: tint, fontWeight: '700' }}>{progress.percentage.toFixed(1)}%</Text>
        </View>
        <View style={[s.track, { backgroundColor: c.track }]}>
          <View style={[s.bar, { width: `${percent}%`, backgroundColor: tint }]} />
          <View style={[s.marker, { left: `${Math.min(99, progress.warningPercentage)}%`, backgroundColor: c.text }]} />
        </View>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 15 }]}>
          <Text style={{ color: c.text, fontWeight: '700' }}>{formatMoney(progress.spent)}</Text>
          <Text style={{ color: c.muted }}>{formatMoney(progress.limit)}</Text>
        </View>
        <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
          <View>
            <Text style={[s.small, { color: c.muted }]}>
              {progress.exceeded ? tr('Υπέρβαση', 'Exceeded by') : tr('Υπόλοιπο', 'Remaining')}
            </Text>
            <Text style={{ color: tint, fontSize: 19, fontWeight: '700', marginTop: 5 }}>
              {formatMoney(Math.abs(progress.remaining))}
            </Text>
          </View>
          <View style={[s.status, { backgroundColor: `${tint}18` }]}>
            <Ionicons name={progress.status === 'safe' ? 'checkmark-circle-outline' : 'warning-outline'} size={16} color={tint} />
            <Text style={{ color: tint, fontSize: 11, fontWeight: '600' }}>{statusLabel(progress)}</Text>
          </View>
        </View>
        <Text style={[s.small, { color: c.muted, marginTop: 14 }]}>
          {tr('Προειδοποίηση στο', 'Warning at')} {progress.warningPercentage}%
        </Text>
      </View>
    );
  }

  function renderActions(kind: BudgetKind, progress: BudgetProgress, name: string, id?: string, archived = false) {
    return (
      <View style={s.row}>
        {!archived && (
          <Pressable disabled={busy} onPress={() => openEditor(kind, progress, id)} style={[s.action, { backgroundColor: c.accentSoft }]}>
            <Ionicons name="create-outline" size={20} color={c.accent} />
          </Pressable>
        )}
        <Pressable disabled={busy} onPress={() => setConfirmation({ kind, id: progress.budgetId, name })} style={[s.action, { backgroundColor: c.dangerSoft }]}>
          <Ionicons name="trash-outline" size={19} color={c.danger} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[s.container, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.content}>
          <View style={s.header}>
            <Pressable onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }} style={[s.back, card]}>
              <Ionicons name="arrow-back" size={23} color={c.text} />
            </Pressable>
            <View style={s.flex}>
              <Text style={[s.title, { color: c.text }]}>{tr('Προϋπολογισμός', 'Budgets')}</Text>
              <Text style={[s.small, { color: c.muted }]}>{tr('Οργάνωσε και έλεγξε τα έξοδά σου', 'Plan and control your expenses')}</Text>
            </View>
            <Ionicons name="wallet-outline" size={29} color={c.accent} />
          </View>

          <View style={[s.period, card]}>
            <Pressable disabled={busy} onPress={() => changeMonth(-1)} style={[s.action, { backgroundColor: c.input }]}>
              <Ionicons name="chevron-back" size={22} color={c.text} />
            </Pressable>
            <Pressable disabled={busy} onPress={resetMonth} style={[s.flex, { alignItems: 'center' }]}>
              <Text style={[s.section, { color: c.text, textTransform: 'capitalize' }]}>{formatMonth(year, month)}</Text>
              <Text style={[s.small, { color: c.accent }]}>{tr('Τρέχων μήνας', 'Current month')}</Text>
            </Pressable>
            <Pressable disabled={busy} onPress={() => changeMonth(1)} style={[s.action, { backgroundColor: c.input }]}>
              <Ionicons name="chevron-forward" size={22} color={c.text} />
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={c.accent} style={{ margin: 40 }} />
          ) : loadError ? (
            <Pressable onPress={load} style={[s.empty, card]}>
              <Ionicons name="refresh-outline" size={36} color={c.danger} />
              <Text style={{ color: c.danger }}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.', 'Loading failed. Try again.')}</Text>
            </Pressable>
          ) : (
            <>
              <Text style={[s.section, { color: c.text, marginBottom: 14 }]}>{tr('Μηνιαίος προϋπολογισμός', 'Monthly budget')}</Text>

              {monthly ? (
                <View style={[s.card, card]}>
                  <View style={s.row}>
                    <View style={[s.iconBox, { backgroundColor: c.accentSoft }]}>
                      <Ionicons name="wallet-outline" size={26} color={c.accent} />
                    </View>
                    <View style={s.flex}>
                      <Text style={[s.small, { color: c.muted }]}>{tr('Μηνιαίο όριο', 'Monthly limit')}</Text>
                      <Text style={[s.bigAmount, { color: c.text }]}>{formatMoney(monthly.limit)}</Text>
                    </View>
                    {renderActions('monthly', monthly, tr('Μηνιαίος προϋπολογισμός', 'Monthly budget'))}
                  </View>
                  {renderProgress(monthly)}
                </View>
              ) : (
                <View style={[s.empty, card]}>
                  <Ionicons name="wallet-outline" size={45} color={c.accent} />
                  <Text style={[s.section, { color: c.text }]}>{tr('Δεν έχει οριστεί όριο', 'No monthly budget')}</Text>
                  <Text style={[s.small, { color: c.muted, textAlign: 'center' }]}>
                    {tr('Όρισε πόσα χρήματα θέλεις να ξοδεύεις αυτόν τον μήνα.', 'Set how much you want to spend this month.')}
                  </Text>
                  <Pressable disabled={busy} onPress={() => openEditor('monthly')} style={[s.button, { backgroundColor: c.accent, width: '100%', marginTop: 10 }]}>
                    <Ionicons name="add-circle-outline" size={22} color="#FFF" />
                    <Text style={s.buttonText}>{tr('Ορισμός προϋπολογισμού', 'Set budget')}</Text>
                  </Pressable>
                </View>
              )}

              <View style={[s.summaryGrid, { marginBottom: 24 }]}>
                {[
                  { label: tr('Κατηγορίες', 'Categories'), value: categoryBudgets.length, icon: 'grid-outline' as IconName, color: c.accent },
                  { label: tr('Προειδοποιήσεις', 'Warnings'), value: warningCount, icon: 'warning-outline' as IconName, color: c.warning },
                  { label: tr('Υπερβάσεις', 'Exceeded'), value: exceededCount, icon: 'alert-circle-outline' as IconName, color: c.danger }
                ].map(item => (
                  <View key={item.icon} style={[s.summaryCard, card]}>
                    <Ionicons name={item.icon} size={24} color={item.color} />
                    <Text style={{ color: c.text, fontSize: 24, fontWeight: '700', marginTop: 8 }}>{item.value}</Text>
                    <Text style={[s.small, { color: c.muted, textAlign: 'center' }]}>{item.label}</Text>
                  </View>
                ))}
              </View>

              <View style={[s.row, { marginBottom: 15 }]}>
                <Text style={[s.section, s.flex, { color: c.text }]}>{tr('Όρια ανά κατηγορία', 'Category budgets')}</Text>
                <Pressable disabled={busy || availableCategories.length === 0} onPress={() => openEditor('category')} style={[s.action, { backgroundColor: c.accentSoft, opacity: availableCategories.length ? 1 : 0.4 }]}>
                  <Ionicons name="add" size={25} color={c.accent} />
                </Pressable>
              </View>

              {categoryBudgets.length > 0 && (
                <View style={[s.card, card, s.row]}>
                  <View style={s.flex}>
                    <Text style={[s.small, { color: c.muted }]}>{tr('Σύνολο ορίων κατηγοριών', 'Total category limits')}</Text>
                    <Text style={[s.bigAmount, { color: c.text }]}>{formatMoney(totalCategoryLimits)}</Text>
                  </View>
                  <View style={s.flex}>
                    <Text style={[s.small, { color: c.muted }]}>{tr('Έξοδα αυτών των κατηγοριών', 'Spending in these categories')}</Text>
                    <Text style={[s.bigAmount, { color: c.expense }]}>{formatMoney(totalCategorySpent)}</Text>
                  </View>
                </View>
              )}

              {monthly && totalCategoryLimits > monthly.limit && (
                <View style={[s.info, { backgroundColor: c.warningSoft }]}>
                  <Ionicons name="information-circle-outline" size={23} color={c.warning} />
                  <Text style={[s.flex, s.small, { color: c.text }]}>
                    {tr('Το άθροισμα των ορίων ανά κατηγορία υπερβαίνει τον μηνιαίο προϋπολογισμό.', 'Total category limits exceed the monthly budget.')}
                  </Text>
                </View>
              )}

              {categoryBudgets.map(item => {
                const name = categoryName(item.categoryId, item.category);
                const archived = !activeCategories.some(x => x.id === item.categoryId);
                return (
                  <View key={item.budgetId} style={[s.card, card]}>
                    <View style={s.row}>
                      <View style={[s.iconBox, { backgroundColor: `${item.color}22` }]}>
                        <Ionicons name={safeIcon(item.icon)} size={25} color={item.color} />
                      </View>
                      <View style={s.flex}>
                        <Text style={[s.label, { color: c.text }]}>{name}</Text>
                        <Text style={[s.small, { color: c.muted }]}>{formatMoney(item.limit)}</Text>
                        {archived && <Text style={[s.small, { color: c.warning }]}>{tr('Μη ενεργή κατηγορία', 'Inactive category')}</Text>}
                      </View>
                      {renderActions('category', item, name, item.categoryId, archived)}
                    </View>
                    {renderProgress(item)}
                  </View>
                );
              })}

              {categoryBudgets.length === 0 && (
                <View style={[s.empty, card]}>
                  <Ionicons name="pie-chart-outline" size={40} color={c.accent} />
                  <Text style={{ color: c.muted, textAlign: 'center' }}>
                    {tr('Δεν υπάρχουν όρια ανά κατηγορία για αυτόν τον μήνα.', 'No category budgets for this month.')}
                  </Text>
                </View>
              )}

              <Pressable disabled={busy || availableCategories.length === 0} onPress={() => openEditor('category')} style={[s.button, { backgroundColor: c.accent, opacity: availableCategories.length ? 1 : 0.5 }]}>
                <Ionicons name="add-circle-outline" size={22} color="#FFF" />
                <Text style={s.buttonText}>{tr('Νέο όριο κατηγορίας', 'New category budget')}</Text>
              </Pressable>

              {availableCategories.length === 0 && (
                <Text style={[s.small, { color: c.muted, textAlign: 'center' }]}>
                  {tr('Όλες οι ενεργές κατηγορίες έχουν ήδη όριο ή δεν υπάρχουν διαθέσιμες κατηγορίες.', 'All active categories already have a budget, or none are available.')}
                </Text>
              )}

              <View style={[s.info, { backgroundColor: c.accentSoft, marginTop: 20 }]}>
                <Ionicons name="information-circle-outline" size={24} color={c.accent} />
                <Text style={[s.flex, s.small, { color: c.text }]}>
                  {tr('Τα όρια είναι ανεξάρτητα για κάθε μήνα. Δεν αφαιρούν χρήματα από το υπόλοιπό σου.', 'Budgets are independent for each month. They do not deduct money from your balance.')}
                </Text>
              </View>
            </>
          )}

          <Text style={[s.footer, { color: c.muted }]}>Expenses Calculator · Made by Silia</Text>
        </View>
      </ScrollView>

      <Modal visible={editor !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setEditor(null); }}>
        <View style={[s.overlay, { backgroundColor: c.overlay }]}>
          <View style={[s.modal, card]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={s.row}>
                <Text style={[s.section, s.flex, { color: c.text }]}>
                  {editor?.progress ? tr('Επεξεργασία ορίου', 'Edit budget') : tr('Νέος προϋπολογισμός', 'New budget')}
                </Text>
                <Pressable disabled={busy} onPress={() => setEditor(null)}>
                  <Ionicons name="close" size={26} color={c.muted} />
                </Pressable>
              </View>

              <Text style={[s.small, { color: c.accent, marginTop: 10, textTransform: 'capitalize' }]}>{formatMonth(year, month)}</Text>

              {editor?.kind === 'category' && (
                <>
                  <Text style={[s.fieldLabel, { color: c.text }]}>{tr('Κατηγορία', 'Category')}</Text>
                  <View style={s.categoryGrid}>
                    {(editor.progress ? activeCategories.filter(x => x.id === editor.categoryId) : availableCategories).map(item => (
                      <Pressable key={item.id} disabled={busy || !!editor.progress} onPress={() => setCategoryId(item.id)} style={[s.categoryChoice, {
                        backgroundColor: categoryId === item.id ? c.accentSoft : c.input,
                        borderColor: categoryId === item.id ? c.accent : c.border
                      }]}>
                        <Ionicons name={safeIcon(item.icon)} size={25} color={item.color} />
                        <Text style={{ color: c.text, fontSize: 12, textAlign: 'center' }}>{getCategoryLabel(item, language)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              <Text style={[s.fieldLabel, { color: c.text }]}>{tr('Ποσό προϋπολογισμού', 'Budget amount')}</Text>
              <View style={[s.amountBox, inputStyle]}>
                <Text style={{ color: c.accent, fontSize: 26, fontWeight: '600' }}>{currencySymbol}</Text>
                <TextInput value={amount} onChangeText={setAmount} editable={!busy} keyboardType="decimal-pad" maxLength={18} placeholder="0.00" placeholderTextColor={c.muted} style={[s.flex, { color: c.text, fontSize: 30, fontWeight: '700' }]} />
              </View>

              <Text style={[s.fieldLabel, { color: c.text }]}>{tr('Όριο προειδοποίησης (%)', 'Warning threshold (%)')}</Text>
              <TextInput value={warning} onChangeText={setWarning} editable={!busy} keyboardType="number-pad" maxLength={3} placeholder="80" placeholderTextColor={c.muted} style={[s.input, inputStyle]} />

              <View style={[s.row, { marginTop: 12, flexWrap: 'wrap' }]}>
                {[50, 70, 80, 90, 100].map(item => (
                  <Pressable key={item} disabled={busy} onPress={() => setWarning(String(item))} style={[s.chip, { backgroundColor: Number(warning) === item ? c.accentSoft : c.input }]}>
                    <Text style={{ color: Number(warning) === item ? c.accent : c.muted, fontWeight: '600' }}>{item}%</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[s.small, { color: c.muted, marginTop: 12 }]}>
                {tr('Θα εμφανίζεται προειδοποίηση όταν τα έξοδα φτάσουν αυτό το ποσοστό του ορίου.', 'A warning appears when spending reaches this percentage of the limit.')}
              </Text>

              {!!formError && <Text style={{ color: c.danger, marginTop: 14 }}>{formError}</Text>}

              <Pressable disabled={busy} onPress={save} style={[s.button, { backgroundColor: c.accent, marginTop: 22 }]}>
                {busy ? <ActivityIndicator color="#FFF" /> : <Ionicons name="checkmark-circle-outline" size={22} color="#FFF" />}
                <Text style={s.buttonText}>{tr('Αποθήκευση', 'Save')}</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => setEditor(null)} style={[s.button, { backgroundColor: c.input }]}>
                <Text style={[s.buttonText, { color: c.text }]}>{tr('Ακύρωση', 'Cancel')}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={confirmation !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirmation(null); }}>
        <View style={[s.overlay, { backgroundColor: c.overlay }]}>
          <View style={[s.modal, card]}>
            <Ionicons name="trash-outline" size={48} color={c.danger} style={{ alignSelf: 'center' }} />
            <Text style={[s.modalTitle, { color: c.text }]}>{tr('Διαγραφή προϋπολογισμού;', 'Delete budget?')}</Text>
            <Text style={[s.message, { color: c.text }]}>{confirmation?.name}</Text>
            <Text style={[s.message, { color: c.muted }]}>{tr('Θα διαγραφεί μόνο το όριο. Οι συναλλαγές σου δεν επηρεάζονται.', 'Only the budget will be deleted. Your transactions will not be affected.')}</Text>
            <Pressable disabled={busy} onPress={remove} style={[s.button, { backgroundColor: c.danger, marginTop: 22 }]}>
              {busy && <ActivityIndicator color="#FFF" />}
              <Text style={s.buttonText}>{tr('Διαγραφή', 'Delete')}</Text>
            </Pressable>
            <Pressable disabled={busy} onPress={() => setConfirmation(null)} style={[s.button, { backgroundColor: c.input }]}>
              <Text style={[s.buttonText, { color: c.text }]}>{tr('Ακύρωση', 'Cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={notice !== null} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={[s.overlay, { backgroundColor: c.overlay }]}>
          <View style={[s.modal, card]}>
            <Ionicons name={notice?.error ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={52} color={notice?.error ? c.danger : c.income} style={{ alignSelf: 'center' }} />
            <Text style={[s.modalTitle, { color: c.text }]}>{notice?.error ? tr('Σφάλμα', 'Error') : tr('Επιτυχία!', 'Success!')}</Text>
            <Text style={[s.message, { color: c.muted }]}>{notice?.message}</Text>
            <Pressable onPress={() => setNotice(null)} style={[s.button, { backgroundColor: c.accent, marginTop: 22 }]}>
              <Text style={s.buttonText}>OK</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 20, paddingTop: 45, paddingBottom: 35 },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 25 },
  back: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 25, fontWeight: '700' },
  section: { fontSize: 17, fontWeight: '700' },
  small: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  label: { fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  period: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, marginBottom: 25 },
  action: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 20, padding: 18, marginBottom: 16 },
  iconBox: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  bigAmount: { fontSize: 20, fontWeight: '700', marginTop: 4 },
  track: { height: 10, borderRadius: 6, overflow: 'hidden', marginVertical: 12 },
  bar: { height: 10, borderRadius: 6 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.6 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8, borderRadius: 10 },
  summaryGrid: { flexDirection: 'row', gap: 8 },
  summaryCard: { flex: 1, borderWidth: 1, borderRadius: 17, padding: 12, alignItems: 'center' },
  empty: { borderRadius: 20, padding: 22, alignItems: 'center', gap: 10, marginBottom: 18 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 15, padding: 15, marginBottom: 16 },
  button: { minHeight: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 10 },
  buttonText: { color: '#FFF', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  footer: { fontSize: 11, textAlign: 'center', marginTop: 25 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 18 },
  modal: { width: '100%', maxWidth: 480, maxHeight: '90%', borderWidth: 1, borderRadius: 24, padding: 22 },
  modalTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 15 },
  message: { fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 12 },
  fieldLabel: { fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 13, padding: 14, minHeight: 50, fontSize: 16 },
  amountBox: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 15, padding: 16 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryChoice: { width: '31%', minHeight: 82, borderWidth: 1, borderRadius: 13, padding: 8, alignItems: 'center', justifyContent: 'center', gap: 7 },
  chip: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 10 }
});