import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform,
  Pressable, ScrollView, StatusBar, StyleSheet, Text,
  TextInput, View, useWindowDimensions
} from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import {
  deleteTransaction,
  getCategories,
  getTransactionById,
  initDatabase,
  updateTransaction
} from '../database/expensesdb';
import { translateError } from '../locales/i18n';
import type { Category, CategoryId, Transaction, TransactionType } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type ModalType = 'delete' | 'discard' | 'success' | 'error';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return y >= 1900 && y <= 9999 &&
    date.getFullYear() === y &&
    date.getMonth() === m - 1 && date.getDate() === d;
}

function parseAmount(value: string) {
  const v = value.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(v)) return NaN;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 &&
    Number.isSafeInteger(Math.round(n * 100)) ? n : NaN;
}

function safeIcon(icon: string): IconName {
  return Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, icon)
    ? icon as IconName : 'pricetag-outline';
}

export default function EditExpenseScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const transactionId = Number(id);
  const { colors: c, dark, greek, language, currencySymbol, formatMoney } = usePreferences();
  const { width } = useWindowDimensions();
  const tr = (el: string, en: string) => greek ? el : en;

  const [original, setOriginal] = useState<Transaction | null>(null);
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoryError, setCategoryError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<ModalType | null>(null);
  const [message, setMessage] = useState('');

  const lock = useRef(false);
  const loadRequest = useRef(0);
  const categoryRequest = useRef(0);

  const income = type === 'income';
  const color = income ? c.income : c.expense;
  const soft = income ? c.incomeSoft : c.expenseSoft;
  const selected = categories.find(x => x.id === categoryId);
  const value = parseAmount(amount);
  const recurring = original?.recurringId != null;
  const categoryWidth = width >= 700 ? '23.5%' : width >= 370 ? '31.5%' : '48%';

  const changed = !!original && (
    type !== original.type ||
    value !== original.amount ||
    categoryId !== original.categoryId ||
    description.trim() !== (original.description ?? '').trim() ||
    date !== original.date
  );

  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    setLoading(true);
    setLoadError(false);
    setOriginal(null);
    try {
      if (!Number.isSafeInteger(transactionId) || transactionId <= 0)
        throw new Error('TRANSACTION_NOT_FOUND');

      await initDatabase();
      const result = await getTransactionById(transactionId);
      if (request !== loadRequest.current) return;
      if (!result) throw new Error('TRANSACTION_NOT_FOUND');

      setOriginal(result);
      setType(result.type);
      setAmount(result.amount.toFixed(2));
      setCategoryId(result.categoryId);
      setDescription(result.description ?? '');
      setDate(result.date);
    } catch (error) {
      if (request === loadRequest.current) setLoadError(true);
      console.error('[EDIT] Load:', error);
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [transactionId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => {
      loadRequest.current++;
      categoryRequest.current++;
    };
  }, [load]));

  const loadCategories = useCallback(async (kind: TransactionType, transaction: Transaction) => {
    const request = ++categoryRequest.current;
    setLoadingCategories(true);
    setCategoryError(false);
    try {
      const result = await getCategories(kind, true);
      if (request !== categoryRequest.current) return;

      const available = result.filter(x =>
        x.type === kind && (!x.isArchived || x.id === transaction.categoryId)
      );

      setCategories(available);
      setCategoryId(previous => {
        if (available.some(x => x.id === previous)) return previous;
        if (available.some(x => x.id === transaction.categoryId))
          return transaction.categoryId;
        return available.find(x => !x.isArchived)?.id ?? null;
      });
    } catch (error) {
      if (request === categoryRequest.current) {
        setCategoryError(true);
        setCategories([]);
      }
      console.error('[EDIT] Categories:', error);
    } finally {
      if (request === categoryRequest.current) setLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    if (original) void loadCategories(type, original);
  }, [type, original, loadCategories]);

  function navigateBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/history');
  }

  function goBack() {
    if (lock.current) return;
    if (changed) setModal('discard');
    else navigateBack();
  }

  function showError(text: string) {
    setMessage(text);
    setModal('error');
  }

  function changeType(kind: TransactionType) {
    if (busy || kind === type) return;
    categoryRequest.current++;
    setCategories([]);
    setCategoryId(null);
    setLoadingCategories(true);
    setType(kind);
  }

  async function save() {
    if (lock.current || !original || !changed || loadingCategories) return;

    if (!Number.isFinite(value))
      return showError(tr('Εισάγετε έγκυρο ποσό.', 'Enter a valid amount.'));

    if (!categoryId || !selected || selected.type !== type ||
      (selected.isArchived && selected.id !== original.categoryId))
      return showError(tr('Επιλέξτε κατηγορία.', 'Select a category.'));

    if (!validDate(date))
      return showError(tr('Μη έγκυρη ημερομηνία.', 'Invalid date.'));

    lock.current = true;
    setBusy(true);
    try {
      const result = await updateTransaction(
        transactionId, type, value, categoryId, description.trim(), date
      );
      if (result && result.changes === 0)
        throw new Error('TRANSACTION_NOT_FOUND');

      setMessage(tr('Η συναλλαγή ενημερώθηκε επιτυχώς.', 'Transaction updated successfully.'));
      setModal('success');
    } catch (error) {
      showError(translateError(error, 'saveError'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (lock.current || !original) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await deleteTransaction(transactionId);
      if (result && result.changes === 0)
        throw new Error('TRANSACTION_NOT_FOUND');

      setMessage(tr('Η συναλλαγή διαγράφηκε επιτυχώς.', 'Transaction deleted successfully.'));
      setModal('success');
    } catch (error) {
      showError(translateError(error, 'saveError'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function closeModal() {
    if (busy) return;
    const success = modal === 'success';
    setModal(null);
    if (success) navigateBack();
  }

  const card = { backgroundColor: c.card };
  const inputStyle = {
    backgroundColor: c.input,
    borderColor: c.border,
    color: c.text
  };

  const modalTitle = modal === 'delete'
    ? tr('Οριστική διαγραφή;', 'Delete permanently?')
    : modal === 'discard'
      ? tr('Απόρριψη αλλαγών;', 'Discard changes?')
      : modal === 'success'
        ? tr('Επιτυχία!', 'Success!')
        : tr('Σφάλμα', 'Error');

  const modalMessage = modal === 'delete'
    ? tr('Η συναλλαγή θα διαγραφεί οριστικά.', 'This transaction will be permanently deleted.')
    : modal === 'discard'
      ? tr('Οι μη αποθηκευμένες αλλαγές θα χαθούν.', 'Unsaved changes will be lost.')
      : message;

  const modalColor = modal === 'success' ? c.income
    : modal === 'discard' ? c.warning : c.danger;

  const modalIcon: IconName = modal === 'success' ? 'checkmark-circle-outline'
    : modal === 'delete' ? 'trash-outline'
    : modal === 'discard' ? 'warning-outline' : 'alert-circle-outline';

  if (loading) return (
    <View style={[s.center, { backgroundColor: c.background }]}>
      <ActivityIndicator size="large" color={c.accent} />
      <Text style={{ color: c.muted }}>{tr('Φόρτωση...', 'Loading...')}</Text>
    </View>
  );

  if (loadError || !original) return (
    <View style={[s.center, { backgroundColor: c.background }]}>
      <Ionicons name="alert-circle-outline" size={55} color={c.danger} />
      <Text style={[s.title, { color: c.text }]}>
        {tr('Η συναλλαγή δεν βρέθηκε.', 'Transaction unavailable.')}
      </Text>
      <Pressable onPress={load} style={[s.button, { backgroundColor: c.accent }]}>
        <Text style={s.buttonText}>{tr('Δοκιμάστε ξανά', 'Try again')}</Text>
      </Pressable>
      <Pressable onPress={navigateBack} style={[s.button, card]}>
        <Text style={[s.buttonText, { color: c.text }]}>{tr('Επιστροφή', 'Back')}</Text>
      </Pressable>
    </View>
  );

  return (
    <KeyboardAvoidingView style={[s.container, { backgroundColor: c.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />

      <ScrollView keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
        <View style={s.content}>

          {/* Header */}
          <View style={s.header}>
            <Pressable onPress={goBack} disabled={busy} style={[s.back, card]}>
              <Ionicons name="arrow-back" size={23} color={c.text} />
            </Pressable>
            <View style={s.flex}>
              <Text style={[s.title, { color: c.text }]}>
                {tr('Επεξεργασία συναλλαγής', 'Edit transaction')}
              </Text>
              <Text style={[s.subtitle, { color: c.muted }]}>
                {tr('Ενημέρωσε τα στοιχεία σου.', 'Update transaction details.')}
              </Text>
            </View>
            <Ionicons name="create-outline" size={27} color={c.accent} />
          </View>

          {recurring && (
            <View style={[s.info, { backgroundColor: c.accentSoft }]}>
              <Ionicons name="repeat-outline" size={25} color={c.accent} />
              <View style={s.flex}>
                <Text style={[s.label, { color: c.accent }]}>
                  {tr('Επαναλαμβανόμενη συναλλαγή', 'Recurring transaction')}
                </Text>
                <Text style={[s.hint, { color: c.text }]}>
                  {tr('Οι αλλαγές αφορούν μόνο αυτή την καταχώρηση.',
                    'Changes affect only this occurrence.')}
                </Text>
              </View>
            </View>
          )}

          {/* Type */}
          <View style={[s.selector, card]}>
            {(['expense', 'income'] as TransactionType[]).map(item => {
              const active = item === type;
              const tint = item === 'income' ? c.income : c.expense;
              return (
                <Pressable key={item} disabled={busy} onPress={() => changeType(item)}
                  style={[s.typeButton, {
                    backgroundColor: active
                      ? item === 'income' ? c.incomeSoft : c.expenseSoft
                      : 'transparent',
                    borderColor: active ? tint : 'transparent'
                  }]}>
                  <Ionicons name={item === 'income'
                    ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
                    size={24} color={active ? tint : c.muted} />
                  <Text style={[s.label, { color: active ? tint : c.muted, marginBottom: 0 }]}>
                    {item === 'income' ? tr('Έσοδο', 'Income') : tr('Έξοδο', 'Expense')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Amount */}
          <View style={[s.amountCard, { backgroundColor: soft, borderColor: color }]}>
            <Text style={[s.label, { color }]}>
              {tr('Ποσό συναλλαγής', 'Transaction amount')}
            </Text>
            <View style={s.amountRow}>
              <Text style={[s.currency, { color }]}>{currencySymbol}</Text>
              <TextInput value={amount} onChangeText={setAmount}
                keyboardType="decimal-pad" editable={!busy} maxLength={18}
                placeholder="0.00" placeholderTextColor={c.muted}
                style={[s.amountInput, { color: c.text }]} />
            </View>
            <Text style={{ color: c.muted }}>
              {Number.isFinite(value)
                ? formatMoney(income ? value : -value, { showSign: true }) : '—'}
            </Text>
          </View>

          {/* Categories */}
          <Text style={[s.section, { color: c.text }]}>{tr('Κατηγορία', 'Category')}</Text>

          {loadingCategories ? (
            <ActivityIndicator style={{ margin: 30 }} color={c.accent} />
          ) : categoryError ? (
            <Pressable onPress={() => loadCategories(type, original)} style={[s.card, card]}>
              <Text style={{ color: c.danger }}>
                {tr('Σφάλμα φόρτωσης κατηγοριών. Δοκιμάστε ξανά.',
                  'Unable to load categories. Try again.')}
              </Text>
            </Pressable>
          ) : (
            <View style={s.grid}>
              {categories.map(item => {
                const active = categoryId === item.id;
                return (
                  <Pressable key={item.id} disabled={busy}
                    onPress={() => setCategoryId(item.id)}
                    style={[s.category, {
                      width: categoryWidth,
                      backgroundColor: active ? c.accentSoft : c.card,
                      borderColor: active ? c.accent : c.border
                    }]}>
                    {active && (
                      <Ionicons name="checkmark-circle" size={18}
                        color={c.accent} style={s.check} />
                    )}
                    <View style={[s.categoryIcon, { backgroundColor: `${item.color}22` }]}>
                      <Ionicons name={safeIcon(item.icon)} size={25} color={item.color} />
                    </View>
                    <Text numberOfLines={2} style={[s.categoryName, { color: c.text }]}>
                      {getCategoryLabel(item, language)}
                    </Text>
                    {item.isArchived && (
                      <Text style={{ color: c.warning, fontSize: 10, marginTop: 4 }}>
                        {tr('Αρχειοθετημένη', 'Archived')}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}

          {selected?.isArchived && (
            <View style={[s.info, { backgroundColor: c.warningSoft }]}>
              <Ionicons name="information-circle-outline" size={23} color={c.warning} />
              <Text style={[s.flex, s.hint, { color: c.text }]}>
                {tr('Η αρχική κατηγορία έχει αρχειοθετηθεί. Μπορείς να τη διατηρήσεις ή να επιλέξεις άλλη.',
                  'The original category is archived. Keep it or select another category.')}
              </Text>
            </View>
          )}

          {/* Details */}
          <Text style={[s.section, { color: c.text }]}>{tr('Λεπτομέρειες', 'Details')}</Text>
          <View style={[s.card, card]}>
            <Text style={[s.label, { color: c.text }]}>{tr('Ημερομηνία', 'Date')}</Text>
            <View style={s.row}>
              <TextInput value={date} onChangeText={setDate}
                editable={!busy} maxLength={10} placeholder="YYYY-MM-DD"
                placeholderTextColor={c.muted} autoCorrect={false}
                style={[s.input, s.flex, inputStyle]} />
              <Pressable disabled={busy} onPress={() => setDate(today())}
                style={[s.today, { backgroundColor: c.accentSoft }]}>
                <Text style={{ color: c.accent, fontWeight: '600' }}>
                  {tr('Σήμερα', 'Today')}
                </Text>
              </Pressable>
            </View>
            <Text style={[s.hint, { color: c.muted }]}>YYYY-MM-DD</Text>

            <Text style={[s.label, { color: c.text, marginTop: 20 }]}>
              {tr('Σημειώσεις', 'Notes')}
            </Text>
            <TextInput value={description} onChangeText={setDescription}
              editable={!busy} multiline maxLength={1000} textAlignVertical="top"
              placeholder={tr('Προαιρετική περιγραφή...', 'Optional description...')}
              placeholderTextColor={c.muted}
              style={[s.input, inputStyle, { minHeight: 105 }]} />
            <Text style={[s.hint, { color: c.muted, textAlign: 'right' }]}>
              {description.length}/1000
            </Text>
          </View>

          {/* Information */}
          <View style={[s.card, card, s.row]}>
            <Ionicons name="time-outline" size={25} color={c.accent} />
            <View style={s.flex}>
              <Text style={{ color: c.muted, fontSize: 12 }}>
                {tr('Ημερομηνία δημιουργίας', 'Created at')}
              </Text>
              <Text style={{ color: c.text, fontWeight: '600', marginTop: 5 }}>
                {original.createdAt
                  ? new Date(original.createdAt).toLocaleDateString(greek ? 'el-GR' : 'en-GB')
                  : '—'}
              </Text>
            </View>
          </View>

          {/* Actions */}
          <Pressable onPress={save}
            disabled={busy || !changed || loadingCategories || categoryError}
            style={[s.button, {
              backgroundColor: c.accent,
              opacity: busy || !changed || loadingCategories || categoryError ? 0.5 : 1
            }]}>
            {busy ? <ActivityIndicator color="#FFF" />
              : <Ionicons name="checkmark-circle-outline" size={23} color="#FFF" />}
            <Text style={s.buttonText}>{tr('Αποθήκευση αλλαγών', 'Save changes')}</Text>
          </Pressable>

          <Pressable onPress={goBack} disabled={busy} style={[s.button, card]}>
            <Text style={[s.buttonText, { color: c.text }]}>{tr('Ακύρωση', 'Cancel')}</Text>
          </Pressable>

          <View style={{ borderTopWidth: 1, borderColor: c.border, marginTop: 24, paddingTop: 20 }}>
            <Pressable onPress={() => setModal('delete')} disabled={busy}
              style={[s.button, { backgroundColor: c.dangerSoft, borderWidth: 1, borderColor: c.danger }]}>
              <Ionicons name="trash-outline" size={22} color={c.danger} />
              <Text style={[s.buttonText, { color: c.danger }]}>
                {tr('Διαγραφή συναλλαγής', 'Delete transaction')}
              </Text>
            </Pressable>
          </View>

          <Text style={[s.footer, { color: c.muted }]}>
            Expenses Calculator · Made by Silia
          </Text>
        </View>
      </ScrollView>

      {/* Confirmation and notification modal */}
      <Modal visible={modal !== null} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={[s.overlay, { backgroundColor: c.overlay }]}>
          <View style={[s.modal, card, { borderColor: c.border }]}>
            <View style={[s.modalIcon, { backgroundColor: `${modalColor}22` }]}>
              <Ionicons name={modalIcon} size={40} color={modalColor} />
            </View>
            <Text style={[s.title, { color: c.text, textAlign: 'center' }]}>{modalTitle}</Text>
            <Text style={[s.modalMessage, { color: c.muted }]}>{modalMessage}</Text>

            {modal === 'delete' && (
              <View style={[s.preview, { backgroundColor: c.input }]}>
                <Text style={{ fontSize: 25, fontWeight: '700',
                  color: original.type === 'income' ? c.income : c.expense }}>
                  {formatMoney(original.type === 'income' ? original.amount : -original.amount,
                    { showSign: true })}
                </Text>
                <Text style={{ color: c.text, marginTop: 6 }}>{original.category}</Text>
                <Text style={{ color: c.muted, marginTop: 4 }}>{original.date}</Text>
                {recurring && (
                  <Text style={[s.hint, { color: c.warning, textAlign: 'center' }]}>
                    {tr('Οι μελλοντικές επαναλήψεις δεν θα σταματήσουν.',
                      'Future occurrences will not stop.')}
                  </Text>
                )}
              </View>
            )}

            <Pressable disabled={busy}
              onPress={modal === 'delete' ? remove : modal === 'discard'
                ? () => { setModal(null); navigateBack(); } : closeModal}
              style={[s.button, {
                width: '100%', marginTop: 20,
                backgroundColor: modal === 'delete' || modal === 'discard' ? c.danger : c.accent
              }]}>
              {busy && <ActivityIndicator color="#FFF" />}
              <Text style={s.buttonText}>
                {modal === 'delete' ? tr('Διαγραφή', 'Delete')
                  : modal === 'discard' ? tr('Απόρριψη', 'Discard')
                  : modal === 'success' ? tr('Ολοκλήρωση', 'Done') : 'OK'}
              </Text>
            </Pressable>

            {(modal === 'delete' || modal === 'discard') && (
              <Pressable disabled={busy} onPress={closeModal}
                style={[s.button, { width: '100%', borderWidth: 1, borderColor: c.border }]}>
                <Text style={[s.buttonText, { color: c.text }]}>{tr('Ακύρωση', 'Cancel')}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 25, gap: 15 },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 45, paddingBottom: 35 },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 28 },
  back: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 13, marginTop: 5, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 15, borderRadius: 16, marginBottom: 20 },
  selector: { flexDirection: 'row', borderRadius: 20, padding: 6, gap: 6, marginBottom: 20 },
  typeButton: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 15 },
  amountCard: { borderWidth: 1, borderRadius: 25, padding: 25, alignItems: 'center', marginBottom: 28 },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginVertical: 15, width: '100%' },
  currency: { fontSize: 30, fontWeight: '600' },
  amountInput: { fontSize: 42, fontWeight: '700', minWidth: 100, maxWidth: '80%', flexShrink: 1, textAlign: 'center' },
  section: { fontSize: 18, fontWeight: '700', marginBottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 26 },
  category: { minHeight: 112, borderWidth: 1, borderRadius: 17, padding: 10, alignItems: 'center', justifyContent: 'center' },
  categoryIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  categoryName: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  check: { position: 'absolute', top: 7, right: 7 },
  card: { borderRadius: 22, padding: 18, marginBottom: 24 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 10 },
  hint: { fontSize: 12, lineHeight: 19, marginTop: 5 },
  input: { borderWidth: 1, borderRadius: 13, minHeight: 52, padding: 14, fontSize: 15 },
  today: { minHeight: 52, borderRadius: 13, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 54, borderRadius: 15, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 10 },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  footer: { fontSize: 11, textAlign: 'center', marginTop: 25, opacity: 0.8 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  modal: { width: '100%', maxWidth: 430, borderRadius: 25, borderWidth: 1, padding: 25, alignItems: 'center' },
  modalIcon: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  modalMessage: { fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 12 },
  preview: { width: '100%', padding: 18, borderRadius: 15, alignItems: 'center', marginTop: 18 }
});