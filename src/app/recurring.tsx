import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { createRecurringTransaction, deleteRecurringTransaction, getCategories, getRecurringTransactions, processRecurringTransactions, setRecurringStatus, updateRecurringTransaction } from '../database/expensesdb';
import { translateError, translateFrequency } from '../locales/i18n';
import type { Category, RecurringFrequency, RecurringTransaction, TransactionType } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type Action = 'pause' | 'resume' | 'delete';
const FREQUENCIES: RecurringFrequency[] = ['daily','weekly','biweekly','monthly','quarterly','yearly'];
const safeIcon = (name: string): IconName => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap,name) ? name as IconName : 'repeat-outline';

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d] = value.split('-').map(Number);
  const date = new Date(y,m-1,d);
  return y >= 1900 && y <= 9999 && date.getFullYear() === y && date.getMonth() === m-1 && date.getDate() === d;
}

export default function RecurringScreen() {
  const router = useRouter();
  const { colors:c, greek, language, currencySymbol, formatMoney, formatDate } = usePreferences();
  const tr = (el:string,en:string) => greek ? el : en;
  const [items,setItems] = useState<RecurringTransaction[]>([]);
  const [categories,setCategories] = useState<Category[]>([]);
  const [loading,setLoading] = useState(true);
  const [loadError,setLoadError] = useState(false);
  const [busy,setBusy] = useState(false);
  const [filter,setFilter] = useState<'all'|'expense'|'income'>('all');
  const [editor,setEditor] = useState(false);
  const [editing,setEditing] = useState<RecurringTransaction|null>(null);
  const [type,setType] = useState<TransactionType>('expense');
  const [amount,setAmount] = useState('');
  const [categoryId,setCategoryId] = useState('');
  const [description,setDescription] = useState('');
  const [frequency,setFrequency] = useState<RecurringFrequency>('monthly');
  const [startDate,setStartDate] = useState(today);
  const [endDate,setEndDate] = useState('');
  const [formError,setFormError] = useState('');
  const [confirmation,setConfirmation] = useState<{item:RecurringTransaction;action:Action}|null>(null);
  const [notice,setNotice] = useState<{message:string;error:boolean}|null>(null);
  const lock = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setLoadError(false);
    try {
      const [rules,cats] = await Promise.all([getRecurringTransactions(),getCategories(undefined,true)]);
      if (current !== request.current) return;
      setItems(rules);
      setCategories(cats);
    } catch (error) {
      if (current === request.current) setLoadError(true);
      console.error('[RECURRING]',error);
    } finally {
      if (current === request.current) setLoading(false);
    }
  },[]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current++; };
  },[load]));

  const active = items.filter(x => x.status === 'active');
  const paused = items.filter(x => x.status === 'paused');
  const completed = items.filter(x => x.status === 'completed');
  const filtered = items.filter(x => filter === 'all' || x.type === filter);
  const availableCategories = categories.filter(x => x.type === type && !x.isArchived);
  const dueCount = active.filter(x => x.nextRunDate && x.nextRunDate <= today()).length;

  function monthlyEquivalent(item:RecurringTransaction) {
    const factors:Record<RecurringFrequency,number> = {
      daily:365/12,weekly:52/12,biweekly:26/12,monthly:1,quarterly:1/3,yearly:1/12
    };
    return item.amount*factors[item.frequency];
  }

  const monthlyIncome = active.filter(x => x.type === 'income').reduce((sum,x) => sum+monthlyEquivalent(x),0);
  const monthlyExpenses = active.filter(x => x.type === 'expense').reduce((sum,x) => sum+monthlyEquivalent(x),0);

  function openEditor(item?:RecurringTransaction) {
    if (lock.current) return;
    const kind = item?.type ?? (filter === 'income' ? 'income' : 'expense');
    setEditing(item ?? null);
    setType(kind);
    setAmount(item ? item.amount.toFixed(2) : '');
    setCategoryId(item?.categoryId ?? categories.find(x => x.type === kind && !x.isArchived)?.id ?? '');
    setDescription(item?.description ?? '');
    setFrequency(item?.frequency ?? 'monthly');
    setStartDate(item?.startDate ?? today());
    setEndDate(item?.endDate ?? '');
    setFormError('');
    setEditor(true);
  }

  function changeType(kind:TransactionType) {
    setType(kind);
    setCategoryId(categories.find(x => x.type === kind && !x.isArchived)?.id ?? '');
    setFormError('');
  }

  async function save() {
    if (lock.current) return;
    const normalized = amount.trim().replace(',','.');
    const value = Number(normalized);
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized) || !Number.isFinite(value) || value <= 0 || !Number.isSafeInteger(Math.round(value*100)))
      return setFormError(tr('Εισάγετε έγκυρο ποσό.','Enter a valid amount.'));
    if (!availableCategories.some(x => x.id === categoryId))
      return setFormError(tr('Επιλέξτε ενεργή κατηγορία.','Select an active category.'));
    if (!validDate(startDate) || (endDate && (!validDate(endDate) || endDate < startDate)))
      return setFormError(tr('Ελέγξτε τις ημερομηνίες έναρξης και λήξης.','Check start and end dates.'));
    lock.current = true;
    setBusy(true);
    setFormError('');
    try {
      const input = {type,amount:value,categoryId,description:description.trim(),frequency,startDate,endDate:endDate || null};
      if (editing) await updateRecurringTransaction(editing.id,input);
      else await createRecurringTransaction(input);
      setEditor(false);
      setNotice({message:editing ? tr('Η συναλλαγή ενημερώθηκε.','Recurring transaction updated.') : tr('Η επαναλαμβανόμενη συναλλαγή δημιουργήθηκε.','Recurring transaction created.'),error:false});
      await load();
    } catch (error) {
      setFormError(translateError(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function processNow() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await processRecurringTransactions(today());
      setNotice({
        message:result.failed > 0
          ? tr(`Δημιουργήθηκαν ${result.created} συναλλαγές. Αποτυχίες: ${result.failed}.`,`Created ${result.created} transactions. Failures: ${result.failed}.`)
          : result.created > 0
            ? tr(`Δημιουργήθηκαν ${result.created} συναλλαγές.`,`Created ${result.created} transactions.`)
            : tr('Δεν υπάρχουν εκκρεμείς συναλλαγές.','No pending transactions.'),
        error:result.failed > 0
      });
      await load();
    } catch (error) {
      setNotice({message:translateError(error),error:true});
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
      const {item,action} = confirmation;
      if (action === 'delete') await deleteRecurringTransaction(item.id);
      else await setRecurringStatus(item.id,action === 'pause' ? 'paused' : 'active');
      setConfirmation(null);
      setNotice({message:tr('Η ενέργεια ολοκληρώθηκε.','Action completed successfully.'),error:false});
      await load();
    } catch (error) {
      setConfirmation(null);
      setNotice({message:translateError(error),error:true});
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const card = {backgroundColor:c.card,borderColor:c.border};
  const inputStyle = {backgroundColor:c.input,borderColor:c.border,color:c.text};

  function button(label:string,onPress:()=>void,tint=c.accent,icon?:IconName) {
    return <Pressable disabled={busy} onPress={onPress} style={[s.button,{backgroundColor:tint,opacity:busy ? 0.5 : 1}]}>
      {icon && <Ionicons name={icon} size={21} color="#FFF"/>}
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>;
  }

  function actionButton(icon:IconName,tint:string,onPress:()=>void) {
    return <Pressable disabled={busy} onPress={onPress} style={[s.action,{backgroundColor:`${tint}18`}]}>
      <Ionicons name={icon} size={20} color={tint}/>
    </Pressable>;
  }

  function renderItem(item:RecurringTransaction) {
    const category = categories.find(x => x.id === item.categoryId);
    const income = item.type === 'income';
    const tint = income ? c.income : c.expense;
    const statusColor = item.status === 'active' ? c.income : item.status === 'paused' ? c.warning : c.muted;
    const overdue = item.status === 'active' && !!item.nextRunDate && item.nextRunDate <= today();
    return <View key={item.id} style={[s.card,card]}>
      <View style={s.row}>
        <View style={[s.iconBox,{backgroundColor:`${category?.color ?? tint}22`}]}>
          <Ionicons name={safeIcon(category?.icon ?? 'repeat-outline')} size={26} color={category?.color ?? tint}/>
        </View>
        <View style={s.flex}>
          <Text style={[s.label,{color:c.text}]}>{category ? getCategoryLabel(category,language) : item.category}</Text>
          <Text style={[s.small,{color:c.muted}]}>{translateFrequency(item.frequency)}</Text>
        </View>
        <Text style={[s.amount,{color:tint}]}>{income ? '+' : '-'}{formatMoney(item.amount)}</Text>
      </View>
      {!!item.description && <Text style={[s.small,{color:c.muted,marginTop:12}]}>{item.description}</Text>}
      <View style={[s.row,{marginTop:15,justifyContent:'space-between',flexWrap:'wrap'}]}>
        <View style={[s.status,{backgroundColor:`${statusColor}18`}]}>
          <Ionicons name={item.status === 'active' ? 'checkmark-circle-outline' : item.status === 'paused' ? 'pause-circle-outline' : 'flag-outline'} size={17} color={statusColor}/>
          <Text style={{color:statusColor,fontSize:12,fontWeight:'600'}}>
            {item.status === 'active' ? tr('Ενεργή','Active') : item.status === 'paused' ? tr('Σε παύση','Paused') : tr('Ολοκληρωμένη','Completed')}
          </Text>
        </View>
        {overdue && <Text style={{color:c.warning,fontSize:12,fontWeight:'600'}}>{tr('Εκκρεμεί εκτέλεση','Execution pending')}</Text>}
      </View>
      <View style={[s.details,{borderColor:c.border}]}>
        {[
          {label:tr('Έναρξη','Start date'),value:formatDate(item.startDate)},
          {label:tr('Λήξη','End date'),value:item.endDate ? formatDate(item.endDate) : tr('Χωρίς λήξη','No end date')},
          {label:tr('Επόμενη εκτέλεση','Next run'),value:item.nextRunDate ? formatDate(item.nextRunDate) : '—'},
          {label:tr('Τελευταία εκτέλεση','Last run'),value:item.lastRunDate ? formatDate(item.lastRunDate) : tr('Ποτέ','Never')}
        ].map((entry,index) => <View key={index} style={[s.row,{justifyContent:'space-between',marginBottom:8}]}>
          <Text style={[s.small,{color:c.muted}]}>{entry.label}</Text>
          <Text style={[s.small,{color:c.text,fontWeight:'600'}]}>{entry.value}</Text>
        </View>)}
      </View>
      {category?.isArchived && <Text style={[s.small,{color:c.warning,marginBottom:12}]}>{tr('Η κατηγορία έχει αρχειοθετηθεί.','Category is archived.')}</Text>}
      <View style={[s.row,{justifyContent:'flex-end'}]}>
        {actionButton('create-outline',c.accent,() => openEditor(item))}
        {item.status === 'active' && actionButton('pause-outline',c.warning,() => setConfirmation({item,action:'pause'}))}
        {item.status === 'paused' && !category?.isArchived && actionButton('play-outline',c.income,() => setConfirmation({item,action:'resume'}))}
        {actionButton('trash-outline',c.danger,() => setConfirmation({item,action:'delete'}))}
      </View>
    </View>;
  }

  return <View style={[s.container,{backgroundColor:c.background}]}>
    <Stack.Screen options={{headerShown:false}}/>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={s.content}>
        <View style={s.header}>
          <Pressable onPress={() => {if (router.canGoBack()) router.back(); else router.replace('/');}} style={[s.back,card]}>
            <Ionicons name="arrow-back" size={23} color={c.text}/>
          </Pressable>
          <View style={s.flex}>
            <Text style={[s.title,{color:c.text}]}>{tr('Επαναλαμβανόμενες','Recurring')}</Text>
            <Text style={[s.small,{color:c.muted}]}>{tr('Αυτόματα έσοδα και έξοδα','Automatic income and expenses')}</Text>
          </View>
          <Pressable disabled={busy || loading || loadError} onPress={() => openEditor()} style={[s.back,{backgroundColor:c.accent}]}>
            <Ionicons name="add" size={28} color="#FFF"/>
          </Pressable>
        </View>

        {loading ? <ActivityIndicator size="large" color={c.accent} style={{margin:40}}/> : loadError ? (
          <Pressable onPress={load} style={[s.empty,card]}>
            <Ionicons name="refresh-outline" size={36} color={c.danger}/>
            <Text style={{color:c.danger}}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.','Loading failed. Try again.')}</Text>
          </Pressable>
        ) : <>
          <View style={[s.card,card]}>
            <Text style={[s.section,{color:c.text}]}>{tr('Μηνιαία εκτίμηση','Monthly estimate')}</Text>
            <View style={s.row}>
              <View style={[s.stat,{backgroundColor:c.incomeSoft}]}>
                <Ionicons name="arrow-down-circle-outline" size={26} color={c.income}/>
                <Text style={[s.small,{color:c.muted}]}>{tr('Έσοδα','Income')}</Text>
                <Text style={[s.amount,{color:c.income}]}>{formatMoney(monthlyIncome)}</Text>
              </View>
              <View style={[s.stat,{backgroundColor:c.expenseSoft}]}>
                <Ionicons name="arrow-up-circle-outline" size={26} color={c.expense}/>
                <Text style={[s.small,{color:c.muted}]}>{tr('Έξοδα','Expenses')}</Text>
                <Text style={[s.amount,{color:c.expense}]}>{formatMoney(monthlyExpenses)}</Text>
              </View>
            </View>
            <View style={[s.row,{justifyContent:'space-between',marginTop:16}]}>
              <Text style={{color:c.muted}}>{tr('Εκτιμώμενο υπόλοιπο','Estimated balance')}</Text>
              <Text style={[s.amount,{color:monthlyIncome >= monthlyExpenses ? c.income : c.expense}]}>{formatMoney(monthlyIncome-monthlyExpenses)}</Text>
            </View>
          </View>

          <View style={[s.row,{marginBottom:20}]}>
            {[
              {label:tr('Ενεργές','Active'),value:active.length,color:c.income},
              {label:tr('Σε παύση','Paused'),value:paused.length,color:c.warning},
              {label:tr('Ολοκληρωμένες','Completed'),value:completed.length,color:c.accent}
            ].map(item => <View key={item.label} style={[s.stat,card,{borderWidth:1}]}>
              <Text style={{color:item.color,fontSize:24,fontWeight:'700'}}>{item.value}</Text>
              <Text style={[s.small,{color:c.muted,textAlign:'center'}]}>{item.label}</Text>
            </View>)}
          </View>

          <View style={[s.card,card]}>
            <View style={s.row}>
              <Ionicons name="sync-outline" size={28} color={c.accent}/>
              <View style={s.flex}>
                <Text style={[s.label,{color:c.text}]}>{tr('Εκκρεμείς συναλλαγές','Pending transactions')}</Text>
                <Text style={[s.small,{color:c.muted}]}>{dueCount} {tr('κανόνες προς εκτέλεση','rules due')}</Text>
              </View>
            </View>
            <View style={{marginTop:15}}>
              {button(tr('Εκτέλεση τώρα','Process now'),processNow,c.accent,'play-circle-outline')}
            </View>
            {busy && <ActivityIndicator color={c.accent}/>}
          </View>

          <View style={[s.selector,card]}>
            {(['all','expense','income'] as const).map(item => <Pressable key={item} onPress={() => setFilter(item)} style={[s.tab,{backgroundColor:filter === item ? c.accentSoft : 'transparent'}]}>
              <Text style={{color:filter === item ? c.accent : c.muted,fontWeight:'600'}}>
                {item === 'all' ? tr('Όλες','All') : item === 'income' ? tr('Έσοδα','Income') : tr('Έξοδα','Expenses')}
              </Text>
            </Pressable>)}
          </View>

          {filtered.map(renderItem)}
          {filtered.length === 0 && <View style={[s.empty,card]}>
            <Ionicons name="repeat-outline" size={45} color={c.accent}/>
            <Text style={{color:c.muted,textAlign:'center'}}>{tr('Δεν υπάρχουν επαναλαμβανόμενες συναλλαγές.','No recurring transactions.')}</Text>
          </View>}
          {button(tr('Νέα επαναλαμβανόμενη συναλλαγή','New recurring transaction'),() => openEditor(),c.accent,'add-circle-outline')}
          <View style={[s.info,{backgroundColor:c.accentSoft}]}>
            <Ionicons name="information-circle-outline" size={25} color={c.accent}/>
            <Text style={[s.flex,s.small,{color:c.text}]}>{tr('Οι συναλλαγές δημιουργούνται όταν χρησιμοποιείς την εφαρμογή. Δεν απαιτείται σύνδεση στο διαδίκτυο ή server.','Transactions are generated when you use the app. No internet connection or server is required.')}</Text>
          </View>
        </>}
        <Text style={[s.footer,{color:c.muted}]}>Expenses Calculator · Made by Silia</Text>
      </View>
    </ScrollView>

    <Modal visible={editor} transparent animationType="fade" onRequestClose={() => {if (!busy) setEditor(false);}}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={s.row}>
              <Text style={[s.section,s.flex,{color:c.text,marginBottom:0}]}>{editing ? tr('Επεξεργασία συναλλαγής','Edit recurring transaction') : tr('Νέα συναλλαγή','New recurring transaction')}</Text>
              <Pressable disabled={busy} onPress={() => setEditor(false)}><Ionicons name="close" size={26} color={c.muted}/></Pressable>
            </View>
            <View style={[s.selector,{backgroundColor:c.input,marginTop:20}]}>
              {(['expense','income'] as TransactionType[]).map(item => <Pressable key={item} disabled={busy} onPress={() => changeType(item)} style={[s.tab,{backgroundColor:type === item ? item === 'income' ? c.incomeSoft : c.expenseSoft : 'transparent'}]}>
                <Text style={{color:type === item ? item === 'income' ? c.income : c.expense : c.muted,fontWeight:'700'}}>{item === 'income' ? tr('Έσοδο','Income') : tr('Έξοδο','Expense')}</Text>
              </Pressable>)}
            </View>
            <Text style={[s.field,{color:c.text}]}>{tr('Ποσό','Amount')} ({currencySymbol})</Text>
            <TextInput value={amount} onChangeText={setAmount} editable={!busy} keyboardType="decimal-pad" maxLength={18} placeholder="0.00" placeholderTextColor={c.muted} style={[s.input,inputStyle,{fontSize:25,fontWeight:'700'}]}/>
            <Text style={[s.field,{color:c.text}]}>{tr('Κατηγορία','Category')}</Text>
            <View style={s.grid}>
              {availableCategories.map(item => <Pressable key={item.id} disabled={busy} onPress={() => setCategoryId(item.id)} style={[s.category,{backgroundColor:categoryId === item.id ? c.accentSoft : c.input,borderColor:categoryId === item.id ? c.accent : c.border}]}>
                <Ionicons name={safeIcon(item.icon)} size={25} color={item.color}/>
                <Text style={{color:c.text,fontSize:12,textAlign:'center'}}>{getCategoryLabel(item,language)}</Text>
              </Pressable>)}
            </View>
            <Text style={[s.field,{color:c.text}]}>{tr('Συχνότητα','Frequency')}</Text>
            <View style={s.grid}>
              {FREQUENCIES.map(item => <Pressable key={item} disabled={busy} onPress={() => setFrequency(item)} style={[s.frequency,{backgroundColor:frequency === item ? c.accentSoft : c.input,borderColor:frequency === item ? c.accent : c.border}]}>
                <Text style={{color:frequency === item ? c.accent : c.muted,fontWeight:'600',textAlign:'center'}}>{translateFrequency(item)}</Text>
              </Pressable>)}
            </View>
            <Text style={[s.field,{color:c.text}]}>{tr('Ημερομηνία έναρξης','Start date')}</Text>
            <TextInput value={startDate} onChangeText={setStartDate} editable={!busy} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
            <Text style={[s.field,{color:c.text}]}>{tr('Ημερομηνία λήξης (προαιρετικά)','End date (optional)')}</Text>
            <TextInput value={endDate} onChangeText={setEndDate} editable={!busy} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
            <Text style={[s.small,{color:c.muted}]}>{tr('Αφήστε κενό για συναλλαγή χωρίς λήξη.','Leave empty for no end date.')}</Text>
            <Text style={[s.field,{color:c.text}]}>{tr('Σημειώσεις','Notes')}</Text>
            <TextInput value={description} onChangeText={setDescription} editable={!busy} multiline maxLength={1000} placeholder={tr('Προαιρετική περιγραφή','Optional description')} placeholderTextColor={c.muted} style={[s.input,inputStyle,{minHeight:80,textAlignVertical:'top'}]}/>
            {!!formError && <Text style={{color:c.danger,marginTop:14}}>{formError}</Text>}
            <View style={{marginTop:22}}>
              {button(tr('Αποθήκευση','Save'),save,c.accent,'checkmark-circle-outline')}
              <Pressable disabled={busy} onPress={() => setEditor(false)} style={[s.button,{backgroundColor:c.input}]}>
                <Text style={[s.buttonText,{color:c.text}]}>{tr('Ακύρωση','Cancel')}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>

    <Modal visible={confirmation !== null} transparent animationType="fade" onRequestClose={() => {if (!busy) setConfirmation(null);}}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <Ionicons name={confirmation?.action === 'delete' ? 'trash-outline' : confirmation?.action === 'pause' ? 'pause-circle-outline' : 'play-circle-outline'} size={50} color={confirmation?.action === 'delete' ? c.danger : c.accent} style={{alignSelf:'center'}}/>
          <Text style={[s.modalTitle,{color:c.text}]}>
            {confirmation?.action === 'delete' ? tr('Διαγραφή συναλλαγής;','Delete recurring transaction?') : confirmation?.action === 'pause' ? tr('Παύση συναλλαγής;','Pause recurring transaction?') : tr('Επανενεργοποίηση;','Resume recurring transaction?')}
          </Text>
          <Text style={[s.message,{color:c.muted}]}>
            {confirmation?.action === 'delete' ? tr('Οι συναλλαγές που έχουν ήδη δημιουργηθεί θα διατηρηθούν.','Previously generated transactions will remain.') : confirmation?.action === 'pause' ? tr('Δεν θα δημιουργούνται νέες συναλλαγές όσο βρίσκεται σε παύση.','No new transactions will be generated while paused.') : tr('Η αυτόματη δημιουργία συναλλαγών θα ενεργοποιηθεί ξανά.','Automatic transaction generation will resume.')}
          </Text>
          <View style={{marginTop:22}}>
            {button(tr('Επιβεβαίωση','Confirm'),confirmAction,confirmation?.action === 'delete' ? c.danger : c.accent)}
            <Pressable disabled={busy} onPress={() => setConfirmation(null)} style={[s.button,{backgroundColor:c.input}]}>
              <Text style={[s.buttonText,{color:c.text}]}>{tr('Ακύρωση','Cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>

    <Modal visible={notice !== null} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <Ionicons name={notice?.error ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={52} color={notice?.error ? c.danger : c.income} style={{alignSelf:'center'}}/>
          <Text style={[s.modalTitle,{color:c.text}]}>{notice?.error ? tr('Προσοχή','Attention') : tr('Ολοκληρώθηκε','Completed')}</Text>
          <Text style={[s.message,{color:c.muted}]}>{notice?.message}</Text>
          <Pressable onPress={() => setNotice(null)} style={[s.button,{backgroundColor:c.accent,marginTop:22}]}>
            <Text style={s.buttonText}>OK</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  container:{flex:1},flex:{flex:1},
  scroll:{padding:20,paddingTop:45,paddingBottom:35},
  content:{width:'100%',maxWidth:850,alignSelf:'center'},
  header:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:25},
  back:{width:46,height:46,borderRadius:15,alignItems:'center',justifyContent:'center'},
  title:{fontSize:24,fontWeight:'700'},
  section:{fontSize:17,fontWeight:'700',marginBottom:15},
  label:{fontSize:15,fontWeight:'700'},
  small:{fontSize:12,lineHeight:18,marginTop:4},
  amount:{fontSize:18,fontWeight:'700'},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  card:{borderWidth:1,borderRadius:20,padding:17,marginBottom:16},
  stat:{flex:1,borderRadius:15,padding:12,alignItems:'center',gap:5},
  iconBox:{width:48,height:48,borderRadius:15,alignItems:'center',justifyContent:'center'},
  action:{width:36,height:36,borderRadius:11,alignItems:'center',justifyContent:'center'},
  status:{flexDirection:'row',alignItems:'center',gap:5,padding:8,borderRadius:10},
  details:{borderTopWidth:1,borderBottomWidth:1,paddingTop:14,paddingBottom:6,marginVertical:15},
  selector:{flexDirection:'row',padding:5,gap:5,borderRadius:15,marginBottom:20},
  tab:{flex:1,minHeight:44,borderRadius:11,alignItems:'center',justifyContent:'center'},
  empty:{borderRadius:18,padding:25,alignItems:'center',gap:12,marginBottom:16},
  button:{minHeight:50,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:12,marginBottom:10},
  buttonText:{color:'#FFF',fontSize:14,fontWeight:'700',textAlign:'center'},
  info:{flexDirection:'row',alignItems:'center',gap:12,borderRadius:15,padding:15,marginTop:15},
  footer:{fontSize:11,textAlign:'center',marginTop:25},
  overlay:{flex:1,alignItems:'center',justifyContent:'center',padding:18},
  modal:{width:'100%',maxWidth:480,maxHeight:'90%',borderWidth:1,borderRadius:24,padding:22},
  modalTitle:{fontSize:20,fontWeight:'700',textAlign:'center',marginTop:15},
  message:{fontSize:14,lineHeight:21,textAlign:'center',marginTop:12},
  field:{fontSize:14,fontWeight:'600',marginTop:16,marginBottom:9},
  input:{borderWidth:1,borderRadius:12,minHeight:50,padding:13,fontSize:15},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
  category:{width:'31%',minHeight:78,borderWidth:1,borderRadius:12,padding:8,alignItems:'center',justifyContent:'center',gap:6},
  frequency:{width:'48%',minHeight:45,borderWidth:1,borderRadius:11,padding:8,alignItems:'center',justifyContent:'center'}
});