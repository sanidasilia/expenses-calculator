import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { deleteTransaction, getCategories, getTransactions } from '../database/expensesdb';
import { translateError } from '../locales/i18n';
import type { Category, SortDirection, Transaction, TransactionFilterType, TransactionSortBy } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type Period = 'all' | 'month' | 'year' | 'custom';
type Filters = {
  type: TransactionFilterType;
  categoryId: string;
  period: Period;
  year: number;
  month: number;
  startDate: string;
  endDate: string;
  minAmount: string;
  maxAmount: string;
  sortBy: TransactionSortBy;
  direction: SortDirection;
};

const PAGE_SIZE = 30;
const safeIcon = (name:string):IconName => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap,name) ? name as IconName : 'wallet-outline';

function localDate(d:Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function defaultFilters():Filters {
  const d = new Date();
  return {
    type:'all',categoryId:'',period:'all',year:d.getFullYear(),
    month:d.getMonth()+1,startDate:'',endDate:'',
    minAmount:'',maxAmount:'',sortBy:'date',direction:'desc'
  };
}

function validDate(value:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d] = value.split('-').map(Number);
  const date = new Date(y,m-1,d);
  return y >= 1900 && y <= 9999 && date.getFullYear() === y && date.getMonth() === m-1 && date.getDate() === d;
}

function normalize(value:string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
}

function parseAmount(value:string) {
  return Number(value.trim().replace(',','.'));
}

export default function HistoryScreen() {
  const router = useRouter();
  const { colors:c,greek,language,formatMoney,formatDate,formatMonth,currencySymbol } = usePreferences();
  const tr = (el:string,en:string) => greek ? el : en;
  const [transactions,setTransactions] = useState<Transaction[]>([]);
  const [categories,setCategories] = useState<Category[]>([]);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [loadError,setLoadError] = useState(false);
  const [search,setSearch] = useState('');
  const [filters,setFilters] = useState<Filters>(defaultFilters);
  const [draft,setDraft] = useState<Filters>(defaultFilters);
  const [filterModal,setFilterModal] = useState(false);
  const [filterError,setFilterError] = useState('');
  const [visibleCount,setVisibleCount] = useState(PAGE_SIZE);
  const [selected,setSelected] = useState<Transaction|null>(null);
  const [deleting,setDeleting] = useState<Transaction|null>(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState<{message:string;error:boolean}|null>(null);
  const request = useRef(0);
  const lock = useRef(false);

  const load = useCallback(async (refresh=false) => {
    const current = ++request.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(false);
    try {
      const [items,cats] = await Promise.all([getTransactions(),getCategories(undefined,true)]);
      if (current !== request.current) return;
      setTransactions(items);
      setCategories(cats);
    } catch (error) {
      if (current === request.current) setLoadError(true);
      console.error('[HISTORY]',error);
    } finally {
      if (current === request.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  },[]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => {request.current++;};
  },[load]));

  const categoryMap = useMemo(() => new Map(categories.map(item => [item.id,item])),[categories]);

  function categoryName(item:Transaction) {
    const category = categoryMap.get(item.categoryId);
    return category ? getCategoryLabel(category,language) : item.category;
  }

  const filtered = useMemo(() => {
    const query = normalize(search);
    const prefix = `${filters.year}-${String(filters.month).padStart(2,'0')}`;
    const min = filters.minAmount.trim() ? parseAmount(filters.minAmount) : null;
    const max = filters.maxAmount.trim() ? parseAmount(filters.maxAmount) : null;

    return transactions.filter(item => {
      if (filters.type !== 'all' && item.type !== filters.type) return false;
      if (filters.categoryId && item.categoryId !== filters.categoryId) return false;
      if (filters.period === 'month' && !item.date.startsWith(prefix)) return false;
      if (filters.period === 'year' && !item.date.startsWith(`${filters.year}-`)) return false;
      if (filters.period === 'custom') {
        if (filters.startDate && item.date < filters.startDate) return false;
        if (filters.endDate && item.date > filters.endDate) return false;
      }
      if (min !== null && item.amountCents < Math.round(min*100)) return false;
      if (max !== null && item.amountCents > Math.round(max*100)) return false;

      if (query) {
        const category = categoryMap.get(item.categoryId);
        const label = category ? getCategoryLabel(category,language) : item.category;
        const searchable = normalize([
          label,item.category,item.description ?? '',item.date,
          item.amount.toFixed(2),item.amount.toFixed(2).replace('.',','),
          String(item.amount),item.type,
          item.type === 'income' ? 'έσοδο' : 'έξοδο'
        ].join(' '));
        if (!searchable.includes(query)) return false;
      }
      return true;
    }).sort((a,b) => {
      let result = 0;
      if (filters.sortBy === 'amount') result = a.amountCents-b.amountCents;
      else if (filters.sortBy === 'category') {
        const ca = categoryMap.get(a.categoryId);
        const cb = categoryMap.get(b.categoryId);
        result = (ca ? getCategoryLabel(ca,language) : a.category)
          .localeCompare(cb ? getCategoryLabel(cb,language) : b.category,language);
      } else if (filters.sortBy === 'createdAt') result = a.createdAt.localeCompare(b.createdAt);
      else result = a.date.localeCompare(b.date);
      if (result === 0) result = a.id-b.id;
      return filters.direction === 'asc' ? result : -result;
    });
  },[transactions,filters,search,categoryMap,language]);

  const totals = useMemo(() => {
    let income = 0,expenses = 0;
    filtered.forEach(item => {
      if (item.type === 'income') income += item.amountCents;
      else expenses += item.amountCents;
    });
    return {income:income/100,expenses:expenses/100,balance:(income-expenses)/100};
  },[filtered]);

  const visible = filtered.slice(0,visibleCount);
  const grouped = useMemo(() => {
    const groups: {date:string;items:Transaction[]}[] = [];
    visible.forEach(item => {
      const last = groups[groups.length-1];
      if (last && last.date === item.date) last.items.push(item);
      else groups.push({date:item.date,items:[item]});
    });
    return groups;
  },[visible]);

  const activeFilters = Number(filters.type !== 'all')+
    Number(!!filters.categoryId)+Number(filters.period !== 'all')+
    Number(!!filters.minAmount)+Number(!!filters.maxAmount)+
    Number(filters.sortBy !== 'date' || filters.direction !== 'desc');

  const card = {backgroundColor:c.card,borderColor:c.border};
  const inputStyle = {backgroundColor:c.input,borderColor:c.border,color:c.text};

  function updateDraft<K extends keyof Filters>(key:K,value:Filters[K]) {
    setDraft(old => ({...old,[key]:value}));
    setFilterError('');
  }

  function changeType(type:TransactionFilterType) {
    setFilters(old => {
      const category = categoryMap.get(old.categoryId);
      return {...old,type,categoryId:type !== 'all' && category?.type !== type ? '' : old.categoryId};
    });
    setVisibleCount(PAGE_SIZE);
  }

  function openFilters() {
    setDraft({...filters});
    setFilterError('');
    setFilterModal(true);
  }

  function resetFilters() {
    setFilters(defaultFilters());
    setSearch('');
    setVisibleCount(PAGE_SIZE);
  }

  function applyFilters() {
    if (draft.period === 'custom') {
      if (!draft.startDate && !draft.endDate)
        return setFilterError(tr('Εισάγετε τουλάχιστον μία ημερομηνία.','Enter at least one date.'));
      if ((draft.startDate && !validDate(draft.startDate)) || (draft.endDate && !validDate(draft.endDate)))
        return setFilterError(tr('Μη έγκυρη ημερομηνία.','Invalid date.'));
      if (draft.startDate && draft.endDate && draft.startDate > draft.endDate)
        return setFilterError(tr('Η έναρξη πρέπει να προηγείται της λήξης.','Start date must precede end date.'));
    }
    const min = draft.minAmount.trim() ? parseAmount(draft.minAmount) : null;
    const max = draft.maxAmount.trim() ? parseAmount(draft.maxAmount) : null;
    const amountPattern = /^\d+(?:[.,]\d{0,2})?$/;
    if ((min !== null && (!amountPattern.test(draft.minAmount.trim()) || !Number.isSafeInteger(Math.round(min*100)))) ||
        (max !== null && (!amountPattern.test(draft.maxAmount.trim()) || !Number.isSafeInteger(Math.round(max*100)))))
      return setFilterError(tr('Εισάγετε έγκυρα ποσά.','Enter valid amounts.'));
    if (min !== null && max !== null && min > max)
      return setFilterError(tr('Το ελάχιστο ποσό υπερβαίνει το μέγιστο.','Minimum amount exceeds maximum.'));
    setFilters({...draft});
    setVisibleCount(PAGE_SIZE);
    setFilterModal(false);
  }

  async function confirmDelete() {
    if (!deleting || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await deleteTransaction(deleting.id);
      if (!result.changes) throw new Error('TRANSACTION_NOT_FOUND');
      setDeleting(null);
      setSelected(null);
      setNotice({message:tr('Η συναλλαγή διαγράφηκε.','Transaction deleted.'),error:false});
      await load();
    } catch (error) {
      setDeleting(null);
      setNotice({message:translateError(error),error:true});
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function edit(item:Transaction) {
    setSelected(null);
    router.push({pathname:'/edit-expense',params:{id:String(item.id)}});
  }

  function button(label:string,onPress:()=>void,tint=c.accent,icon?:IconName) {
    return <Pressable disabled={busy} onPress={onPress} style={[s.button,{backgroundColor:tint,opacity:busy ? 0.5 : 1}]}>
      {icon && <Ionicons name={icon} size={20} color="#FFF"/>}
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>;
  }

  function chip(label:string,active:boolean,onPress:()=>void,tint=c.accent) {
    return <Pressable key={label} onPress={onPress} style={[s.chip,{
      backgroundColor:active ? `${tint}20` : c.input,
      borderColor:active ? tint : c.border
    }]}>
      <Text style={{color:active ? tint : c.muted,fontSize:13,fontWeight:'600'}}>{label}</Text>
    </Pressable>;
  }

  function field(label:string,value:string,onChange:(value:string)=>void,placeholder:string,numeric=false) {
    return <View style={s.flex}>
      <Text style={[s.field,{color:c.text}]}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder}
        placeholderTextColor={c.muted} keyboardType={numeric ? 'decimal-pad' : 'default'}
        maxLength={numeric ? 18 : 10} style={[s.input,inputStyle]}/>
    </View>;
  }

  function metric(label:string,value:number,tint:string,background:string,icon:IconName) {
    return <View style={[s.metric,{backgroundColor:background}]}>
      <Ionicons name={icon} size={22} color={tint}/>
      <Text style={[s.small,{color:c.muted,marginTop:8}]}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={{color:tint,fontSize:19,fontWeight:'700',marginTop:6}}>{formatMoney(value)}</Text>
    </View>;
  }

  function dateLabel(date:string) {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate()-1);
    if (date === localDate(now)) return tr('Σήμερα','Today');
    if (date === localDate(yesterday)) return tr('Χθες','Yesterday');
    return formatDate(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  }

  function transactionRow(item:Transaction) {
    const category = categoryMap.get(item.categoryId);
    const income = item.type === 'income';
    const tint = income ? c.income : c.expense;
    return <Pressable key={item.id} onPress={() => setSelected(item)} style={[s.transaction,card]}>
      <View style={[s.iconBox,{backgroundColor:`${category?.color ?? tint}22`}]}>
        <Ionicons name={safeIcon(category?.icon ?? 'wallet-outline')} size={24} color={category?.color ?? tint}/>
      </View>
      <View style={s.flex}>
        <Text numberOfLines={1} style={[s.label,{color:c.text}]}>{categoryName(item)}</Text>
        {!!item.description && <Text numberOfLines={1} style={[s.small,{color:c.muted}]}>{item.description}</Text>}
        {filters.sortBy !== 'date' && <Text style={[s.small,{color:c.muted}]}>{formatDate(item.date)}</Text>}
        {item.recurringId !== null && <View style={[s.row,{gap:4,marginTop:3}]}>
          <Ionicons name="repeat-outline" size={13} color={c.accent}/>
          <Text style={{color:c.accent,fontSize:11}}>{tr('Επαναλαμβανόμενη','Recurring')}</Text>
        </View>}
      </View>
      <View style={{alignItems:'flex-end'}}>
        <Text style={{color:tint,fontWeight:'700',fontSize:15}}>{income ? '+' : '-'}{formatMoney(item.amount)}</Text>
        <Text style={[s.small,{color:c.muted}]}>{income ? tr('Έσοδο','Income') : tr('Έξοδο','Expense')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={c.muted}/>
    </Pressable>;
  }

  return <View style={[s.container,{backgroundColor:c.background}]}>
    <Stack.Screen options={{headerShown:false}}/>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {void load(true);}} tintColor={c.accent} colors={[c.accent]}/>}>
      <View style={s.content}>
        <View style={[s.row,{marginBottom:22}]}>
          <View style={s.flex}>
            <Text style={[s.title,{color:c.text}]}>{tr('Ιστορικό','History')}</Text>
            <Text style={[s.small,{color:c.muted}]}>{tr('Όλες οι οικονομικές σου συναλλαγές','All your financial transactions')}</Text>
          </View>
          <Pressable onPress={() => router.push('/add-expense')} style={[s.action,{backgroundColor:c.accent}]}>
            <Ionicons name="add" size={28} color="#FFF"/>
          </Pressable>
        </View>

        <View style={[s.row,{marginBottom:15}]}>
          <View style={[s.search,s.flex,card]}>
            <Ionicons name="search-outline" size={22} color={c.muted}/>
            <TextInput value={search} onChangeText={value => {setSearch(value);setVisibleCount(PAGE_SIZE);}}
              placeholder={tr('Αναζήτηση συναλλαγών...','Search transactions...')}
              placeholderTextColor={c.muted} style={[s.searchInput,{color:c.text}]}/>
            {!!search && <Pressable onPress={() => {setSearch('');setVisibleCount(PAGE_SIZE);}}>
              <Ionicons name="close-circle" size={21} color={c.muted}/>
            </Pressable>}
          </View>
          <Pressable onPress={openFilters} style={[s.action,{
            backgroundColor:activeFilters > 0 ? c.accent : c.card,borderColor:c.border,borderWidth:1
          }]}>
            <Ionicons name="options-outline" size={24} color={activeFilters > 0 ? '#FFF' : c.text}/>
            {activeFilters > 0 && <View style={s.filterCount}>
              <Text style={{color:'#FFF',fontSize:10,fontWeight:'700'}}>{activeFilters}</Text>
            </View>}
          </Pressable>
        </View>

        <View style={[s.selector,card]}>
          {(['all','expense','income'] as const).map(item => {
            const tint = item === 'income' ? c.income : item === 'expense' ? c.expense : c.accent;
            return <Pressable key={item} onPress={() => changeType(item)}
              style={[s.tab,{backgroundColor:filters.type === item ? `${tint}20` : 'transparent'}]}>
              <Text style={{color:filters.type === item ? tint : c.muted,fontWeight:'600'}}>
                {item === 'all' ? tr('Όλα','All') : item === 'expense' ? tr('Έξοδα','Expenses') : tr('Έσοδα','Income')}
              </Text>
            </Pressable>;
          })}
        </View>

        {activeFilters > 0 && <View style={[s.row,{flexWrap:'wrap',marginBottom:15}]}>
          {filters.period !== 'all' && chip(
            filters.period === 'month' ? formatMonth(filters.year,filters.month) :
            filters.period === 'year' ? String(filters.year) : tr('Επιλεγμένες ημερομηνίες','Custom dates'),
            true,openFilters)}
          {!!filters.categoryId && chip(
            categoryMap.has(filters.categoryId) ? getCategoryLabel(categoryMap.get(filters.categoryId)!,language) : filters.categoryId,
            true,openFilters)}
          {(!!filters.minAmount || !!filters.maxAmount) && chip(tr('Φίλτρο ποσού','Amount filter'),true,openFilters)}
          <Pressable onPress={resetFilters} style={s.row}>
            <Ionicons name="close-circle-outline" size={17} color={c.danger}/>
            <Text style={{color:c.danger,fontSize:12}}>{tr('Καθαρισμός','Clear filters')}</Text>
          </Pressable>
        </View>}

        {loading ? <ActivityIndicator size="large" color={c.accent} style={{margin:45}}/> : loadError ?
          <Pressable onPress={() => {void load();}} style={[s.empty,card]}>
            <Ionicons name="refresh-outline" size={35} color={c.danger}/>
            <Text style={{color:c.danger}}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.','Loading failed. Try again.')}</Text>
          </Pressable> : <>
          <View style={[s.card,card]}>
            <Text style={[s.section,{color:c.text}]}>{tr('Σύνολα αποτελεσμάτων','Filtered totals')}</Text>
            <View style={s.row}>
              {metric(tr('Έσοδα','Income'),totals.income,c.income,c.incomeSoft,'arrow-down-circle-outline')}
              {metric(tr('Έξοδα','Expenses'),totals.expenses,c.expense,c.expenseSoft,'arrow-up-circle-outline')}
            </View>
            <View style={[s.row,{marginTop:16,justifyContent:'space-between'}]}>
              <Text style={{color:c.muted}}>{tr('Υπόλοιπο','Balance')}</Text>
              <Text style={{color:totals.balance >= 0 ? c.income : c.expense,fontSize:23,fontWeight:'700'}}>{formatMoney(totals.balance)}</Text>
            </View>
          </View>

          <View style={[s.row,{marginBottom:15}]}>
            <Text style={[s.section,s.flex,{color:c.text,marginBottom:0}]}>{filtered.length} {tr('συναλλαγές','transactions')}</Text>
            <Pressable onPress={() => {
              setFilters(old => ({...old,direction:old.direction === 'asc' ? 'desc' : 'asc'}));
              setVisibleCount(PAGE_SIZE);
            }} style={[s.row,{gap:5}]}>
              <Ionicons name={filters.direction === 'desc' ? 'arrow-down-outline' : 'arrow-up-outline'} size={18} color={c.accent}/>
              <Text style={{color:c.accent,fontSize:12,fontWeight:'600'}}>
                {filters.sortBy === 'amount' ? tr('Ποσό','Amount') : filters.sortBy === 'category' ? tr('Κατηγορία','Category') : tr('Ημερομηνία','Date')}
              </Text>
            </Pressable>
          </View>

          {filtered.length === 0 ? <View style={[s.empty,card]}>
            <Ionicons name="receipt-outline" size={45} color={c.accent}/>
            <Text style={[s.label,{color:c.text}]}>{tr('Δεν βρέθηκαν συναλλαγές','No transactions found')}</Text>
            <Text style={[s.small,{color:c.muted,textAlign:'center'}]}>{tr('Προσθέστε μια συναλλαγή ή αλλάξτε τα φίλτρα.','Add a transaction or change your filters.')}</Text>
            {activeFilters > 0 || !!search ? button(tr('Καθαρισμός φίλτρων','Clear filters'),resetFilters) :
              button(tr('Νέα συναλλαγή','New transaction'),() => router.push('/add-expense'),c.accent,'add-outline')}
          </View> : filters.sortBy === 'date' ? grouped.map(group => {
            const dailyIncome = group.items.filter(x => x.type === 'income').reduce((sum,x) => sum+x.amountCents,0)/100;
            const dailyExpenses = group.items.filter(x => x.type === 'expense').reduce((sum,x) => sum+x.amountCents,0)/100;
            const balance = dailyIncome-dailyExpenses;
            return <View key={group.date} style={{marginBottom:15}}>
              <View style={[s.row,{marginBottom:10}]}>
                <Text style={[s.label,s.flex,{color:c.muted,textTransform:'capitalize'}]}>{dateLabel(group.date)}</Text>
                <Text style={{color:balance >= 0 ? c.income : c.expense,fontSize:12,fontWeight:'600'}}>{formatMoney(balance)}</Text>
              </View>
              {group.items.map(transactionRow)}
            </View>;
          }) : visible.map(transactionRow)}

          {visibleCount < filtered.length && <Pressable onPress={() => setVisibleCount(old => old+PAGE_SIZE)} style={[s.button,card,{borderWidth:1,marginTop:12}]}>
            <Ionicons name="chevron-down-outline" size={20} color={c.accent}/>
            <Text style={{color:c.accent,fontWeight:'600'}}>{tr('Εμφάνιση περισσότερων','Show more')} ({filtered.length-visible.length})</Text>
          </Pressable>}
          {filtered.length > 0 && <Text style={[s.small,{color:c.muted,textAlign:'center',marginTop:12}]}>
            {tr('Εμφανίζονται','Showing')} {visible.length} {tr('από','of')} {filtered.length}
          </Text>}
        </>}
        <Text style={[s.footer,{color:c.muted}]}>Expenses Calculator · Made by Silia</Text>
      </View>
    </ScrollView>

    <Modal visible={filterModal} transparent animationType="fade" onRequestClose={() => setFilterModal(false)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={s.row}>
              <Text style={[s.section,s.flex,{color:c.text,marginBottom:0}]}>{tr('Φίλτρα και ταξινόμηση','Filters and sorting')}</Text>
              <Pressable onPress={() => setFilterModal(false)}><Ionicons name="close" size={26} color={c.muted}/></Pressable>
            </View>

            <Text style={[s.field,{color:c.text}]}>{tr('Τύπος συναλλαγής','Transaction type')}</Text>
            <View style={s.chips}>
              {(['all','expense','income'] as const).map(item => chip(
                item === 'all' ? tr('Όλα','All') : item === 'income' ? tr('Έσοδα','Income') : tr('Έξοδα','Expenses'),
                draft.type === item,() => setDraft(old => ({...old,type:item,categoryId:''})),
                item === 'income' ? c.income : item === 'expense' ? c.expense : c.accent))}
            </View>

            <Text style={[s.field,{color:c.text}]}>{tr('Χρονική περίοδος','Time period')}</Text>
            <View style={s.chips}>
              {([
                ['all',tr('Όλες','All time')],
                ['month',tr('Μήνας','Month')],
                ['year',tr('Έτος','Year')],
                ['custom',tr('Προσαρμοσμένη','Custom')]
              ] as [Period,string][]).map(([value,label]) => chip(label,draft.period === value,() => updateDraft('period',value)))}
            </View>

            {(draft.period === 'month' || draft.period === 'year') && <>
              <View style={[s.row,{justifyContent:'space-between',marginTop:16}]}>
                <Pressable onPress={() => updateDraft('year',Math.max(1900,draft.year-1))} style={s.action}>
                  <Ionicons name="chevron-back" size={23} color={c.text}/>
                </Pressable>
                <Text style={{color:c.text,fontSize:22,fontWeight:'700'}}>{draft.year}</Text>
                <Pressable onPress={() => updateDraft('year',Math.min(9999,draft.year+1))} style={s.action}>
                  <Ionicons name="chevron-forward" size={23} color={c.text}/>
                </Pressable>
              </View>
              {draft.period === 'month' && <View style={s.monthGrid}>
                {Array.from({length:12},(_,i) => i+1).map(item => {
                  const name = new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-IE',{month:'short'}).format(new Date(draft.year,item-1,1));
                  return <Pressable key={item} onPress={() => updateDraft('month',item)}
                    style={[s.monthChoice,{backgroundColor:draft.month === item ? c.accentSoft : c.input,borderColor:draft.month === item ? c.accent : c.border}]}>
                    <Text style={{color:draft.month === item ? c.accent : c.text,fontWeight:'600',textTransform:'capitalize'}}>{name}</Text>
                  </Pressable>;
                })}
              </View>}
            </>}

            {draft.period === 'custom' && <View style={s.row}>
              {field(tr('Από','From'),draft.startDate,value => updateDraft('startDate',value),'YYYY-MM-DD')}
              {field(tr('Έως','To'),draft.endDate,value => updateDraft('endDate',value),'YYYY-MM-DD')}
            </View>}

            <Text style={[s.field,{color:c.text}]}>{tr('Κατηγορία','Category')}</Text>
            <View style={s.chips}>
              {chip(tr('Όλες','All categories'),!draft.categoryId,() => updateDraft('categoryId',''))}
              {categories.filter(item => draft.type === 'all' || item.type === draft.type).map(item =>
                <Pressable key={item.id} onPress={() => updateDraft('categoryId',item.id)}
                  style={[s.chip,s.row,{backgroundColor:draft.categoryId === item.id ? `${item.color}22` : c.input,borderColor:draft.categoryId === item.id ? item.color : c.border}]}>
                  <Ionicons name={safeIcon(item.icon)} size={18} color={item.color}/>
                  <Text style={{color:c.text,fontSize:12}}>{getCategoryLabel(item,language)}{item.isArchived ? tr(' (Αρχείο)',' (Archived)') : ''}</Text>
                </Pressable>)}
            </View>

            <Text style={[s.field,{color:c.text}]}>{tr('Εύρος ποσού','Amount range')} ({currencySymbol})</Text>
            <View style={s.row}>
              {field(tr('Ελάχιστο','Minimum'),draft.minAmount,value => updateDraft('minAmount',value),'0.00',true)}
              {field(tr('Μέγιστο','Maximum'),draft.maxAmount,value => updateDraft('maxAmount',value),'0.00',true)}
            </View>

            <Text style={[s.field,{color:c.text}]}>{tr('Ταξινόμηση βάσει','Sort by')}</Text>
            <View style={s.chips}>
              {([
                ['date',tr('Ημερομηνία','Date')],
                ['amount',tr('Ποσό','Amount')],
                ['category',tr('Κατηγορία','Category')],
                ['createdAt',tr('Καταχώρηση','Created')]
              ] as [TransactionSortBy,string][]).map(([value,label]) =>
                chip(label,draft.sortBy === value,() => updateDraft('sortBy',value)))}
            </View>
            <Text style={[s.field,{color:c.text}]}>{tr('Σειρά ταξινόμησης','Sort direction')}</Text>
            <View style={s.chips}>
              {chip(tr('Αύξουσα','Ascending'),draft.direction === 'asc',() => updateDraft('direction','asc'))}
              {chip(tr('Φθίνουσα','Descending'),draft.direction === 'desc',() => updateDraft('direction','desc'))}
            </View>

            {!!filterError && <Text style={{color:c.danger,marginTop:15}}>{filterError}</Text>}
            <View style={{marginTop:22}}>
              {button(tr('Εφαρμογή φίλτρων','Apply filters'),applyFilters,c.accent,'checkmark-circle-outline')}
              <Pressable onPress={() => {setDraft(defaultFilters());setFilterError('');}} style={[s.button,{backgroundColor:c.input}]}>
                <Text style={{color:c.text,fontWeight:'600'}}>{tr('Επαναφορά φίλτρων','Reset filters')}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>

    <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          {selected && <>
            <View style={s.row}>
              <Text style={[s.section,s.flex,{color:c.text,marginBottom:0}]}>{tr('Λεπτομέρειες συναλλαγής','Transaction details')}</Text>
              <Pressable onPress={() => setSelected(null)}><Ionicons name="close" size={25} color={c.muted}/></Pressable>
            </View>
            <View style={{alignItems:'center',paddingVertical:25}}>
              <View style={[s.largeIcon,{backgroundColor:selected.type === 'income' ? c.incomeSoft : c.expenseSoft}]}>
                <Ionicons name={safeIcon(categoryMap.get(selected.categoryId)?.icon ?? 'wallet-outline')} size={36} color={selected.type === 'income' ? c.income : c.expense}/>
              </View>
              <Text style={{color:c.text,fontSize:17,fontWeight:'600',marginTop:12}}>{categoryName(selected)}</Text>
              <Text style={{color:selected.type === 'income' ? c.income : c.expense,fontSize:34,fontWeight:'700',marginTop:8}}>
                {selected.type === 'income' ? '+' : '-'}{formatMoney(selected.amount)}
              </Text>
            </View>
            <View style={[s.details,{backgroundColor:c.input}]}>
              {[
                [tr('Τύπος','Type'),selected.type === 'income' ? tr('Έσοδο','Income') : tr('Έξοδο','Expense')],
                [tr('Ημερομηνία','Date'),formatDate(selected.date)],
                [tr('Κατηγορία','Category'),categoryName(selected)],
                [tr('Επαναλαμβανόμενη','Recurring'),selected.recurringId !== null ? tr('Ναι','Yes') : tr('Όχι','No')]
              ].map(([label,value]) => <View key={label} style={[s.row,{justifyContent:'space-between',marginBottom:12}]}>
                <Text style={{color:c.muted,fontSize:13}}>{label}</Text>
                <Text style={{color:c.text,fontWeight:'600',fontSize:13}}>{value}</Text>
              </View>)}
              {!!selected.description && <>
                <Text style={[s.small,{color:c.muted}]}>{tr('Σημειώσεις','Notes')}</Text>
                <Text style={{color:c.text,marginTop:5,lineHeight:21}}>{selected.description}</Text>
              </>}
            </View>
            <View style={{marginTop:20}}>
              {button(tr('Επεξεργασία','Edit'),() => edit(selected),c.accent,'create-outline')}
              {button(tr('Διαγραφή','Delete'),() => {setDeleting(selected);setSelected(null);},c.danger,'trash-outline')}
            </View>
          </>}
        </View>
      </View>
    </Modal>

    <Modal visible={deleting !== null} transparent animationType="fade" onRequestClose={() => {if (!busy) setDeleting(null);}}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <Ionicons name="trash-outline" size={50} color={c.danger} style={{alignSelf:'center'}}/>
          <Text style={[s.modalTitle,{color:c.text}]}>{tr('Διαγραφή συναλλαγής;','Delete transaction?')}</Text>
          <Text style={[s.message,{color:c.muted}]}>{tr('Η συναλλαγή θα διαγραφεί οριστικά.','This transaction will be permanently deleted.')}</Text>
          {deleting && <Text style={[s.message,{color:c.text,fontWeight:'700'}]}>{categoryName(deleting)} · {formatMoney(deleting.amount)}</Text>}
          {deleting?.recurringId != null && <Text style={[s.message,{color:c.warning}]}>{tr('Ο κανόνας επανάληψης θα παραμείνει ενεργός, εφόσον δεν τον έχεις απενεργοποιήσει.','The recurring rule will remain active unless you have disabled it.')}</Text>}
          <View style={{marginTop:22}}>
            {button(tr('Οριστική διαγραφή','Delete permanently'),confirmDelete,c.danger)}
            <Pressable disabled={busy} onPress={() => setDeleting(null)} style={[s.button,{backgroundColor:c.input}]}>
              <Text style={{color:c.text,fontWeight:'600'}}>{tr('Ακύρωση','Cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>

    <Modal visible={notice !== null} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <Ionicons name={notice?.error ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={52}
            color={notice?.error ? c.danger : c.income} style={{alignSelf:'center'}}/>
          <Text style={[s.modalTitle,{color:c.text}]}>{notice?.error ? tr('Σφάλμα','Error') : tr('Επιτυχία','Success')}</Text>
          <Text style={[s.message,{color:c.muted}]}>{notice?.message}</Text>
          <View style={{marginTop:22}}>{button('OK',() => setNotice(null))}</View>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  container:{flex:1},flex:{flex:1},
  scroll:{padding:20,paddingTop:45,paddingBottom:35},
  content:{width:'100%',maxWidth:850,alignSelf:'center'},
  row:{flexDirection:'row',alignItems:'center',gap:9},
  title:{fontSize:27,fontWeight:'700'},
  section:{fontSize:17,fontWeight:'700',marginBottom:15},
  label:{fontSize:14,fontWeight:'600'},
  small:{fontSize:12,lineHeight:18,marginTop:3},
  action:{width:46,height:46,borderRadius:14,alignItems:'center',justifyContent:'center'},
  search:{flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderRadius:14,paddingHorizontal:13,minHeight:48},
  searchInput:{flex:1,minWidth:0,fontSize:14,paddingVertical:12},
  filterCount:{position:'absolute',top:-5,right:-5,minWidth:19,height:19,borderRadius:10,backgroundColor:'#EF7388',alignItems:'center',justifyContent:'center'},
  selector:{flexDirection:'row',padding:5,gap:5,borderRadius:15,marginBottom:17,borderWidth:1},
  tab:{flex:1,minHeight:42,borderRadius:11,alignItems:'center',justifyContent:'center'},
  card:{borderWidth:1,borderRadius:20,padding:17,marginBottom:20},
  metric:{flex:1,borderRadius:14,padding:13},
  transaction:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:15,borderWidth:1,marginBottom:8},
  iconBox:{width:43,height:43,borderRadius:13,alignItems:'center',justifyContent:'center'},
  largeIcon:{width:70,height:70,borderRadius:23,alignItems:'center',justifyContent:'center'},
  empty:{borderWidth:1,borderRadius:18,padding:25,alignItems:'center',gap:12},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:8},
  chip:{borderWidth:1,borderRadius:11,paddingHorizontal:12,paddingVertical:10},
  button:{minHeight:49,borderRadius:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:12,marginBottom:10},
  buttonText:{color:'#FFF',fontSize:14,fontWeight:'700',textAlign:'center'},
  footer:{fontSize:11,textAlign:'center',marginTop:25},
  overlay:{flex:1,alignItems:'center',justifyContent:'center',padding:18},
  modal:{width:'100%',maxWidth:500,maxHeight:'90%',borderWidth:1,borderRadius:24,padding:22},
  modalTitle:{fontSize:20,fontWeight:'700',textAlign:'center',marginTop:15},
  message:{fontSize:14,lineHeight:21,textAlign:'center',marginTop:12},
  field:{fontSize:14,fontWeight:'600',marginTop:18,marginBottom:10},
  input:{borderWidth:1,borderRadius:12,minHeight:48,padding:12,fontSize:14},
  monthGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:8,marginTop:12},
  monthChoice:{width:'31%',minHeight:44,borderWidth:1,borderRadius:11,alignItems:'center',justifyContent:'center'},
  details:{borderRadius:15,padding:16}
});