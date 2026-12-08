import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { deleteTransaction, getCategories, getMonthlyBudgetOverview, getRecurringTransactions, getSavingsContributions, getSavingsGoals, getTransactions } from '../database/expensesdb';
import { translateFrequency } from '../locales/i18n';
import type { Category, MonthlyBudgetOverview, RecurringTransaction, SavingsContribution, SavingsGoal, Transaction } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type Detail = { title:string; subtitle?:string; items?:Transaction[]; mode?:'income'|'expense'|'balance'; kind?:'budget'|'savings'|'recurring'|'comparison'; goalId?:number; recurringId?:number };
const safeIcon = (name:string):IconName => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap,name) ? name as IconName : 'wallet-outline';

function localDate(d:Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function summarize(items:Transaction[]) {
  const income = items.filter(x=>x.type==='income').reduce((s,x)=>s+x.amountCents,0);
  const expenses = items.filter(x=>x.type==='expense').reduce((s,x)=>s+x.amountCents,0);
  return {income:income/100,expenses:expenses/100,balance:(income-expenses)/100};
}

export default function Dashboard() {
  const router = useRouter();
  const {colors:c,greek,language,formatMoney,formatMonth,formatDate,showBalance,showBudget,showSavings,firstDayOfWeek,toggleBalanceVisibility} = usePreferences();
  const tr = (el:string,en:string)=>greek?el:en;
  const now = new Date(), today = localDate(now);
  const [year,setYear] = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()+1);
  const [picker,setPicker] = useState(false);
  const [pickerYear,setPickerYear] = useState(year);
  const [transactions,setTransactions] = useState<Transaction[]>([]);
  const [categories,setCategories] = useState<Category[]>([]);
  const [budgetOverview,setBudgetOverview] = useState<MonthlyBudgetOverview|null>(null);
  const [goals,setGoals] = useState<SavingsGoal[]>([]);
  const [contributions,setContributions] = useState<SavingsContribution[]>([]);
  const [recurring,setRecurring] = useState<RecurringTransaction[]>([]);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [loadError,setLoadError] = useState(false);
  const [detail,setDetail] = useState<Detail|null>(null);
  const [selected,setSelected] = useState<Transaction|null>(null);
  const [confirmDelete,setConfirmDelete] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const request = useRef(0);
  const lock = useRef(false);

  const load = useCallback(async(refresh=false)=>{
    const current = ++request.current;
    refresh?setRefreshing(true):setLoading(true);
    setLoadError(false);
    try {
      const [tx,cats,b,g,m,r] = await Promise.all([
        getTransactions(),getCategories(undefined,true),getMonthlyBudgetOverview(year,month),
        getSavingsGoals(false),getSavingsContributions(),getRecurringTransactions()
      ]);
      if(current!==request.current)return;
      setTransactions(tx);setCategories(cats);setBudgetOverview(b);
      setGoals(g);setContributions(m);setRecurring(r);
    } catch(e) {
      if(current===request.current)setLoadError(true);
      console.error('[DASHBOARD]',e);
    } finally {
      if(current===request.current){setLoading(false);setRefreshing(false);}
    }
  },[year,month]);

  useFocusEffect(useCallback(()=>{
    void load();
    return ()=>{request.current++;};
  },[load]));

  const prefix = `${year}-${String(month).padStart(2,'0')}`;
  const period = formatMonth(year,month);
  const previousDate = new Date(year,month-2,1);
  const previousPrefix = localDate(previousDate).slice(0,7);
  const monthlyItems = transactions.filter(x=>x.date.startsWith(prefix));
  const previousItems = transactions.filter(x=>x.date.startsWith(previousPrefix));
  const monthlyIncome = monthlyItems.filter(x=>x.type==='income');
  const monthlyExpenses = monthlyItems.filter(x=>x.type==='expense');
  const overall = summarize(transactions), monthly = summarize(monthlyItems), previous = summarize(previousItems);
  const weekStart = new Date(now.getFullYear(),now.getMonth(),now.getDate());
  weekStart.setDate(weekStart.getDate()-((weekStart.getDay()-firstDayOfWeek+7)%7));
  const weekStartDate = localDate(weekStart);
  const todayItems = transactions.filter(x=>x.type==='expense'&&x.date===today);
  const weekItems = transactions.filter(x=>x.type==='expense'&&x.date>=weekStartDate&&x.date<=today);
  const recent = [...monthlyItems].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).slice(0,5);
  const budget = budgetOverview?.monthlyBudget;
  const categoryBudgets = budgetOverview?.categoryBudgets??[];
  const budgetPercentage = budget?.percentage??0;
  const budgetColor = budgetPercentage>=100?c.danger:budgetPercentage>=(budget?.warningPercentage??80)?c.warning:c.income;
  const money = (amount:number)=>showBalance?formatMoney(amount):'••••••';
  const percent = (value:number)=>showBalance?`${value.toFixed(1)}%`:'•••';
  const card = {backgroundColor:c.card,borderColor:c.border};
  const categoryName = (item:{categoryId:string;category:string})=>{
    const cat = categories.find(x=>x.id===item.categoryId);
    return cat?getCategoryLabel(cat,language):item.category;
  };

  const categoryMap = new Map<string,{name:string;icon:string;color:string;cents:number;count:number}>();
  monthlyExpenses.forEach(item=>{
    const cat = categories.find(x=>x.id===item.categoryId), old = categoryMap.get(item.categoryId);
    categoryMap.set(item.categoryId,{name:categoryName(item),icon:cat?.icon??'pricetag-outline',color:cat?.color??c.accent,cents:(old?.cents??0)+item.amountCents,count:(old?.count??0)+1});
  });
  const breakdown = Array.from(categoryMap.entries()).map(([id,item])=>({id,...item,amount:item.cents/100,percentage:monthly.expenses>0?item.cents/(monthly.expenses*100)*100:0})).sort((a,b)=>b.cents-a.cents);
  const goalProgress = goals.filter(x=>x.status!=='archived').map(goal=>{
    const saved = contributions.filter(x=>x.goalId===goal.id).reduce((sum,x)=>sum+(x.type==='deposit'?x.amountCents:-x.amountCents),0)/100;
    return {...goal,saved,percentage:goal.targetAmount>0?saved/goal.targetAmount*100:0};
  });
  const totalSaved = goalProgress.reduce((sum,x)=>sum+Math.round(x.saved*100),0)/100;
  const totalTarget = goalProgress.reduce((sum,x)=>sum+x.targetAmountCents,0)/100;
  const savingsPercentage = totalTarget>0?totalSaved/totalTarget*100:0;
  const upcoming = recurring.filter(x=>x.status==='active'&&x.nextRunDate).sort((a,b)=>(a.nextRunDate??'').localeCompare(b.nextRunDate??''));
  const expenseChange = previous.expenses>0?(monthly.expenses-previous.expenses)/previous.expenses*100:null;
  const incomeChange = previous.income>0?(monthly.income-previous.income)/previous.income*100:null;

  function changeMonth(direction:number) {
    const d = new Date(year,month-1+direction,1);
    if(d.getFullYear()<1900||d.getFullYear()>9999)return;
    setYear(d.getFullYear());setMonth(d.getMonth()+1);
  }
  function go(path:Href) {setDetail(null);setSelected(null);router.push(path);}
  function open(title:string,items:Transaction[],mode:Detail['mode']='balance',subtitle=period) {
    setSelected(null);setConfirmDelete(false);setError('');setDetail({title,items,mode,subtitle});
  }
  function openKind(title:string,kind:Detail['kind'],extra:Partial<Detail>={}) {
    setSelected(null);setError('');setDetail({title,kind,...extra});
  }
  function select(item:Transaction) {setSelected(item);setConfirmDelete(false);setError('');}
  function closeDetail() {
    if(lock.current)return;
    if(confirmDelete){setConfirmDelete(false);return;}
    if(selected){setSelected(null);setError('');return;}
    setDetail(null);
  }
  async function remove() {
    if(!selected||lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try {
      const id=selected.id;
      const result=await deleteTransaction(id);
      if(!result.changes)throw new Error('DELETE_FAILED');
      setTransactions(old=>old.filter(x=>x.id!==id));
      setDetail(old=>old?{...old,items:old.items?.filter(x=>x.id!==id)}:null);
      setSelected(null);setConfirmDelete(false);
      await load(true);
    } catch(e) {
      console.error('[DELETE]',e);
      setError(tr('Η διαγραφή απέτυχε.','Deletion failed.'));
    } finally {lock.current=false;setBusy(false);}
  }
  function arrow(color=c.muted) {return <Ionicons name="chevron-forward" size={17} color={color}/>;}
  function bar(value:number,color:string) {
    return <View style={[s.track,{backgroundColor:c.track}]}><View style={[s.bar,{backgroundColor:color,width:`${Math.max(0,Math.min(100,value))}%`}]}/></View>;
  }
  function heading(label:string,onPress?:()=>void) {
    return <View style={[s.row,{marginBottom:14,marginTop:5}]}>
      <Text style={[s.section,s.flex,{color:c.text}]}>{label}</Text>
      {onPress&&<Pressable onPress={onPress}><Text style={{color:c.accent,fontSize:13,fontWeight:'600'}}>{tr('Προβολή όλων','View all')}</Text></Pressable>}
    </View>;
  }
  function metric(label:string,value:number,icon:IconName,tint:string,background:string,onPress:()=>void) {
    return <Pressable onPress={onPress} style={({pressed})=>[s.metric,card,{opacity:pressed?0.7:1}]}>
      <View style={s.row}><View style={[s.iconBox,{backgroundColor:background}]}><Ionicons name={icon} size={22} color={tint}/></View><View style={s.flex}/>{arrow()}</View>
      <Text style={[s.small,{color:c.muted,marginTop:12}]}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[s.amount,{color:tint,marginTop:6}]}>{money(value)}</Text>
    </Pressable>;
  }
  function shortcut(label:string,icon:IconName,tint:string,path:Href) {
    return <Pressable onPress={()=>go(path)} style={[s.shortcut,card]}>
      <View style={[s.iconBox,{backgroundColor:`${tint}18`}]}><Ionicons name={icon} size={24} color={tint}/></View>
      <Text style={{color:c.text,fontSize:12,fontWeight:'600',textAlign:'center'}}>{label}</Text>
    </Pressable>;
  }
  function comparison(label:string,value:number|null,expense=false) {
    const tint=value===null||value===0?c.muted:(expense?value<=0:value>=0)?c.income:c.expense;
    return <View style={[s.row,{justifyContent:'space-between',marginTop:12}]}>
      <Text style={{color:c.muted,fontSize:13}}>{label}</Text>
      <Text style={{color:tint,fontWeight:'700'}}>{value===null?'—':percent(value)}</Text>
    </View>;
  }
  function line(label:string,value:string,color=c.text) {
    return <View style={[s.row,{justifyContent:'space-between',paddingVertical:10}]}>
      <Text style={[s.flex,{color:c.muted,fontSize:13}]}>{label}</Text>
      <Text style={{color,fontWeight:'600',flexShrink:1,textAlign:'right'}}>{value}</Text>
    </View>;
  }
  function button(label:string,icon:IconName,onPress:()=>void,color=c.accent) {
    return <Pressable disabled={busy} onPress={onPress} style={[s.analyticsButton,{backgroundColor:color,marginTop:12,opacity:busy?0.5:1}]}>
      <Ionicons name={icon} size={21} color="#FFF"/><Text style={{color:'#FFF',fontWeight:'700'}}>{label}</Text>
    </Pressable>;
  }
  function empty(label:string) {
    return <View style={s.empty}><Ionicons name="receipt-outline" size={36} color={c.accent}/><Text style={{color:c.muted,textAlign:'center'}}>{label}</Text></View>;
  }
  function transactionRow(item:Transaction) {
    const cat=categories.find(x=>x.id===item.categoryId), income=item.type==='income', tint=income?c.income:c.expense;
    return <Pressable key={item.id} onPress={()=>select(item)} style={[s.transaction,{borderColor:c.border}]}>
      <View style={[s.iconBox,{backgroundColor:`${cat?.color??tint}22`}]}><Ionicons name={safeIcon(cat?.icon??'wallet-outline')} size={23} color={cat?.color??tint}/></View>
      <View style={s.flex}>
        <Text numberOfLines={1} style={[s.label,{color:c.text}]}>{categoryName(item)}</Text>
        {!!item.description&&<Text numberOfLines={1} style={[s.small,{color:c.muted}]}>{item.description}</Text>}
        <Text style={[s.small,{color:c.muted}]}>{formatDate(item.date)}</Text>
      </View>
      <Text style={{color:tint,fontWeight:'700'}}>{money(income?item.amount:-item.amount)}</Text>{arrow()}
    </Pressable>;
  }
  function recurringRow(item:RecurringTransaction) {
    return <Pressable key={item.id} onPress={()=>openKind(tr('Επαναλαμβανόμενη συναλλαγή','Recurring transaction'),'recurring',{recurringId:item.id})} style={[s.transaction,{borderColor:c.border}]}>
      <View style={[s.iconBox,{backgroundColor:c.accentSoft}]}><Ionicons name="repeat-outline" size={23} color={c.accent}/></View>
      <View style={s.flex}>
        <Text style={[s.label,{color:c.text}]}>{categoryName(item)}</Text>
        <Text style={[s.small,{color:c.muted}]}>{translateFrequency(item.frequency)}</Text>
        <Text style={[s.small,{color:c.muted}]}>{item.nextRunDate?formatDate(item.nextRunDate):'—'}</Text>
      </View>
      <Text style={{color:item.type==='income'?c.income:c.expense,fontWeight:'700'}}>{money(item.type==='income'?item.amount:-item.amount)}</Text>{arrow()}
    </Pressable>;
  }
  function detailContent() {
    if(selected) {
      const income=selected.type==='income';
      return <>
        <Text style={[s.detailAmount,{color:income?c.income:c.expense}]}>{money(income?selected.amount:-selected.amount)}</Text>
        {line(tr('Τύπος','Type'),income?tr('Έσοδο','Income'):tr('Έξοδο','Expense'))}
        {line(tr('Κατηγορία','Category'),categoryName(selected))}
        {line(tr('Ημερομηνία','Date'),formatDate(selected.date))}
        {line(tr('Περιγραφή','Description'),selected.description||'—')}
        {line(tr('Επαναλαμβανόμενη','Recurring'),selected.recurringId?tr('Ναι','Yes'):tr('Όχι','No'))}
        {confirmDelete?<View style={[s.inner,{backgroundColor:c.dangerSoft}]}>
          <Text style={{color:c.danger,textAlign:'center',fontWeight:'600'}}>{tr('Να διαγραφεί οριστικά η συναλλαγή;','Permanently delete this transaction?')}</Text>
          {button(tr('Επιβεβαίωση διαγραφής','Confirm deletion'),'trash-outline',()=>{void remove();},c.danger)}
          {button(tr('Ακύρωση','Cancel'),'close-outline',()=>setConfirmDelete(false),c.muted)}
        </View>:<>
          {button(tr('Επεξεργασία','Edit'),'create-outline',()=>{
            const id=selected.id;setSelected(null);setDetail(null);
            router.push({pathname:'/edit-expense',params:{id:String(id)}});
          })}
          {button(tr('Διαγραφή','Delete'),'trash-outline',()=>setConfirmDelete(true),c.danger)}
        </>}
        {!!error&&<Text style={{color:c.danger,marginTop:12}}>{error}</Text>}
        {busy&&<ActivityIndicator color={c.accent} style={{margin:12}}/>}
      </>;
    }
    if(!detail)return null;
    if(detail.kind==='budget')return <>
      <Text style={[s.small,{color:c.muted}]}>{period}</Text>
      {budget?<View style={[s.inner,{backgroundColor:c.input}]}>
        {line(tr('Μηνιαίο όριο','Monthly limit'),money(budget.limit))}
        {line(tr('Έξοδα','Expenses'),money(budget.spent),c.expense)}
        {line(tr('Υπόλοιπο','Remaining'),money(budget.remaining),budgetColor)}
        {bar(budget.percentage,budgetColor)}
        {line(tr('Χρήση ορίου','Budget used'),percent(budget.percentage),budgetColor)}
        {line(tr('Όριο προειδοποίησης','Warning threshold'),`${budget.warningPercentage}%`)}
      </View>:empty(tr('Δεν έχει οριστεί μηνιαίο όριο.','No monthly budget set.'))}
      <Text style={[s.section,{color:c.text,marginTop:18}]}>{tr('Όρια ανά κατηγορία','Category budgets')}</Text>
      {categoryBudgets.map(b=><Pressable key={b.budgetId} onPress={()=>open(categoryName(b),monthlyExpenses.filter(x=>x.categoryId===b.categoryId),'expense')} style={[s.inner,{backgroundColor:c.input}]}>
        <View style={s.row}><Text style={[s.label,s.flex,{color:c.text}]}>{categoryName(b)}</Text>{arrow()}</View>
        {line(tr('Έξοδα / Όριο','Spent / Limit'),`${money(b.spent)} / ${money(b.limit)}`)}
        {bar(b.percentage,b.exceeded?c.danger:b.color)}
        {line(tr('Υπόλοιπο','Remaining'),money(b.remaining))}
      </Pressable>)}
      {button(tr('Διαχείριση προϋπολογισμού','Manage budgets'),'wallet-outline',()=>go('/budgets'))}
    </>;
    if(detail.kind==='savings') {
      const items=goalProgress.filter(g=>detail.goalId===undefined||g.id===detail.goalId);
      return <>
        {detail.goalId===undefined&&<Text style={[s.detailAmount,{color:c.income}]}>{money(totalSaved)}</Text>}
        {items.length===0&&empty(tr('Δεν υπάρχουν στόχοι.','No savings goals.'))}
        {items.map(g=><View key={g.id} style={[s.inner,{backgroundColor:c.input}]}>
          <Pressable onPress={()=>setDetail({...detail,title:g.name,goalId:g.id})} style={s.row}>
            <Ionicons name={safeIcon(g.icon)} size={24} color={g.color}/>
            <Text style={[s.label,s.flex,{color:c.text}]}>{g.name}</Text>{arrow()}
          </Pressable>
          {line(tr('Αποταμίευση','Saved'),money(g.saved),c.income)}
          {line(tr('Στόχος','Target'),money(g.targetAmount))}
          {line(tr('Απομένουν','Remaining'),money(Math.max(0,g.targetAmount-g.saved)))}
          {bar(g.percentage,g.color)}
          {line(tr('Πρόοδος','Progress'),percent(g.percentage))}
          {detail.goalId!==undefined&&<>
            {line(tr('Ημερομηνία στόχου','Target date'),g.targetDate?formatDate(g.targetDate):'—')}
            {!!g.description&&<Text style={{color:c.muted}}>{g.description}</Text>}
            <Text style={[s.label,{color:c.text,marginTop:15}]}>{tr('Κινήσεις αποταμίευσης','Savings activity')}</Text>
            {contributions.filter(x=>x.goalId===g.id).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).map(x=><View key={x.id} style={[s.transaction,{borderColor:c.border}]}>
              <View style={s.flex}>
                <Text style={{color:c.text}}>{x.type==='deposit'?tr('Κατάθεση','Deposit'):tr('Ανάληψη','Withdrawal')}</Text>
                <Text style={[s.small,{color:c.muted}]}>{formatDate(x.date)}</Text>
                {!!x.description&&<Text style={[s.small,{color:c.muted}]}>{x.description}</Text>}
              </View>
              <Text style={{color:x.type==='deposit'?c.income:c.expense,fontWeight:'700'}}>{money(x.type==='deposit'?x.amount:-x.amount)}</Text>
            </View>)}
          </>}
        </View>)}
        {detail.goalId!==undefined&&button(tr('Όλοι οι στόχοι','All goals'),'arrow-back',()=>openKind(tr('Στόχοι αποταμίευσης','Savings goals'),'savings'),c.muted)}
        {button(tr('Διαχείριση αποταμίευσης','Manage savings'),'flag-outline',()=>go('./savings'))}
      </>;
    }
    if(detail.kind==='recurring') {
      const item=recurring.find(x=>x.id===detail.recurringId);
      return <>
        {item?<>
          <Text style={[s.detailAmount,{color:item.type==='income'?c.income:c.expense}]}>{money(item.amount)}</Text>
          {line(tr('Κατηγορία','Category'),categoryName(item))}
          {line(tr('Τύπος','Type'),item.type==='income'?tr('Έσοδο','Income'):tr('Έξοδο','Expense'))}
          {line(tr('Συχνότητα','Frequency'),translateFrequency(item.frequency))}
          {line(tr('Έναρξη','Start'),formatDate(item.startDate))}
          {line(tr('Λήξη','End'),item.endDate?formatDate(item.endDate):'—')}
          {line(tr('Επόμενη εκτέλεση','Next execution'),item.nextRunDate?formatDate(item.nextRunDate):'—')}
          {line(tr('Τελευταία εκτέλεση','Last execution'),item.lastRunDate?formatDate(item.lastRunDate):'—')}
          {line(tr('Περιγραφή','Description'),item.description||'—')}
          {button(tr('Όλες οι επόμενες συναλλαγές','All upcoming transactions'),'arrow-back',()=>openKind(tr('Επόμενες συναλλαγές','Upcoming transactions'),'recurring'),c.muted)}
        </>:upcoming.length?upcoming.map(recurringRow):empty(tr('Δεν υπάρχουν επόμενες συναλλαγές.','No upcoming transactions.'))}
        {button(tr('Διαχείριση συναλλαγών','Manage recurring'),'repeat-outline',()=>go('./recurring'))}
      </>;
    }
    if(detail.kind==='comparison')return <>
      {[{label:period,data:monthly,items:monthlyItems},{label:formatMonth(previousDate.getFullYear(),previousDate.getMonth()+1),data:previous,items:previousItems}].map(x=><Pressable key={x.label} onPress={()=>open(x.label,x.items,'balance',x.label)} style={[s.inner,{backgroundColor:c.input}]}>
        <View style={s.row}><Text style={[s.label,s.flex,{color:c.text}]}>{x.label}</Text>{arrow()}</View>
        {line(tr('Έσοδα','Income'),money(x.data.income),c.income)}
        {line(tr('Έξοδα','Expenses'),money(x.data.expenses),c.expense)}
        {line(tr('Υπόλοιπο','Balance'),money(x.data.balance))}
      </Pressable>)}
      {comparison(tr('Μεταβολή εσόδων','Income change'),incomeChange)}
      {comparison(tr('Μεταβολή εξόδων','Expense change'),expenseChange,true)}
    </>;
    const items=[...(detail.items??[])].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
    const summary=summarize(items);
    const amount=detail.mode==='income'?summary.income:detail.mode==='expense'?summary.expenses:summary.balance;
    return <>
      <Text style={[s.small,{color:c.muted,textAlign:'center'}]}>{detail.subtitle}</Text>
      <Text style={[s.detailAmount,{color:detail.mode==='expense'||amount<0?c.expense:c.income}]}>{money(amount)}</Text>
      {detail.mode==='balance'&&<View style={[s.inner,{backgroundColor:c.input}]}>
        {line(tr('Σύνολο εσόδων','Total income'),money(summary.income),c.income)}
        {line(tr('Σύνολο εξόδων','Total expenses'),money(summary.expenses),c.expense)}
        {line(tr('Υπόλοιπο','Balance'),money(summary.balance))}
      </View>}
      <Text style={[s.label,{color:c.muted,marginVertical:12}]}>{items.length} {tr('συναλλαγές','transactions')}</Text>
      {items.length?items.map(transactionRow):empty(tr('Δεν υπάρχουν συναλλαγές.','No transactions.'))}
    </>;
  }

  return <View style={[s.container,{backgroundColor:c.background}]}>
    <Stack.Screen options={{headerShown:false}}/>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>{void load(true);}} tintColor={c.accent} colors={[c.accent]}/>}>
      <View style={s.content}>
        <View style={[s.row,{marginBottom:24}]}>
          <View style={[s.logo,{backgroundColor:c.accent}]}><Ionicons name="wallet-outline" size={27} color="#FFF"/></View>
          <View style={s.flex}><Text style={[s.title,{color:c.text}]}>Expenses Calculator</Text><Text style={[s.small,{color:c.muted}]}>Made by Silia</Text></View>
          <Pressable onPress={()=>go('/settings')} style={[s.action,card]}><Ionicons name="settings-outline" size={23} color={c.text}/></Pressable>
        </View>
        {loading?<ActivityIndicator size="large" color={c.accent} style={{margin:50}}/>:loadError?<Pressable onPress={()=>{void load();}} style={[s.empty,card]}>
          <Ionicons name="refresh-outline" size={36} color={c.danger}/><Text style={{color:c.danger}}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.','Loading failed. Try again.')}</Text>
        </Pressable>:<>
          <View style={[s.hero,{backgroundColor:'#25365D'}]}>
            <View style={s.row}>
              <Pressable onPress={()=>open(tr('Συνολικό υπόλοιπο','Total balance'),transactions,'balance',tr('Όλες οι περίοδοι','All periods'))} style={[s.row,s.flex]}>
                <Text style={[s.flex,{color:'#BFCDF1',fontSize:14}]}>{tr('Συνολικό υπόλοιπο','Total balance')}</Text>{arrow('#DCE5FF')}
              </Pressable>
              <Pressable onPress={()=>{void toggleBalanceVisibility();}}><Ionicons name={showBalance?'eye-outline':'eye-off-outline'} size={25} color="#DCE5FF"/></Pressable>
            </View>
            <Pressable onPress={()=>open(tr('Συνολικό υπόλοιπο','Total balance'),transactions,'balance',tr('Όλες οι περίοδοι','All periods'))}>
              <Text adjustsFontSizeToFit numberOfLines={1} style={s.heroAmount}>{money(overall.balance)}</Text>
            </Pressable>
            <View style={[s.row,{marginTop:18}]}>
              <Pressable style={s.flex} onPress={()=>open(tr('Συνολικά έσοδα','Total income'),transactions.filter(x=>x.type==='income'),'income',tr('Όλες οι περίοδοι','All periods'))}>
                <Text style={{color:'#BFCDF1',fontSize:12}}>{tr('Συνολικά έσοδα','Total income')} ›</Text>
                <Text style={[s.heroMetric,{color:'#6EE7B7'}]}>{money(overall.income)}</Text>
              </Pressable>
              <Pressable style={s.flex} onPress={()=>open(tr('Συνολικά έξοδα','Total expenses'),transactions.filter(x=>x.type==='expense'),'expense',tr('Όλες οι περίοδοι','All periods'))}>
                <Text style={{color:'#BFCDF1',fontSize:12}}>{tr('Συνολικά έξοδα','Total expenses')} ›</Text>
                <Text style={[s.heroMetric,{color:'#FDA4AF'}]}>{money(overall.expenses)}</Text>
              </Pressable>
            </View>
          </View>
          <View style={[s.period,card]}>
            <Pressable onPress={()=>changeMonth(-1)} style={s.action}><Ionicons name="chevron-back" size={23} color={c.text}/></Pressable>
            <Pressable onPress={()=>{setPickerYear(year);setPicker(true);}} style={[s.flex,{alignItems:'center'}]}>
              <View style={s.row}><Ionicons name="calendar-outline" size={18} color={c.accent}/><Text style={[s.section,{color:c.text,textTransform:'capitalize'}]}>{period}</Text></View>
              <Text style={[s.small,{color:c.muted}]}>{tr('Επιλογή μήνα','Select month')}</Text>
            </Pressable>
            <Pressable onPress={()=>changeMonth(1)} style={s.action}><Ionicons name="chevron-forward" size={23} color={c.text}/></Pressable>
          </View>
          {heading(tr('Μηνιαία επισκόπηση','Monthly overview'))}
          <View style={s.grid}>
            {metric(tr('Μηνιαία έσοδα','Monthly income'),monthly.income,'arrow-down-circle-outline',c.income,c.incomeSoft,()=>open(tr('Μηνιαία έσοδα','Monthly income'),monthlyIncome,'income'))}
            {metric(tr('Μηνιαία έξοδα','Monthly expenses'),monthly.expenses,'arrow-up-circle-outline',c.expense,c.expenseSoft,()=>open(tr('Μηνιαία έξοδα','Monthly expenses'),monthlyExpenses,'expense'))}
            {metric(tr('Σημερινά έξοδα','Today expenses'),summarize(todayItems).expenses,'today-outline',c.accent,c.accentSoft,()=>open(tr('Σημερινά έξοδα','Today expenses'),todayItems,'expense',formatDate(today)))}
            {metric(tr('Εβδομαδιαία έξοδα','Weekly expenses'),summarize(weekItems).expenses,'calendar-outline',c.warning,c.warningSoft,()=>open(tr('Εβδομαδιαία έξοδα','Weekly expenses'),weekItems,'expense',`${formatDate(weekStartDate)} – ${formatDate(today)}`))}
          </View>
          <View style={[s.card,card]}>
            <Pressable onPress={()=>open(tr('Μηνιαίο υπόλοιπο','Monthly balance'),monthlyItems)} style={s.row}>
              <View style={s.flex}><Text style={[s.small,{color:c.muted}]}>{tr('Μηνιαίο υπόλοιπο','Monthly balance')}</Text><Text style={[s.balance,{color:monthly.balance>=0?c.income:c.expense}]}>{money(monthly.balance)}</Text></View>
              <View style={[s.iconBox,{backgroundColor:c.accentSoft}]}><Ionicons name="stats-chart-outline" size={24} color={c.accent}/></View>{arrow()}
            </Pressable>
            <View style={[s.row,{marginTop:15}]}>
              <Pressable onPress={()=>open(tr('Μηνιαία έσοδα','Monthly income'),monthlyIncome,'income')} style={[s.flex,{backgroundColor:c.incomeSoft,borderRadius:12,padding:12}]}>
                <Text style={[s.small,{color:c.income}]}>{tr('Έσοδα','Income')} ›</Text>{bar(monthly.income/Math.max(monthly.income,monthly.expenses,1)*100,c.income)}<Text style={{color:c.income,fontWeight:'700'}}>{money(monthly.income)}</Text>
              </Pressable>
              <Pressable onPress={()=>open(tr('Μηνιαία έξοδα','Monthly expenses'),monthlyExpenses,'expense')} style={[s.flex,{backgroundColor:c.expenseSoft,borderRadius:12,padding:12}]}>
                <Text style={[s.small,{color:c.expense}]}>{tr('Έξοδα','Expenses')} ›</Text>{bar(monthly.expenses/Math.max(monthly.income,monthly.expenses,1)*100,c.expense)}<Text style={{color:c.expense,fontWeight:'700'}}>{money(monthly.expenses)}</Text>
              </Pressable>
            </View>
            <View style={[s.separator,{borderColor:c.border}]}/>
            <Pressable onPress={()=>openKind(tr('Σύγκριση μηνών','Monthly comparison'),'comparison')}>
              <View style={s.row}><Text style={[s.label,s.flex,{color:c.text}]}>{tr('Σύγκριση με προηγούμενο μήνα','Previous month comparison')}</Text>{arrow()}</View>
              {comparison(tr('Μεταβολή εσόδων','Income change'),incomeChange)}
              {comparison(tr('Μεταβολή εξόδων','Expense change'),expenseChange,true)}
            </Pressable>
            <Pressable onPress={()=>open(tr('Συναλλαγές μήνα','Monthly transactions'),monthlyItems)} style={[s.row,{marginTop:15}]}>
              <Text style={[s.small,s.flex,{color:c.muted}]}>{monthlyItems.length} {tr('συναλλαγές αυτόν τον μήνα','transactions this month')}</Text>{arrow()}
            </Pressable>
          </View>
          {heading(tr('Οικονομικά εργαλεία','Financial tools'))}
          <View style={[s.grid,{marginBottom:20}]}>
            {shortcut(tr('Κατηγορίες','Categories'),'grid-outline','#8B7CF6','/categories')}
            {shortcut(tr('Προϋπολογισμός','Budgets'),'wallet-outline',c.accent,'/budgets')}
            {shortcut(tr('Αποταμίευση','Savings'),'flag-outline',c.income,'./savings')}
            {shortcut(tr('Επαναλαμβανόμενες','Recurring'),'repeat-outline',c.warning,'./recurring')}
          </View>
          <View style={[s.row,{marginBottom:24}]}>
            <Pressable onPress={()=>router.push({pathname:'/add-expense',params:{type:'expense'}})} style={[s.quickButton,{backgroundColor:c.expenseSoft}]}><Ionicons name="remove-circle-outline" size={23} color={c.expense}/><Text style={{color:c.expense,fontWeight:'700'}}>{tr('Νέο έξοδο','New expense')}</Text></Pressable>
            <Pressable onPress={()=>router.push({pathname:'/add-expense',params:{type:'income'}})} style={[s.quickButton,{backgroundColor:c.incomeSoft}]}><Ionicons name="add-circle-outline" size={23} color={c.income}/><Text style={{color:c.income,fontWeight:'700'}}>{tr('Νέο έσοδο','New income')}</Text></Pressable>
          </View>
          {showBudget&&<>
            {heading(tr('Μηνιαίος προϋπολογισμός','Monthly budget'),()=>go('/budgets'))}
            <Pressable onPress={()=>openKind(tr('Προϋπολογισμός','Budget'),'budget')} style={[s.card,card]}>
              {budget?<>
                <View style={s.row}><View style={s.flex}><Text style={[s.small,{color:c.muted}]}>{tr('Χρησιμοποιήθηκαν','Spent')}</Text><Text style={[s.amount,{color:c.text,marginTop:5}]}>{money(budget.spent)}</Text></View><Text style={{color:budgetColor,fontWeight:'700'}}>{percent(budgetPercentage)}</Text>{arrow()}</View>
                {bar(budgetPercentage,budgetColor)}
                {line(tr('Όριο','Limit'),money(budget.limit))}
                {line(budget.exceeded?tr('Υπέρβαση','Exceeded'):tr('Απομένουν','Remaining'),money(Math.abs(budget.remaining)),budgetColor)}
              </>:<View style={s.row}><Ionicons name="wallet-outline" size={30} color={c.accent}/><Text style={[s.label,s.flex,{color:c.text}]}>{tr('Όρισε τον προϋπολογισμό σου','Set your budget')}</Text>{arrow()}</View>}
            </Pressable>
          </>}
          {showSavings&&<>
            {heading(tr('Στόχοι αποταμίευσης','Savings goals'),()=>go('./savings'))}
            <View style={[s.card,card]}>
              <Pressable onPress={()=>openKind(tr('Στόχοι αποταμίευσης','Savings goals'),'savings')}>
                <View style={s.row}><View style={[s.iconBox,{backgroundColor:c.incomeSoft}]}><Ionicons name="flag-outline" size={24} color={c.income}/></View><View style={s.flex}><Text style={[s.small,{color:c.muted}]}>{tr('Συνολική αποταμίευση','Total savings')}</Text><Text style={[s.amount,{color:c.income}]}>{money(totalSaved)}</Text></View>{arrow()}</View>
                {bar(savingsPercentage,c.income)}
                {line(tr('Συνολικός στόχος','Total target'),money(totalTarget))}
              </Pressable>
              {goalProgress.slice(0,3).map(g=><Pressable key={g.id} onPress={()=>openKind(g.name,'savings',{goalId:g.id})} style={{marginTop:15}}>
                <View style={s.row}><Text style={[s.label,s.flex,{color:c.text}]}>{g.name}</Text><Text style={[s.small,{color:c.muted}]}>{money(g.saved)} / {money(g.targetAmount)}</Text>{arrow()}</View>{bar(g.percentage,g.color)}
              </Pressable>)}
              {!goalProgress.length&&button(tr('Νέος στόχος','New goal'),'add-outline',()=>go('./savings'))}
            </View>
          </>}
          {heading(tr('Έξοδα ανά κατηγορία','Expenses by category'),()=>open(tr('Μηνιαία έξοδα','Monthly expenses'),monthlyExpenses,'expense'))}
          <View style={[s.card,card]}>
            {!breakdown.length?empty(tr('Δεν υπάρχουν έξοδα αυτόν τον μήνα.','No expenses this month.')):<>
              <View style={s.segmentedBar}>{breakdown.map(item=><Pressable key={item.id} onPress={()=>open(item.name,monthlyExpenses.filter(x=>x.categoryId===item.id),'expense')} style={{flex:item.cents,backgroundColor:item.color}}/>)}</View>
              {breakdown.map(item=><Pressable key={item.id} onPress={()=>open(item.name,monthlyExpenses.filter(x=>x.categoryId===item.id),'expense')} style={{marginTop:16}}>
                <View style={s.row}><View style={[s.iconBox,{backgroundColor:`${item.color}22`}]}><Ionicons name={safeIcon(item.icon)} size={22} color={item.color}/></View>
                  <View style={s.flex}><Text style={[s.label,{color:c.text}]}>{item.name}</Text><Text style={[s.small,{color:c.muted}]}>{item.count} {tr('συναλλαγές','transactions')}</Text></View>
                  <View style={{alignItems:'flex-end'}}><Text style={{color:c.text,fontWeight:'700'}}>{money(item.amount)}</Text><Text style={[s.small,{color:item.color}]}>{percent(item.percentage)}</Text></View>{arrow()}
                </View>{bar(item.percentage,item.color)}
              </Pressable>)}
            </>}
          </View>
          {heading(tr('Επόμενες συναλλαγές','Upcoming transactions'),()=>openKind(tr('Επόμενες συναλλαγές','Upcoming transactions'),'recurring'))}
          <View style={[s.card,card]}>{upcoming.length?upcoming.slice(0,3).map(recurringRow):empty(tr('Δεν υπάρχουν προγραμματισμένες συναλλαγές.','No scheduled transactions.'))}</View>
          {heading(tr('Πρόσφατες συναλλαγές μήνα','Recent monthly transactions'),()=>open(tr('Συναλλαγές μήνα','Monthly transactions'),monthlyItems))}
          <View style={[s.card,card]}>{recent.length?recent.map(transactionRow):empty(tr('Δεν υπάρχουν συναλλαγές.','No transactions yet.'))}</View>
          {button(tr('Αναλυτικά στατιστικά','Detailed analytics'),'stats-chart-outline',()=>go('/analytics'))}
        </>}
        <Text style={[s.footer,{color:c.muted}]}>Expenses Calculator · Made by Silia</Text>
      </View>
    </ScrollView>

    <Modal visible={detail!==null||selected!==null} transparent animationType="fade" onRequestClose={closeDetail}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card,{maxHeight:'88%'}]}>
          <View style={[s.row,{marginBottom:16}]}>
            <Pressable disabled={busy} onPress={closeDetail} style={[s.action,{backgroundColor:c.input}]}><Ionicons name="arrow-back" size={23} color={c.text}/></Pressable>
            <Text style={[s.section,s.flex,{color:c.text}]}>{selected?tr('Λεπτομέρειες συναλλαγής','Transaction details'):detail?.title}</Text>
            <Pressable disabled={busy} onPress={()=>{setSelected(null);setDetail(null);setConfirmDelete(false);setError('');}} style={s.action}><Ionicons name="close" size={26} color={c.muted}/></Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{flexShrink:1}}>
            {detailContent()}
          </ScrollView>
        </View>
      </View>
    </Modal>

    <Modal visible={picker} transparent animationType="fade" onRequestClose={()=>setPicker(false)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <View style={s.row}><Text style={[s.section,s.flex,{color:c.text}]}>{tr('Επιλογή περιόδου','Select period')}</Text><Pressable onPress={()=>setPicker(false)}><Ionicons name="close" size={25} color={c.muted}/></Pressable></View>
          <View style={[s.row,{justifyContent:'space-between',marginVertical:20}]}>
            <Pressable onPress={()=>setPickerYear(y=>Math.max(1900,y-1))} style={s.action}><Ionicons name="chevron-back" size={24} color={c.text}/></Pressable>
            <Text style={[s.balance,{color:c.text}]}>{pickerYear}</Text>
            <Pressable onPress={()=>setPickerYear(y=>Math.min(9999,y+1))} style={s.action}><Ionicons name="chevron-forward" size={24} color={c.text}/></Pressable>
          </View>
          <View style={s.monthGrid}>
            {Array.from({length:12},(_,i)=>i+1).map(item=>{
              const active=pickerYear===year&&item===month;
              const name=new Intl.DateTimeFormat(greek?'el-GR':'en-IE',{month:'short'}).format(new Date(pickerYear,item-1,1));
              return <Pressable key={item} onPress={()=>{setYear(pickerYear);setMonth(item);setPicker(false);}} style={[s.monthChoice,{backgroundColor:active?c.accentSoft:c.input,borderColor:active?c.accent:c.border}]}><Text style={{color:active?c.accent:c.text,fontWeight:'600',textTransform:'capitalize'}}>{name}</Text></Pressable>;
            })}
          </View>
          {button(tr('Τρέχων μήνας','Current month'),'calendar-outline',()=>{const d=new Date();setYear(d.getFullYear());setMonth(d.getMonth()+1);setPicker(false);})}
        </View>
      </View>
    </Modal>
  </View>;
}

const s=StyleSheet.create({
  container:{flex:1},flex:{flex:1},
  scroll:{padding:20,paddingTop:45,paddingBottom:30},
  content:{width:'100%',maxWidth:850,alignSelf:'center'},
  row:{flexDirection:'row',alignItems:'center',gap:10},
  title:{fontSize:21,fontWeight:'700'},
  section:{fontSize:17,fontWeight:'700'},
  label:{fontSize:14,fontWeight:'600'},
  small:{fontSize:12,lineHeight:18},
  amount:{fontSize:21,fontWeight:'700'},
  balance:{fontSize:27,fontWeight:'700',marginTop:5},
  logo:{width:48,height:48,borderRadius:16,alignItems:'center',justifyContent:'center'},
  action:{width:42,height:42,borderRadius:13,alignItems:'center',justifyContent:'center'},
  hero:{padding:23,borderRadius:24,marginBottom:20},
  heroAmount:{fontSize:38,fontWeight:'700',color:'#FFF',marginTop:14},
  heroMetric:{fontSize:19,fontWeight:'700',marginTop:7},
  period:{flexDirection:'row',alignItems:'center',padding:10,borderRadius:18,marginBottom:24},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:12,marginBottom:16},
  metric:{width:'48.5%',borderWidth:1,borderRadius:18,padding:16},
  card:{borderWidth:1,borderRadius:20,padding:17,marginBottom:20},
  iconBox:{width:42,height:42,borderRadius:13,alignItems:'center',justifyContent:'center'},
  shortcut:{width:'48.5%',borderWidth:1,borderRadius:17,padding:16,alignItems:'center',gap:10},
  quickButton:{flex:1,minHeight:50,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},
  track:{height:8,borderRadius:5,overflow:'hidden',marginVertical:10},
  bar:{height:8,borderRadius:5},
  segmentedBar:{height:15,borderRadius:8,overflow:'hidden',flexDirection:'row',marginBottom:5},
  separator:{borderTopWidth:1,marginVertical:18},
  transaction:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:13,borderBottomWidth:StyleSheet.hairlineWidth},
  empty:{padding:22,alignItems:'center',gap:12,borderRadius:18},
  analyticsButton:{minHeight:50,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,paddingHorizontal:12},
  footer:{fontSize:11,textAlign:'center',marginTop:25},
  overlay:{flex:1,alignItems:'center',justifyContent:'center',padding:16},
  modal:{width:'100%',maxWidth:520,borderWidth:1,borderRadius:24,padding:18},
  detailAmount:{fontSize:32,fontWeight:'700',textAlign:'center',marginVertical:18},
  inner:{padding:14,borderRadius:15,marginTop:12},
  monthGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},
  monthChoice:{width:'31%',minHeight:48,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'}
});