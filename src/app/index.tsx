import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { getBudget, getCategories, getRecurringTransactions, getSavingsContributions, getSavingsGoals, getTransactions } from '../database/expensesdb';
import { translateFrequency } from '../locales/i18n';
import type { Budget, Category, RecurringTransaction, SavingsContribution, SavingsGoal, Transaction } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
const safeIcon = (name:string):IconName => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap,name) ? name as IconName : 'wallet-outline';

function localDate(d:Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function summarize(items:Transaction[]) {
  const income = items.filter(x => x.type === 'income').reduce((sum,x) => sum+x.amountCents,0)/100;
  const expenses = items.filter(x => x.type === 'expense').reduce((sum,x) => sum+x.amountCents,0)/100;
  return {income,expenses,balance:Math.round((income-expenses)*100)/100};
}

export default function Dashboard() {
  const router = useRouter();
  const {
    colors:c,greek,language,formatMoney,formatMonth,formatDate,
    showBalance,showBudget,showSavings,firstDayOfWeek,toggleBalanceVisibility
  } = usePreferences();
  const tr = (el:string,en:string) => greek ? el : en;
  const now = new Date();
  const today = localDate(now);
  const [year,setYear] = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()+1);
  const [picker,setPicker] = useState(false);
  const [pickerYear,setPickerYear] = useState(year);
  const [transactions,setTransactions] = useState<Transaction[]>([]);
  const [categories,setCategories] = useState<Category[]>([]);
  const [budget,setBudget] = useState<Budget|null>(null);
  const [goals,setGoals] = useState<SavingsGoal[]>([]);
  const [contributions,setContributions] = useState<SavingsContribution[]>([]);
  const [recurring,setRecurring] = useState<RecurringTransaction[]>([]);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [loadError,setLoadError] = useState(false);
  const request = useRef(0);

  const load = useCallback(async (refresh=false) => {
    const current = ++request.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(false);
    try {
      const [tx,cats,b,g,m,r] = await Promise.all([
        getTransactions(),getCategories(undefined,true),getBudget(year,month),
        getSavingsGoals(false),getSavingsContributions(),getRecurringTransactions()
      ]);
      if (current !== request.current) return;
      setTransactions(tx);
      setCategories(cats);
      setBudget(b);
      setGoals(g);
      setContributions(m);
      setRecurring(r);
    } catch (error) {
      if (current === request.current) setLoadError(true);
      console.error('[DASHBOARD]',error);
    } finally {
      if (current === request.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  },[year,month]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => {request.current++;};
  },[load]));

  const prefix = `${year}-${String(month).padStart(2,'0')}`;
  const previousDate = new Date(year,month-2,1);
  const previousPrefix = localDate(previousDate).slice(0,7);
  const monthlyItems = transactions.filter(x => x.date.startsWith(prefix));
  const previousItems = transactions.filter(x => x.date.startsWith(previousPrefix));
  const overall = summarize(transactions);
  const monthly = summarize(monthlyItems);
  const previous = summarize(previousItems);
  const weekStart = new Date(now.getFullYear(),now.getMonth(),now.getDate());
  weekStart.setDate(weekStart.getDate()-((weekStart.getDay()-firstDayOfWeek+7)%7));
  const weekStartDate = localDate(weekStart);
  const todayExpenses = summarize(transactions.filter(x => x.date === today)).expenses;
  const weekExpenses = summarize(transactions.filter(x => x.date >= weekStartDate && x.date <= today)).expenses;
  const recent = [...monthlyItems].sort((a,b) => b.date.localeCompare(a.date) || b.id-a.id).slice(0,5);

  const categoryMap = new Map<string,{name:string;icon:string;color:string;cents:number;count:number}>();
  monthlyItems.filter(x => x.type === 'expense').forEach(item => {
    const category = categories.find(x => x.id === item.categoryId);
    const old = categoryMap.get(item.categoryId);
    categoryMap.set(item.categoryId,{
      name:category ? getCategoryLabel(category,language) : item.category,
      icon:category?.icon ?? 'pricetag-outline',
      color:category?.color ?? c.accent,
      cents:(old?.cents ?? 0)+item.amountCents,
      count:(old?.count ?? 0)+1
    });
  });
  const breakdown = Array.from(categoryMap.entries()).map(([id,item]) => ({
    id,...item,amount:item.cents/100,
    percentage:monthly.expenses > 0 ? item.cents/(monthly.expenses*100)*100 : 0
  })).sort((a,b) => b.cents-a.cents);

  const activeGoals = goals.filter(x => x.status !== 'archived');
  const goalProgress = activeGoals.map(goal => {
    const saved = contributions.filter(x => x.goalId === goal.id)
      .reduce((sum,x) => sum+(x.type === 'deposit' ? x.amountCents : -x.amountCents),0)/100;
    return {...goal,saved,percentage:goal.targetAmount > 0 ? saved/goal.targetAmount*100 : 0};
  });
  const totalSaved = goalProgress.reduce((sum,x) => sum+Math.round(x.saved*100),0)/100;
  const totalTarget = activeGoals.reduce((sum,x) => sum+x.targetAmountCents,0)/100;
  const savingsPercentage = totalTarget > 0 ? totalSaved/totalTarget*100 : 0;
  const budgetPercentage = budget && budget.amount > 0 ? monthly.expenses/budget.amount*100 : 0;
  const budgetColor = budgetPercentage >= 100 ? c.danger : budgetPercentage >= (budget?.warningPercentage ?? 80) ? c.warning : c.income;
  const upcoming = recurring.filter(x => x.status === 'active' && x.nextRunDate)
    .sort((a,b) => (a.nextRunDate ?? '').localeCompare(b.nextRunDate ?? '')).slice(0,3);
  const expenseChange = previous.expenses > 0 ? (monthly.expenses-previous.expenses)/previous.expenses*100 : null;
  const incomeChange = previous.income > 0 ? (monthly.income-previous.income)/previous.income*100 : null;
  const money = (amount:number) => showBalance ? formatMoney(amount) : '••••••';
  const card = {backgroundColor:c.card,borderColor:c.border};

  function changeMonth(direction:number) {
    const date = new Date(year,month-1+direction,1);
    setYear(date.getFullYear());
    setMonth(date.getMonth()+1);
  }

  function go(path:Href) {router.push(path);}

  function bar(value:number,color:string) {
    return <View style={[s.track,{backgroundColor:c.track}]}>
      <View style={[s.bar,{backgroundColor:color,width:`${Math.max(0,Math.min(100,value))}%`}]}/>
    </View>;
  }

  function heading(label:string,path?:Href) {
    return <View style={[s.row,{marginBottom:14,marginTop:5}]}>
      <Text style={[s.section,s.flex,{color:c.text}]}>{label}</Text>
      {path && <Pressable onPress={() => go(path)}>
        <Text style={{color:c.accent,fontSize:13,fontWeight:'600'}}>{tr('Προβολή όλων','View all')}</Text>
      </Pressable>}
    </View>;
  }

  function metric(label:string,value:number,icon:IconName,tint:string,background:string) {
    return <View style={[s.metric,card]}>
      <View style={[s.iconBox,{backgroundColor:background}]}>
        <Ionicons name={icon} size={22} color={tint}/>
      </View>
      <Text style={[s.small,{color:c.muted,marginTop:12}]}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[s.amount,{color:tint,marginTop:6}]}>{money(value)}</Text>
    </View>;
  }

  function shortcut(label:string,icon:IconName,tint:string,path:Href) {
    return <Pressable onPress={() => go(path)} style={[s.shortcut,card]}>
      <View style={[s.iconBox,{backgroundColor:`${tint}18`}]}>
        <Ionicons name={icon} size={24} color={tint}/>
      </View>
      <Text style={{color:c.text,fontSize:12,fontWeight:'600',textAlign:'center'}}>{label}</Text>
    </Pressable>;
  }

  function comparison(label:string,value:number|null,expense=false) {
    const positive = value !== null && (expense ? value <= 0 : value >= 0);
    const tint = value === null || value === 0 ? c.muted : positive ? c.income : c.expense;
    return <View style={[s.row,{justifyContent:'space-between',marginTop:12}]}>
      <Text style={{color:c.muted,fontSize:13}}>{label}</Text>
      <View style={s.row}>
        {value !== null && <Ionicons name={value > 0 ? 'trending-up-outline' : value < 0 ? 'trending-down-outline' : 'remove-outline'} size={18} color={tint}/>}
        <Text style={{color:tint,fontWeight:'700'}}>
          {value === null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(1)}%`}
        </Text>
      </View>
    </View>;
  }

  function transactionRow(item:Transaction) {
    const category = categories.find(x => x.id === item.categoryId);
    const income = item.type === 'income';
    const tint = income ? c.income : c.expense;
    return <Pressable key={item.id} onPress={() => router.push({pathname:'/edit-expense',params:{id:String(item.id)}})} style={[s.transaction,{borderColor:c.border}]}>
      <View style={[s.iconBox,{backgroundColor:`${category?.color ?? tint}22`}]}>
        <Ionicons name={safeIcon(category?.icon ?? 'wallet-outline')} size={23} color={category?.color ?? tint}/>
      </View>
      <View style={s.flex}>
        <Text numberOfLines={1} style={[s.label,{color:c.text}]}>{category ? getCategoryLabel(category,language) : item.category}</Text>
        {!!item.description && <Text numberOfLines={1} style={[s.small,{color:c.muted}]}>{item.description}</Text>}
        <Text style={[s.small,{color:c.muted}]}>{formatDate(item.date)}</Text>
      </View>
      <Text style={{color:tint,fontWeight:'700'}}>{showBalance ? `${income ? '+' : '-'}${formatMoney(item.amount)}` : '••••'}</Text>
      <Ionicons name="chevron-forward" size={16} color={c.muted}/>
    </Pressable>;
  }

  return <View style={[s.container,{backgroundColor:c.background}]}>
    <Stack.Screen options={{headerShown:false}}/>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {void load(true);}} tintColor={c.accent} colors={[c.accent]}/>}>
      <View style={s.content}>
        <View style={[s.row,{marginBottom:24}]}>
          <View style={[s.logo,{backgroundColor:c.accent}]}>
            <Ionicons name="wallet-outline" size={27} color="#FFF"/>
          </View>
          <View style={s.flex}>
            <Text style={[s.title,{color:c.text}]}>Expenses Calculator</Text>
            <Text style={[s.small,{color:c.muted}]}>Made by Silia</Text>
          </View>
          <Pressable onPress={() => go('/settings')} style={[s.action,card]}>
            <Ionicons name="settings-outline" size={23} color={c.text}/>
          </Pressable>
        </View>

        {loading ? <ActivityIndicator size="large" color={c.accent} style={{margin:50}}/> : loadError ? (
          <Pressable onPress={() => {void load();}} style={[s.empty,card]}>
            <Ionicons name="refresh-outline" size={36} color={c.danger}/>
            <Text style={{color:c.danger}}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.','Loading failed. Try again.')}</Text>
          </Pressable>
        ) : <>
          <View style={[s.hero,{backgroundColor:'#25365D'}]}>
            <View style={s.row}>
              <Text style={[s.flex,{color:'#BFCDF1',fontSize:14}]}>{tr('Συνολικό υπόλοιπο','Total balance')}</Text>
              <Pressable onPress={() => {void toggleBalanceVisibility();}}>
                <Ionicons name={showBalance ? 'eye-outline' : 'eye-off-outline'} size={25} color="#DCE5FF"/>
              </Pressable>
            </View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={s.heroAmount}>{money(overall.balance)}</Text>
            <View style={[s.row,{marginTop:18}]}>
              <View style={s.flex}>
                <Text style={{color:'#BFCDF1',fontSize:12}}>{tr('Συνολικά έσοδα','Total income')}</Text>
                <Text style={[s.heroMetric,{color:'#6EE7B7'}]}>{money(overall.income)}</Text>
              </View>
              <View style={s.flex}>
                <Text style={{color:'#BFCDF1',fontSize:12}}>{tr('Συνολικά έξοδα','Total expenses')}</Text>
                <Text style={[s.heroMetric,{color:'#FDA4AF'}]}>{money(overall.expenses)}</Text>
              </View>
            </View>
          </View>

          <View style={[s.period,card]}>
            <Pressable onPress={() => changeMonth(-1)} style={s.action}>
              <Ionicons name="chevron-back" size={23} color={c.text}/>
            </Pressable>
            <Pressable onPress={() => {setPickerYear(year);setPicker(true);}} style={[s.flex,{alignItems:'center'}]}>
              <View style={s.row}>
                <Ionicons name="calendar-outline" size={18} color={c.accent}/>
                <Text style={[s.section,{color:c.text,textTransform:'capitalize'}]}>{formatMonth(year,month)}</Text>
              </View>
              <Text style={[s.small,{color:c.muted}]}>{tr('Επιλογή μήνα','Select month')}</Text>
            </Pressable>
            <Pressable onPress={() => changeMonth(1)} style={s.action}>
              <Ionicons name="chevron-forward" size={23} color={c.text}/>
            </Pressable>
          </View>

          {heading(tr('Μηνιαία επισκόπηση','Monthly overview'))}
          <View style={s.grid}>
            {metric(tr('Μηνιαία έσοδα','Monthly income'),monthly.income,'arrow-down-circle-outline',c.income,c.incomeSoft)}
            {metric(tr('Μηνιαία έξοδα','Monthly expenses'),monthly.expenses,'arrow-up-circle-outline',c.expense,c.expenseSoft)}
            {metric(tr('Σημερινά έξοδα','Today expenses'),todayExpenses,'today-outline',c.accent,c.accentSoft)}
            {metric(tr('Εβδομαδιαία έξοδα','Weekly expenses'),weekExpenses,'calendar-outline',c.warning,c.warningSoft)}
          </View>

          <View style={[s.card,card]}>
            <View style={s.row}>
              <View style={s.flex}>
                <Text style={[s.small,{color:c.muted}]}>{tr('Μηνιαίο υπόλοιπο','Monthly balance')}</Text>
                <Text style={[s.balance,{color:monthly.balance >= 0 ? c.income : c.expense}]}>{money(monthly.balance)}</Text>
              </View>
              <View style={[s.iconBox,{backgroundColor:c.accentSoft}]}>
                <Ionicons name="stats-chart-outline" size={24} color={c.accent}/>
              </View>
            </View>
            <View style={[s.row,{marginTop:15}]}>
              <View style={[s.flex,{backgroundColor:c.incomeSoft,borderRadius:12,padding:12}]}>
                <Text style={[s.small,{color:c.income}]}>{tr('Έσοδα','Income')}</Text>
                {bar(monthly.income/Math.max(monthly.income,monthly.expenses,1)*100,c.income)}
                <Text style={{color:c.income,fontWeight:'700'}}>{money(monthly.income)}</Text>
              </View>
              <View style={[s.flex,{backgroundColor:c.expenseSoft,borderRadius:12,padding:12}]}>
                <Text style={[s.small,{color:c.expense}]}>{tr('Έξοδα','Expenses')}</Text>
                {bar(monthly.expenses/Math.max(monthly.income,monthly.expenses,1)*100,c.expense)}
                <Text style={{color:c.expense,fontWeight:'700'}}>{money(monthly.expenses)}</Text>
              </View>
            </View>
            <View style={[s.separator,{borderColor:c.border}]}/>
            <Text style={[s.label,{color:c.text}]}>{tr('Σύγκριση με προηγούμενο μήνα','Previous month comparison')}</Text>
            {comparison(tr('Μεταβολή εσόδων','Income change'),incomeChange)}
            {comparison(tr('Μεταβολή εξόδων','Expense change'),expenseChange,true)}
            <Text style={[s.small,{color:c.muted,marginTop:12}]}>{monthlyItems.length} {tr('συναλλαγές αυτόν τον μήνα','transactions this month')}</Text>
          </View>

          {heading(tr('Οικονομικά εργαλεία','Financial tools'))}
          <View style={[s.grid,{marginBottom:20}]}>
            {shortcut(tr('Κατηγορίες','Categories'),'grid-outline','#8B7CF6','/categories')}
            {shortcut(tr('Προϋπολογισμός','Budgets'),'wallet-outline',c.accent,'/budgets')}
            {shortcut(tr('Αποταμίευση','Savings'),'flag-outline',c.income,'./savings')}
            {shortcut(tr('Επαναλαμβανόμενες','Recurring'),'repeat-outline',c.warning,'./recurring')}
          </View>

          <View style={[s.row,{marginBottom:24}]}>
            <Pressable onPress={() => router.push({pathname:'/add-expense',params:{type:'expense'}})} style={[s.quickButton,{backgroundColor:c.expenseSoft}]}>
              <Ionicons name="remove-circle-outline" size={23} color={c.expense}/>
              <Text style={{color:c.expense,fontWeight:'700'}}>{tr('Νέο έξοδο','New expense')}</Text>
            </Pressable>
            <Pressable onPress={() => router.push({pathname:'/add-expense',params:{type:'income'}})} style={[s.quickButton,{backgroundColor:c.incomeSoft}]}>
              <Ionicons name="add-circle-outline" size={23} color={c.income}/>
              <Text style={{color:c.income,fontWeight:'700'}}>{tr('Νέο έσοδο','New income')}</Text>
            </Pressable>
          </View>

          {showBudget && <>
            {heading(tr('Μηνιαίος προϋπολογισμός','Monthly budget'),'/budgets')}
            <Pressable onPress={() => go('/budgets')} style={[s.card,card]}>
              {budget ? <>
                <View style={s.row}>
                  <View style={s.flex}>
                    <Text style={[s.small,{color:c.muted}]}>{tr('Χρησιμοποιήθηκαν','Spent')}</Text>
                    <Text style={[s.amount,{color:c.text,marginTop:5}]}>{money(monthly.expenses)}</Text>
                  </View>
                  <Text style={{color:budgetColor,fontWeight:'700'}}>{budgetPercentage.toFixed(1)}%</Text>
                </View>
                {bar(budgetPercentage,budgetColor)}
                <View style={[s.row,{justifyContent:'space-between'}]}>
                  <Text style={[s.small,{color:c.muted}]}>{tr('Όριο','Limit')}: {money(budget.amount)}</Text>
                  <Text style={[s.small,{color:budgetColor}]}>{monthly.expenses > budget.amount ? tr('Υπέρβαση','Exceeded') : tr('Απομένουν','Remaining')}: {money(Math.abs(budget.amount-monthly.expenses))}</Text>
                </View>
              </> : <View style={s.row}>
                <Ionicons name="wallet-outline" size={30} color={c.accent}/>
                <View style={s.flex}>
                  <Text style={[s.label,{color:c.text}]}>{tr('Όρισε τον προϋπολογισμό σου','Set your budget')}</Text>
                  <Text style={[s.small,{color:c.muted}]}>{tr('Έλεγξε τα μηνιαία έξοδά σου','Manage your monthly expenses')}</Text>
                </View>
                <Ionicons name="add-circle-outline" size={25} color={c.accent}/>
              </View>}
            </Pressable>
          </>}

          {showSavings && <>
            {heading(tr('Στόχοι αποταμίευσης','Savings goals'),'./savings')}
            <Pressable onPress={() => go('./savings')} style={[s.card,card]}>
              {activeGoals.length > 0 ? <>
                <View style={s.row}>
                  <View style={[s.iconBox,{backgroundColor:c.incomeSoft}]}>
                    <Ionicons name="flag-outline" size={24} color={c.income}/>
                  </View>
                  <View style={s.flex}>
                    <Text style={[s.small,{color:c.muted}]}>{tr('Συνολική αποταμίευση','Total savings')}</Text>
                    <Text style={[s.amount,{color:c.income}]}>{money(totalSaved)}</Text>
                  </View>
                  <Text style={{color:c.income,fontWeight:'700'}}>{savingsPercentage.toFixed(1)}%</Text>
                </View>
                {bar(savingsPercentage,c.income)}
                <Text style={[s.small,{color:c.muted}]}>{tr('Συνολικός στόχος','Total target')}: {money(totalTarget)}</Text>
                {goalProgress.slice(0,3).map(goal => <View key={goal.id} style={{marginTop:15}}>
                  <View style={[s.row,{justifyContent:'space-between'}]}>
                    <Text style={{color:c.text,fontWeight:'600'}}>{goal.name}</Text>
                    <Text style={[s.small,{color:c.muted}]}>{money(goal.saved)} / {money(goal.targetAmount)}</Text>
                  </View>
                  {bar(goal.percentage,goal.color)}
                </View>)}
              </> : <View style={s.row}>
                <Ionicons name="flag-outline" size={30} color={c.income}/>
                <View style={s.flex}>
                  <Text style={[s.label,{color:c.text}]}>{tr('Δημιούργησε έναν στόχο','Create a savings goal')}</Text>
                  <Text style={[s.small,{color:c.muted}]}>{tr('Ξεκίνα την αποταμίευση','Start saving today')}</Text>
                </View>
                <Ionicons name="add-circle-outline" size={25} color={c.income}/>
              </View>}
            </Pressable>
          </>}

          {heading(tr('Έξοδα ανά κατηγορία','Expenses by category'),'/analytics')}
          <View style={[s.card,card]}>
            {breakdown.length === 0 ? <View style={s.empty}>
              <Ionicons name="pie-chart-outline" size={40} color={c.accent}/>
              <Text style={{color:c.muted}}>{tr('Δεν υπάρχουν έξοδα αυτόν τον μήνα.','No expenses this month.')}</Text>
            </View> : <>
              <View style={s.segmentedBar}>
                {breakdown.map(item => <View key={item.id} style={{flex:item.cents,backgroundColor:item.color}}/>)}
              </View>
              {breakdown.map(item => <View key={item.id} style={{marginTop:16}}>
                <View style={s.row}>
                  <View style={[s.iconBox,{backgroundColor:`${item.color}22`}]}>
                    <Ionicons name={safeIcon(item.icon)} size={22} color={item.color}/>
                  </View>
                  <View style={s.flex}>
                    <Text style={[s.label,{color:c.text}]}>{item.name}</Text>
                    <Text style={[s.small,{color:c.muted}]}>{item.count} {tr('συναλλαγές','transactions')}</Text>
                  </View>
                  <View style={{alignItems:'flex-end'}}>
                    <Text style={{color:c.text,fontWeight:'700'}}>{money(item.amount)}</Text>
                    <Text style={[s.small,{color:item.color}]}>{item.percentage.toFixed(1)}%</Text>
                  </View>
                </View>
                {bar(item.percentage,item.color)}
              </View>)}
            </>}
          </View>

          {heading(tr('Επόμενες συναλλαγές','Upcoming transactions'),'./recurring')}
          <View style={[s.card,card]}>
            {upcoming.length === 0 ? <Text style={{color:c.muted,textAlign:'center',padding:12}}>{tr('Δεν υπάρχουν προγραμματισμένες συναλλαγές.','No scheduled transactions.')}</Text> :
              upcoming.map(item => {
                const category = categories.find(x => x.id === item.categoryId);
                const tint = item.type === 'income' ? c.income : c.expense;
                return <Pressable key={item.id} onPress={() => go('./recurring')} style={[s.transaction,{borderColor:c.border}]}>
                  <View style={[s.iconBox,{backgroundColor:c.accentSoft}]}>
                    <Ionicons name="repeat-outline" size={23} color={c.accent}/>
                  </View>
                  <View style={s.flex}>
                    <Text style={[s.label,{color:c.text}]}>{category ? getCategoryLabel(category,language) : item.category}</Text>
                    <Text style={[s.small,{color:c.muted}]}>{translateFrequency(item.frequency)}</Text>
                    <Text style={[s.small,{color:item.nextRunDate && item.nextRunDate <= today ? c.warning : c.muted}]}>{item.nextRunDate ? formatDate(item.nextRunDate) : '—'}</Text>
                  </View>
                  <Text style={{color:tint,fontWeight:'700'}}>{showBalance ? `${item.type === 'income' ? '+' : '-'}${formatMoney(item.amount)}` : '••••'}</Text>
                </Pressable>;
              })}
          </View>

          {heading(tr('Πρόσφατες συναλλαγές μήνα','Recent monthly transactions'),'/history')}
          <View style={[s.card,card]}>
            {recent.length > 0 ? recent.map(transactionRow) : <View style={s.empty}>
              <Ionicons name="receipt-outline" size={40} color={c.accent}/>
              <Text style={{color:c.muted,textAlign:'center'}}>{tr('Δεν υπάρχουν συναλλαγές.','No transactions yet.')}</Text>
            </View>}
          </View>
          <Pressable onPress={() => go('/analytics')} style={[s.analyticsButton,{backgroundColor:c.accent}]}>
            <Ionicons name="stats-chart-outline" size={23} color="#FFF"/>
            <Text style={{color:'#FFF',fontWeight:'700'}}>{tr('Αναλυτικά στατιστικά','Detailed analytics')}</Text>
            <Ionicons name="chevron-forward" size={20} color="#FFF"/>
          </Pressable>
        </>}
        <Text style={[s.footer,{color:c.muted}]}>Expenses Calculator · Made by Silia</Text>
      </View>
    </ScrollView>

    <Modal visible={picker} transparent animationType="fade" onRequestClose={() => setPicker(false)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <View style={s.row}>
            <Text style={[s.section,s.flex,{color:c.text}]}>{tr('Επιλογή περιόδου','Select period')}</Text>
            <Pressable onPress={() => setPicker(false)}><Ionicons name="close" size={25} color={c.muted}/></Pressable>
          </View>
          <View style={[s.row,{justifyContent:'space-between',marginVertical:20}]}>
            <Pressable onPress={() => setPickerYear(y => Math.max(1900,y-1))} style={s.action}>
              <Ionicons name="chevron-back" size={24} color={c.text}/>
            </Pressable>
            <Text style={[s.balance,{color:c.text}]}>{pickerYear}</Text>
            <Pressable onPress={() => setPickerYear(y => Math.min(9999,y+1))} style={s.action}>
              <Ionicons name="chevron-forward" size={24} color={c.text}/>
            </Pressable>
          </View>
          <View style={s.monthGrid}>
            {Array.from({length:12},(_,i) => i+1).map(item => {
              const selected = pickerYear === year && item === month;
              const name = new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-IE',{month:'short'}).format(new Date(pickerYear,item-1,1));
              return <Pressable key={item} onPress={() => {setYear(pickerYear);setMonth(item);setPicker(false);}} style={[s.monthChoice,{backgroundColor:selected ? c.accentSoft : c.input,borderColor:selected ? c.accent : c.border}]}>
                <Text style={{color:selected ? c.accent : c.text,fontWeight:'600',textTransform:'capitalize'}}>{name}</Text>
              </Pressable>;
            })}
          </View>
          <Pressable onPress={() => {const d = new Date();setYear(d.getFullYear());setMonth(d.getMonth()+1);setPicker(false);}} style={[s.analyticsButton,{backgroundColor:c.accent,marginTop:20}]}>
            <Text style={{color:'#FFF',fontWeight:'700'}}>{tr('Τρέχων μήνας','Current month')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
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
  transaction:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:13,borderBottomWidth:1},
  empty:{padding:22,alignItems:'center',gap:12,borderRadius:18},
  analyticsButton:{minHeight:52,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,paddingHorizontal:12},
  footer:{fontSize:11,textAlign:'center',marginTop:25},
  overlay:{flex:1,alignItems:'center',justifyContent:'center',padding:18},
  modal:{width:'100%',maxWidth:450,borderWidth:1,borderRadius:24,padding:22},
  monthGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},
  monthChoice:{width:'31%',minHeight:48,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'}
});