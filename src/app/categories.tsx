import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { archiveCategory, createCategory, getCategories, getCategoryTransactionCount, restoreCategory, updateCategory } from '../database/expensesdb';
import { translateError } from '../locales/i18n';
import type { Category, TransactionType } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type Action = 'archive' | 'restore';
const ICONS: IconName[] = [
  'pricetag-outline', 'cart-outline', 'cafe-outline', 'restaurant-outline',
  'car-outline', 'bus-outline', 'airplane-outline', 'home-outline',
  'wallet-outline', 'cash-outline', 'card-outline', 'gift-outline',
  'medkit-outline', 'fitness-outline', 'football-outline', 'heart-outline',
  'school-outline', 'book-outline', 'laptop-outline', 'phone-portrait-outline',
  'shirt-outline', 'bag-outline', 'game-controller-outline', 'musical-notes-outline',
  'paw-outline', 'briefcase-outline', 'receipt-outline', 'flash-outline',
  'water-outline', 'construct-outline', 'trending-up-outline', 'ellipsis-horizontal-outline'
];
const COLORS = ['#557CF5','#36BC91','#F5A623','#EF7388','#8B7CF6','#4B9CF5','#EC81CF','#2CB8C5','#8894A7','#F97316','#84CC16','#14B8A6','#6366F1','#A855F7','#64748B','#DC2626'];
const safeIcon = (name: string): IconName => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, name) ? name as IconName : 'pricetag-outline';

export default function CategoriesScreen() {
  const router = useRouter();
  const { colors: c, greek, language } = usePreferences();
  const tr = (el: string, en: string) => greek ? el : en;
  const [type, setType] = useState<TransactionType>('expense');
  const [categories, setCategories] = useState<Category[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconName>('pricetag-outline');
  const [color, setColor] = useState(COLORS[0]);
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState<{ category: Category; action: Action } | null>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const lock = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setLoadError(false);
    try {
      const result = await getCategories(undefined, true);
      const entries = await Promise.all(result.map(async item =>
        [item.id, await getCategoryTransactionCount(item.id)] as const
      ));
      if (current !== request.current) return;
      setCategories(result);
      setCounts(Object.fromEntries(entries));
    } catch (error) {
      if (current === request.current) setLoadError(true);
      console.error('[CATEGORIES]', error);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current++; };
  }, [load]));

  const defaults = categories.filter(x => x.type === type && x.isDefault);
  const custom = categories.filter(x => x.type === type && !x.isDefault && !x.isArchived);
  const archived = categories.filter(x => x.type === type && !x.isDefault && x.isArchived);

  function openEditor(item?: Category) {
    if (lock.current) return;
    setEditing(item ?? null);
    setName(item?.name ?? '');
    setIcon(safeIcon(item?.icon ?? 'pricetag-outline'));
    setColor(item?.color ?? COLORS[0]);
    setFormError('');
    setEditor(true);
  }

  async function save() {
    if (lock.current) return;
    if (name.trim().length < 2 || name.trim().length > 40) {
      setFormError(tr('Το όνομα πρέπει να έχει 2–40 χαρακτήρες.', 'Name must contain 2–40 characters.'));
      return;
    }
    lock.current = true;
    setBusy(true);
    setFormError('');
    try {
      const input = { type: editing?.type ?? type, name: name.trim(), icon, color };
      if (editing) await updateCategory(editing.id, input);
      else await createCategory(input);
      setEditor(false);
      setNotice({ message: editing ? tr('Η κατηγορία ενημερώθηκε.', 'Category updated.') : tr('Η κατηγορία δημιουργήθηκε.', 'Category created.'), error: false });
      await load();
    } catch (error) {
      setFormError(translateError(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirmAction() {
    if (!confirmation || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const { category, action } = confirmation;
      if (action === 'archive') await archiveCategory(category.id);
      else await restoreCategory(category.id);
      setConfirmation(null);
      setNotice({ message: action === 'archive' ? tr('Η κατηγορία αρχειοθετήθηκε.', 'Category archived.') : tr('Η κατηγορία επαναφέρθηκε.', 'Category restored.'), error: false });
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

  function renderCategory(item: Category) {
    return (
      <View key={item.id} style={[s.category, card]}>
        <View style={[s.iconBox, { backgroundColor: `${item.color}22` }]}>
          <Ionicons name={safeIcon(item.icon)} size={24} color={item.color} />
        </View>
        <View style={s.flex}>
          <Text style={[s.name, { color: c.text }]}>{getCategoryLabel(item, language)}</Text>
          <Text style={[s.small, { color: c.muted }]}>
            {counts[item.id] ?? 0} {tr('συναλλαγές', 'transactions')}
          </Text>
        </View>
        {item.isDefault ? (
          <Ionicons name="lock-closed-outline" size={17} color={c.muted} />
        ) : item.isArchived ? (
          <Pressable disabled={busy} onPress={() => setConfirmation({ category: item, action: 'restore' })} style={[s.action, { backgroundColor: c.incomeSoft }]}>
            <Ionicons name="refresh-outline" size={20} color={c.income} />
          </Pressable>
        ) : (
          <View style={s.row}>
            <Pressable disabled={busy} onPress={() => openEditor(item)} style={[s.action, { backgroundColor: c.accentSoft }]}>
              <Ionicons name="create-outline" size={20} color={c.accent} />
            </Pressable>
            <Pressable disabled={busy} onPress={() => setConfirmation({ category: item, action: 'archive' })} style={[s.action, { backgroundColor: c.dangerSoft }]}>
              <Ionicons name="archive-outline" size={20} color={c.danger} />
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[s.container, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.content}>
          <View style={s.header}>
            <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/settings')} style={[s.back, card]}>
              <Ionicons name="arrow-back" size={23} color={c.text} />
            </Pressable>
            <View style={s.flex}>
              <Text style={[s.title, { color: c.text }]}>{tr('Κατηγορίες', 'Categories')}</Text>
              <Text style={[s.small, { color: c.muted }]}>{tr('Οργάνωσε τα οικονομικά σου', 'Organize your finances')}</Text>
            </View>
            <Pressable disabled={busy || loading || loadError} onPress={() => openEditor()} style={[s.back, { backgroundColor: c.accent }]}>
              <Ionicons name="add" size={28} color="#FFF" />
            </Pressable>
          </View>

          <View style={[s.selector, card]}>
            {(['expense', 'income'] as TransactionType[]).map(item => {
              const active = type === item;
              const tint = item === 'income' ? c.income : c.expense;
              return (
                <Pressable key={item} onPress={() => setType(item)} style={[s.tab, { backgroundColor: active ? item === 'income' ? c.incomeSoft : c.expenseSoft : 'transparent' }]}>
                  <Ionicons name={item === 'income' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'} size={22} color={active ? tint : c.muted} />
                  <Text style={{ color: active ? tint : c.muted, fontWeight: '600' }}>{item === 'income' ? tr('Έσοδα', 'Income') : tr('Έξοδα', 'Expenses')}</Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? <ActivityIndicator size="large" color={c.accent} style={{ margin: 35 }} /> : loadError ? (
            <Pressable onPress={load} style={[s.empty, card]}>
              <Ionicons name="refresh-outline" size={30} color={c.danger} />
              <Text style={{ color: c.danger }}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.', 'Loading failed. Try again.')}</Text>
            </Pressable>
          ) : (
            <>
              <View style={s.sectionHeader}>
                <Text style={[s.section, { color: c.text }]}>{tr('Προσωπικές κατηγορίες', 'Custom categories')}</Text>
                <Text style={{ color: c.muted }}>{custom.length}</Text>
              </View>
              {custom.map(renderCategory)}
              {custom.length === 0 && (
                <View style={[s.empty, card]}>
                  <Ionicons name="albums-outline" size={38} color={c.accent} />
                  <Text style={{ color: c.muted, textAlign: 'center' }}>{tr('Δεν έχεις δημιουργήσει προσωπικές κατηγορίες.', 'You have no custom categories yet.')}</Text>
                </View>
              )}
              <Pressable disabled={busy} onPress={() => openEditor()} style={[s.button, { backgroundColor: c.accent }]}>
                <Ionicons name="add-circle-outline" size={22} color="#FFF" />
                <Text style={s.buttonText}>{tr('Νέα κατηγορία', 'New category')}</Text>
              </Pressable>

              <View style={s.sectionHeader}>
                <Text style={[s.section, { color: c.text }]}>{tr('Προεπιλεγμένες κατηγορίες', 'Default categories')}</Text>
                <Text style={{ color: c.muted }}>{defaults.length}</Text>
              </View>
              {defaults.map(renderCategory)}
              <Text style={[s.small, { color: c.muted, marginVertical: 10 }]}>{tr('Οι προεπιλεγμένες κατηγορίες δεν τροποποιούνται.', 'Default categories cannot be modified.')}</Text>

              <Pressable onPress={() => setShowArchived(!showArchived)} style={[s.category, card, { marginTop: 20 }]}>
                <Ionicons name="archive-outline" size={23} color={c.muted} />
                <Text style={[s.flex, s.name, { color: c.text }]}>{tr('Αρχειοθετημένες', 'Archived')} ({archived.length})</Text>
                <Ionicons name={showArchived ? 'chevron-up' : 'chevron-down'} size={20} color={c.muted} />
              </Pressable>
              {showArchived && archived.map(renderCategory)}
              {showArchived && archived.length === 0 && <Text style={[s.small, { color: c.muted, padding: 15 }]}>{tr('Δεν υπάρχουν αρχειοθετημένες κατηγορίες.', 'No archived categories.')}</Text>}
            </>
          )}
          <Text style={[s.footer, { color: c.muted }]}>Expenses Calculator · Made by Silia</Text>
        </View>
      </ScrollView>

      <Modal visible={editor} transparent animationType="fade" onRequestClose={() => { if (!busy) setEditor(false); }}>
        <View style={[s.overlay, { backgroundColor: c.overlay }]}>
          <View style={[s.modal, card]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={s.row}>
                <Text style={[s.section, s.flex, { color: c.text }]}>{editing ? tr('Επεξεργασία κατηγορίας', 'Edit category') : tr('Νέα κατηγορία', 'New category')}</Text>
                <Pressable disabled={busy} onPress={() => setEditor(false)}><Ionicons name="close" size={26} color={c.muted} /></Pressable>
              </View>
              <View style={[s.preview, { backgroundColor: c.input }]}>
                <View style={[s.previewIcon, { backgroundColor: `${color}22` }]}>
                  <Ionicons name={icon} size={34} color={color} />
                </View>
                <Text style={[s.name, { color: c.text }]}>{name.trim() || tr('Προεπισκόπηση', 'Preview')}</Text>
                <Text style={[s.small, { color: c.muted }]}>{type === 'income' ? tr('Έσοδο', 'Income') : tr('Έξοδο', 'Expense')}</Text>
              </View>
              <Text style={[s.label, { color: c.text }]}>{tr('Όνομα κατηγορίας', 'Category name')}</Text>
              <TextInput value={name} onChangeText={setName} maxLength={40} editable={!busy} placeholder={tr('π.χ. Κατοικίδια', 'e.g. Pets')} placeholderTextColor={c.muted} style={[s.input, inputStyle]} />
              <Text style={[s.label, { color: c.text }]}>{tr('Χρώμα', 'Color')}</Text>
              <View style={s.grid}>
                {COLORS.map(item => (
                  <Pressable key={item} disabled={busy} onPress={() => setColor(item)} style={[s.color, { backgroundColor: item, borderColor: color === item ? c.text : 'transparent' }]}>
                    {color === item && <Ionicons name="checkmark" size={21} color="#FFF" />}
                  </Pressable>
                ))}
              </View>
              <Text style={[s.label, { color: c.text }]}>{tr('Εικονίδιο', 'Icon')}</Text>
              <View style={s.grid}>
                {ICONS.map(item => (
                  <Pressable key={item} disabled={busy} onPress={() => setIcon(item)} style={[s.iconChoice, { backgroundColor: icon === item ? `${color}22` : c.input, borderColor: icon === item ? color : c.border }]}>
                    <Ionicons name={item} size={24} color={icon === item ? color : c.muted} />
                  </Pressable>
                ))}
              </View>
              {!!formError && <Text style={{ color: c.danger, marginVertical: 12 }}>{formError}</Text>}
              <Pressable disabled={busy} onPress={save} style={[s.button, { backgroundColor: c.accent, marginTop: 22 }]}>
                {busy ? <ActivityIndicator color="#FFF" /> : <Ionicons name="checkmark-circle-outline" size={22} color="#FFF" />}
                <Text style={s.buttonText}>{tr('Αποθήκευση', 'Save')}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={confirmation !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirmation(null); }}>
        <View style={[s.overlay, { backgroundColor: c.overlay }]}>
          <View style={[s.modal, card]}>
            <Ionicons name={confirmation?.action === 'archive' ? 'archive-outline' : 'refresh-circle-outline'} size={48} color={confirmation?.action === 'archive' ? c.danger : c.income} style={{ alignSelf: 'center' }} />
            <Text style={[s.modalTitle, { color: c.text }]}>{confirmation?.action === 'archive' ? tr('Αρχειοθέτηση κατηγορίας;', 'Archive category?') : tr('Επαναφορά κατηγορίας;', 'Restore category?')}</Text>
            <Text style={[s.message, { color: c.muted }]}>{confirmation?.category.name}</Text>
            <Text style={[s.message, { color: c.muted }]}>
              {confirmation?.action === 'archive' ? tr('Οι υπάρχουσες συναλλαγές διατηρούνται. Οι επαναλαμβανόμενες συναλλαγές της κατηγορίας θα τεθούν σε παύση.', 'Existing transactions remain. Recurring transactions using this category will be paused.') : tr('Η κατηγορία θα είναι ξανά διαθέσιμη. Οι επαναλαμβανόμενες συναλλαγές παραμένουν σε παύση.', 'The category will be available again. Paused recurring transactions remain paused.')}
            </Text>
            <Pressable disabled={busy} onPress={confirmAction} style={[s.button, { backgroundColor: confirmation?.action === 'archive' ? c.danger : c.income, marginTop: 20 }]}>
              {busy && <ActivityIndicator color="#FFF" />}
              <Text style={s.buttonText}>{tr('Επιβεβαίωση', 'Confirm')}</Text>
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
            <Pressable onPress={() => setNotice(null)} style={[s.button, { backgroundColor: c.accent, marginTop: 20 }]}>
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
  title: { fontSize: 26, fontWeight: '700' },
  small: { fontSize: 12, marginTop: 5, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selector: { flexDirection: 'row', borderRadius: 18, padding: 6, gap: 6, marginBottom: 25 },
  tab: { flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 13 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, marginTop: 10 },
  section: { fontSize: 17, fontWeight: '700' },
  category: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 17, borderWidth: 1, marginBottom: 9 },
  iconBox: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, fontWeight: '600' },
  action: { width: 35, height: 35, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  empty: { padding: 25, borderRadius: 18, alignItems: 'center', gap: 12, marginBottom: 14 },
  button: { minHeight: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 12 },
  buttonText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  footer: { fontSize: 11, textAlign: 'center', marginTop: 30 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  modal: { width: '100%', maxWidth: 480, maxHeight: '90%', borderRadius: 24, borderWidth: 1, padding: 22 },
  preview: { alignItems: 'center', padding: 18, borderRadius: 17, marginVertical: 18 },
  previewIcon: { width: 65, height: 65, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 12, marginTop: 15 },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 50, padding: 13, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  color: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  iconChoice: { width: 43, height: 43, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 15 },
  message: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 12 }
});