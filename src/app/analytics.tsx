import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCategoryLabel } from '../constants/categories';
import { usePreferences } from '../context/PreferencesContext';
import { getCategories, getTransactions } from '../database/expensesdb';
import type { Category, Transaction, TransactionType } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type Period = 'month' | 'year' | 'custom';
type ChartPoint = { label:string; income:number; expenses:number; balance:number };

const safeIcon = (name:string):IconName =>
  Object.prototype.hasOwnProperty.call(Ionicons.glyphMap,name)
    ? name as IconName : 'pricetag-outline';

function localDate(d:Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function dateObject(value:string) {
  const [y,m,d] = value.split('-').map(Number);
  return new Date(y,m-1,d);
}

function validDate(value:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = dateObject(value);
  return Number.isFinite(d.getTime()) && d.getFullYear() >= 1900 &&
    d.getFullYear() <= 9999 && localDate(d) === value;
}

function addDays(value:string,days:number) {
  const d = dateObject(value);
  d.setDate(d.getDate()+days);
  return localDate(d);
}

function daysBetween(start:string,end:string) {
  const a = dateObject(start);
  const b = dateObject(end);
  return Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-
    Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000)+1;
}

function summarize(items:Transaction[]) {
  let income = 0,expenses = 0,incomeCount = 0,expenseCount = 0;
  items.forEach(item => {
    if (item.type === 'income') {
      income += item.amountCents;
      incomeCount++;
    } else {
      expenses += item.amountCents;
      expenseCount++;
    }
  });
  return {
    income:income/100,expenses:expenses/100,
    balance:(income-expenses)/100,
    incomeCount,expenseCount,count:items.length
  };
}

function change(current:number,previous:number) {
  return previous === 0 ? null : (current-previous)/Math.abs(previous)*100;
}

export default function AnalyticsScreen() {
  const { colors:c,greek,language,formatMoney,formatMonth,formatDate } = usePreferences();
  const tr = (el:string,en:string) => greek ? el : en;
  const now = new Date();
  const today = localDate(now);
  const [transactions,setTransactions] = useState<Transaction[]>([]);
  const [categories,setCategories] = useState<Category[]>([]);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [loadError,setLoadError] = useState(false);
  const [period,setPeriod] = useState<Period>('month');
  const [year,setYear] = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()+1);
  const [customStart,setCustomStart] = useState(localDate(new Date(now.getFullYear(),now.getMonth(),1)));
  const [customEnd,setCustomEnd] = useState(today);
  const [draftStart,setDraftStart] = useState(customStart);
  const [draftEnd,setDraftEnd] = useState(customEnd);
  const [dateError,setDateError] = useState('');
  const [customModal,setCustomModal] = useState(false);
  const [picker,setPicker] = useState(false);
  const [pickerYear,setPickerYear] = useState(year);
  const [categoryType,setCategoryType] = useState<TransactionType>('expense');
  const [selectedCategory,setSelectedCategory] = useState<string|null>(null);
  const [showDaily,setShowDaily] = useState(false);
  const [showMonthlyTable,setShowMonthlyTable] = useState(true);
  const request = useRef(0);

  const load = useCallback(async (refresh=false) => {
    const current = ++request.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(false);
    try {
      const [items,cats] = await Promise.all([
        getTransactions(),getCategories(undefined,true)
      ]);
      if (current !== request.current) return;
      setTransactions(items);
      setCategories(cats);
    } catch (error) {
      if (current === request.current) setLoadError(true);
      console.error('[ANALYTICS]',error);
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

  const range = useMemo(() => {
    if (period === 'custom') {
      const days = daysBetween(customStart,customEnd);
      return {
        start:customStart,end:customEnd,
        previousStart:addDays(customStart,-days),
        previousEnd:addDays(customStart,-1)
      };
    }
    if (period === 'year') {
      return {
        start:`${year}-01-01`,end:`${year}-12-31`,
        previousStart:`${year-1}-01-01`,
        previousEnd:`${year-1}-12-31`
      };
    }
    return {
      start:localDate(new Date(year,month-1,1)),
      end:localDate(new Date(year,month,0)),
      previousStart:localDate(new Date(year,month-2,1)),
      previousEnd:localDate(new Date(year,month-1,0))
    };
  },[period,year,month,customStart,customEnd]);

  const items = useMemo(() =>
    transactions.filter(x => x.date >= range.start && x.date <= range.end),
    [transactions,range]);

  const previousItems = useMemo(() =>
    transactions.filter(x => x.date >= range.previousStart && x.date <= range.previousEnd),
    [transactions,range]);

  const summary = useMemo(() => summarize(items),[items]);
  const previous = useMemo(() => summarize(previousItems),[previousItems]);
  const categoryMap = useMemo(() => new Map(categories.map(x => [x.id,x])),[categories]);

  const breakdown = useMemo(() => {
    const map = new Map<string,{
      id:string;name:string;icon:string;color:string;cents:number;count:number
    }>();
    items.filter(x => x.type === categoryType).forEach(item => {
      const category = categoryMap.get(item.categoryId);
      const old = map.get(item.categoryId);
      map.set(item.categoryId,{
        id:item.categoryId,
        name:category ? getCategoryLabel(category,language) : item.category,
        icon:category?.icon ?? 'pricetag-outline',
        color:category?.color ?? '#557CF5',
        cents:(old?.cents ?? 0)+item.amountCents,
        count:(old?.count ?? 0)+1
      });
    });
    const total = categoryType === 'income' ? summary.income : summary.expenses;
    return Array.from(map.values()).map(item => ({
      ...item,amount:item.cents/100,
      percentage:total > 0 ? item.cents/(total*100)*100 : 0
    })).sort((a,b) => b.cents-a.cents);
  },[items,categoryType,categoryMap,language,summary]);

  const analysisYear = period === 'custom' ? dateObject(customEnd).getFullYear() : year;

  const monthlyData = useMemo(() =>
    Array.from({length:12},(_,i) => {
      const m = i+1;
      const prefix = `${analysisYear}-${String(m).padStart(2,'0')}`;
      const result = summarize(transactions.filter(x => x.date.startsWith(prefix)));
      return {
        month:m,year:analysisYear,
        label:new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-IE',{month:'short'})
          .format(new Date(analysisYear,i,1)),
        ...result
      };
    }),[transactions,analysisYear,greek]);

  const annualSummary = useMemo(() =>
    summarize(transactions.filter(x => x.date.startsWith(`${analysisYear}-`))),
    [transactions,analysisYear]);

  const dailyData = useMemo(() => {
    const map = new Map<string,Transaction[]>();
    items.forEach(item => {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date,list);
    });
    return Array.from(map.entries()).sort(([a],[b]) => a.localeCompare(b))
      .map(([date,list]) => ({
        date,label:formatDate(date,{day:'numeric',month:'short'}),
        ...summarize(list)
      }));
  },[items,formatDate]);

  const elapsedEnd = range.end > today ? today : range.end;
  const elapsedDays = elapsedEnd < range.start ? 0 : daysBetween(range.start,elapsedEnd);
  const elapsedExpenses = items.filter(x => x.date <= elapsedEnd && x.type === 'expense')
    .reduce((sum,x) => sum+x.amountCents,0)/100;
  const averageDaily = elapsedDays > 0 ? elapsedExpenses/elapsedDays : 0;

  const firstMonth = dateObject(range.start);
  const lastMonth = dateObject(elapsedEnd);
  const elapsedMonths = elapsedDays > 0 ?
    (lastMonth.getFullYear()-firstMonth.getFullYear())*12+
    lastMonth.getMonth()-firstMonth.getMonth()+1 : 0;
  const averageMonthly = elapsedMonths > 0 ? elapsedExpenses/elapsedMonths : 0;
  const savingsRate = summary.income > 0 ? summary.balance/summary.income*100 : null;

  const largestExpense = items.filter(x => x.type === 'expense')
    .reduce<Transaction|null>((best,item) =>
      !best || item.amountCents > best.amountCents ? item : best,null);
  const largestIncome = items.filter(x => x.type === 'income')
    .reduce<Transaction|null>((best,item) =>
      !best || item.amountCents > best.amountCents ? item : best,null);

  const incomeChange = change(summary.income,previous.income);
  const expenseChange = change(summary.expenses,previous.expenses);
  const card = {backgroundColor:c.card,borderColor:c.border};
  const inputStyle = {backgroundColor:c.input,borderColor:c.border,color:c.text};

  function movePeriod(direction:number) {
    setSelectedCategory(null);
    if (period === 'year') {
      setYear(y => Math.max(1900,Math.min(9999,y+direction)));
    } else if (period === 'month') {
      const d = new Date(year,month-1+direction,1);
      if (d.getFullYear() < 1900 || d.getFullYear() > 9999) return;
      setYear(d.getFullYear());
      setMonth(d.getMonth()+1);
    } else {
      const days = daysBetween(customStart,customEnd);
      const start = addDays(customStart,direction*days);
      const end = addDays(customEnd,direction*days);
      if (validDate(start) && validDate(end)) {
        setCustomStart(start);
        setCustomEnd(end);
      }
    }
  }

  function openCustom() {
    setDraftStart(customStart);
    setDraftEnd(customEnd);
    setDateError('');
    setCustomModal(true);
  }

  function applyCustom() {
    if (!validDate(draftStart) || !validDate(draftEnd))
      return setDateError(tr('Μη έγκυρες ημερομηνίες.','Invalid dates.'));
    if (draftStart > draftEnd)
      return setDateError(tr('Η έναρξη πρέπει να προηγείται της λήξης.','Start date must precede end date.'));
    setCustomStart(draftStart);
    setCustomEnd(draftEnd);
    setPeriod('custom');
    setSelectedCategory(null);
    setCustomModal(false);
  }

  function selectPeriod(value:Period) {
    setSelectedCategory(null);
    if (value === 'custom') openCustom();
    else setPeriod(value);
  }

  function bar(value:number,color:string) {
    return <View style={[s.track,{backgroundColor:c.track}]}>
      <View style={[s.bar,{
        backgroundColor:color,
        width:`${Math.max(0,Math.min(100,value))}%`
      }]}/>
    </View>;
  }

  function metric(label:string,value:string,icon:IconName,tint:string,background:string) {
    return <View style={[s.metric,card]}>
      <View style={[s.iconBox,{backgroundColor:background}]}>
        <Ionicons name={icon} size={23} color={tint}/>
      </View>
      <Text style={[s.small,{color:c.muted,marginTop:10}]}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[s.amount,{color:tint,marginTop:6}]}>{value}</Text>
    </View>;
  }

  function comparison(label:string,current:number,old:number,percentage:number|null,expense=false) {
    const tint = percentage === null || percentage === 0 ? c.muted :
      (expense ? percentage < 0 : percentage > 0) ? c.income : c.expense;
    return <View style={[s.comparison,{borderColor:c.border}]}>
      <View style={s.row}>
        <Text style={[s.label,s.flex,{color:c.text}]}>{label}</Text>
        <Text style={{color:tint,fontWeight:'700'}}>
          {percentage === null ? '—' : `${percentage > 0 ? '+' : ''}${percentage.toFixed(1)}%`}
        </Text>
      </View>
      <View style={[s.row,{marginTop:12}]}>
        <View style={s.flex}>
          <Text style={[s.small,{color:c.muted}]}>{tr('Επιλεγμένη περίοδος','Selected period')}</Text>
          <Text style={[s.label,{color:c.text,marginTop:4}]}>{formatMoney(current)}</Text>
        </View>
        <View style={s.flex}>
          <Text style={[s.small,{color:c.muted}]}>{tr('Προηγούμενη περίοδος','Previous period')}</Text>
          <Text style={[s.label,{color:c.text,marginTop:4}]}>{formatMoney(old)}</Text>
        </View>
      </View>
      {bar(current/Math.max(current,old,0.01)*100,c.accent)}
      {bar(old/Math.max(current,old,0.01)*100,c.muted)}
    </View>;
  }

  function chartLegend() {
    return <View style={[s.row,{justifyContent:'center',marginTop:15,gap:20}]}>
      <View style={s.row}>
        <View style={[s.dot,{backgroundColor:c.income}]}/>
        <Text style={[s.small,{color:c.muted}]}>{tr('Έσοδα','Income')}</Text>
      </View>
      <View style={s.row}>
        <View style={[s.dot,{backgroundColor:c.expense}]}/>
        <Text style={[s.small,{color:c.muted}]}>{tr('Έξοδα','Expenses')}</Text>
      </View>
    </View>;
  }

  function columnChart(data:ChartPoint[],minWidth=580) {
    const maximum = Math.max(1,...data.map(x => Math.max(x.income,x.expenses)));
    const ticks = [1,0.75,0.5,0.25,0];
    return <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{minWidth,width:Math.max(minWidth,data.length*48+65),paddingTop:12}}>
        <View style={{flexDirection:'row'}}>
          <View style={{width:65,height:190,justifyContent:'space-between',paddingRight:8}}>
            {ticks.map(value => <Text key={value} numberOfLines={1}
              style={{color:c.muted,fontSize:10,textAlign:'right'}}>
              {formatMoney(maximum*value,{compact:true})}
            </Text>)}
          </View>
          <View style={{flex:1,height:190}}>
            <View style={StyleSheet.absoluteFill}>
              {ticks.map(value => <View key={value} style={{
                position:'absolute',top:`${(1-value)*100}%`,
                width:'100%',borderTopWidth:1,borderColor:c.border
              }}/>)}
            </View>
            <View style={{flex:1,flexDirection:'row',alignItems:'flex-end'}}>
              {data.map((point,index) => <View key={index} style={s.chartColumn}>
                <View style={[s.chartBar,{
                  backgroundColor:c.income,
                  height:`${point.income/maximum*100}%`
                }]}/>
                <View style={[s.chartBar,{
                  backgroundColor:c.expense,
                  height:`${point.expenses/maximum*100}%`
                }]}/>
              </View>)}
            </View>
          </View>
        </View>
        <View style={{flexDirection:'row',paddingLeft:65,marginTop:10}}>
          {data.map((point,index) => <View key={index} style={{flex:1,alignItems:'center'}}>
            <Text style={{color:c.muted,fontSize:10,textTransform:'capitalize'}}>{point.label}</Text>
          </View>)}
        </View>
      </View>
    </ScrollView>;
  }

  function donut() {
    const total = categoryType === 'income' ? summary.income : summary.expenses;
    const segments = 180;
    let cumulative = 0;
    const ranges = breakdown.map(item => {
      const start = cumulative;
      cumulative += item.percentage/100;
      return {...item,start,end:cumulative};
    });
    const selected = breakdown.find(x => x.id === selectedCategory);
    return <View style={s.donutContainer}>
      <View style={[s.donut,{backgroundColor:c.track}]}>
        {Array.from({length:segments},(_,i) => {
          const fraction = (i+0.5)/segments;
          const item = ranges.find(x => fraction >= x.start && fraction < x.end);
          const angle = i/segments*Math.PI*2-Math.PI/2;
          const radius = 85;
          return <View key={i} style={{
            position:'absolute',
            left:110+Math.cos(angle)*radius-2.2,
            top:110+Math.sin(angle)*radius-25,
            width:4.4,height:50,
            backgroundColor:item?.color ?? c.track,
            opacity:selectedCategory && item?.id !== selectedCategory ? 0.22 : 1,
            transform:[{rotate:`${i/segments*360}deg`}]
          }}/>;
        })}
        <View style={[s.donutCenter,{backgroundColor:c.card}]}>
          <Text numberOfLines={2} style={[s.small,{color:c.muted,textAlign:'center'}]}>
            {selected ? selected.name : categoryType === 'income' ?
              tr('Συνολικά έσοδα','Total income') : tr('Συνολικά έξοδα','Total expenses')}
          </Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={{
            color:c.text,fontSize:21,fontWeight:'700',marginTop:7
          }}>{formatMoney(selected?.amount ?? total)}</Text>
          {selected && <Text style={{color:selected.color,fontWeight:'600',marginTop:4}}>
            {selected.percentage.toFixed(1)}%
          </Text>}
        </View>
      </View>
    </View>;
  }

  function largestCard(item:Transaction|null,type:TransactionType) {
    const tint = type === 'income' ? c.income : c.expense;
    const category = item ? categoryMap.get(item.categoryId) : undefined;
    return <View style={[s.card,card]}>
      <View style={s.row}>
        <View style={[s.iconBox,{backgroundColor:type === 'income' ? c.incomeSoft : c.expenseSoft}]}>
          <Ionicons name={type === 'income' ? 'trending-up-outline' : 'trending-down-outline'} size={24} color={tint}/>
        </View>
        <View style={s.flex}>
          <Text style={[s.label,{color:c.text}]}>
            {type === 'income' ? tr('Μεγαλύτερο έσοδο','Largest income') : tr('Μεγαλύτερο έξοδο','Largest expense')}
          </Text>
          <Text style={[s.small,{color:c.muted}]}>
            {item ? category ? getCategoryLabel(category,language) : item.category : tr('Δεν υπάρχουν δεδομένα','No data')}
          </Text>
        </View>
        <Text style={[s.amount,{color:tint}]}>{item ? formatMoney(item.amount) : '—'}</Text>
      </View>
      {item && <View style={{marginTop:12}}>
        <Text style={[s.small,{color:c.muted}]}>{formatDate(item.date)}</Text>
        {!!item.description && <Text style={{color:c.text,marginTop:5}}>{item.description}</Text>}
      </View>}
    </View>;
  }

  return <View style={[s.container,{backgroundColor:c.background}]}>
    <Stack.Screen options={{headerShown:false}}/>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => {void load(true);}} tintColor={c.accent} colors={[c.accent]}/>}>
      <View style={s.content}>
        <View style={[s.row,{marginBottom:22}]}>
          <View style={s.flex}>
            <Text style={[s.title,{color:c.text}]}>{tr('Στατιστικά','Analytics')}</Text>
            <Text style={[s.small,{color:c.muted}]}>{tr('Αναλυτική εικόνα των οικονομικών σου','Understand your finances')}</Text>
          </View>
          <View style={[s.headerIcon,{backgroundColor:c.accentSoft}]}>
            <Ionicons name="stats-chart-outline" size={28} color={c.accent}/>
          </View>
        </View>

        <View style={[s.selector,card]}>
          {([
            ['month',tr('Μήνας','Month')],
            ['year',tr('Έτος','Year')],
            ['custom',tr('Περίοδος','Custom')]
          ] as [Period,string][]).map(([value,label]) =>
            <Pressable key={value} onPress={() => selectPeriod(value)}
              style={[s.tab,{backgroundColor:period === value ? c.accentSoft : 'transparent'}]}>
              <Text style={{color:period === value ? c.accent : c.muted,fontWeight:'600'}}>{label}</Text>
            </Pressable>)}
        </View>

        <View style={[s.period,card]}>
          <Pressable onPress={() => movePeriod(-1)} style={s.action}>
            <Ionicons name="chevron-back" size={24} color={c.text}/>
          </Pressable>
          <Pressable onPress={() => {
            if (period === 'custom') openCustom();
            else {setPickerYear(year);setPicker(true);}
          }} style={[s.flex,{alignItems:'center'}]}>
            <Text style={[s.section,{color:c.text,textTransform:'capitalize',textAlign:'center'}]}>
              {period === 'month' ? formatMonth(year,month) :
                period === 'year' ? String(year) :
                `${formatDate(customStart)} – ${formatDate(customEnd)}`}
            </Text>
            <Text style={[s.small,{color:c.muted}]}>{tr('Επιλογή περιόδου','Select period')}</Text>
          </Pressable>
          <Pressable onPress={() => movePeriod(1)} style={s.action}>
            <Ionicons name="chevron-forward" size={24} color={c.text}/>
          </Pressable>
        </View>

        {loading ? <ActivityIndicator size="large" color={c.accent} style={{margin:45}}/> :
          loadError ? <Pressable onPress={() => {void load();}} style={[s.empty,card]}>
            <Ionicons name="refresh-outline" size={35} color={c.danger}/>
            <Text style={{color:c.danger}}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.','Loading failed. Try again.')}</Text>
          </Pressable> : <>

          <View style={[s.hero,{backgroundColor:'#25365D'}]}>
            <Text style={{color:'#BFCDF1',fontSize:13}}>{tr('Καθαρό υπόλοιπο περιόδου','Net period balance')}</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[s.heroAmount,{
              color:summary.balance >= 0 ? '#6EE7B7' : '#FDA4AF'
            }]}>{formatMoney(summary.balance)}</Text>
            <View style={[s.row,{marginTop:18}]}>
              <View style={s.flex}>
                <Text style={{color:'#BFCDF1',fontSize:12}}>{tr('Έσοδα','Income')}</Text>
                <Text style={[s.heroMetric,{color:'#6EE7B7'}]}>{formatMoney(summary.income)}</Text>
              </View>
              <View style={s.flex}>
                <Text style={{color:'#BFCDF1',fontSize:12}}>{tr('Έξοδα','Expenses')}</Text>
                <Text style={[s.heroMetric,{color:'#FDA4AF'}]}>{formatMoney(summary.expenses)}</Text>
              </View>
            </View>
            <Text style={{color:'#BFCDF1',fontSize:12,marginTop:18}}>
              {summary.count} {tr('συναλλαγές','transactions')}
            </Text>
          </View>

          <Text style={[s.heading,{color:c.text}]}>{tr('Βασικοί δείκτες','Key indicators')}</Text>
          <View style={s.grid}>
            {metric(tr('Μέσο ημερήσιο έξοδο','Average daily expense'),formatMoney(averageDaily),'today-outline',c.accent,c.accentSoft)}
            {metric(tr('Μέσο μηνιαίο έξοδο','Average monthly expense'),formatMoney(averageMonthly),'calendar-outline',c.warning,c.warningSoft)}
            {metric(tr('Συναλλαγές εσόδων','Income transactions'),String(summary.incomeCount),'arrow-down-circle-outline',c.income,c.incomeSoft)}
            {metric(tr('Συναλλαγές εξόδων','Expense transactions'),String(summary.expenseCount),'arrow-up-circle-outline',c.expense,c.expenseSoft)}
          </View>

          <View style={[s.card,card]}>
            <View style={s.row}>
              <View style={[s.iconBox,{backgroundColor:c.incomeSoft}]}>
                <Ionicons name="wallet-outline" size={25} color={c.income}/>
              </View>
              <View style={s.flex}>
                <Text style={[s.section,{color:c.text}]}>{tr('Ποσοστό αποταμίευσης','Savings rate')}</Text>
                <Text style={[s.small,{color:c.muted}]}>{tr('Υπόλοιπο ως ποσοστό εσόδων','Balance as a share of income')}</Text>
              </View>
              <Text style={[s.amount,{color:savingsRate !== null && savingsRate < 0 ? c.expense : c.income}]}>
                {savingsRate === null ? '—' : `${savingsRate.toFixed(1)}%`}
              </Text>
            </View>
            {bar(savingsRate ?? 0,c.income)}
            <Text style={[s.small,{color:c.muted}]}>
              {savingsRate === null ? tr('Δεν υπάρχουν έσοδα για τον υπολογισμό.','No income available for calculation.') :
                savingsRate < 0 ? tr('Τα έξοδα υπερβαίνουν τα έσοδα.','Expenses exceed income.') :
                tr('Το ποσό που απομένει μετά τα έξοδα.','The amount remaining after expenses.')}
            </Text>
          </View>

          <Text style={[s.heading,{color:c.text}]}>{tr('Σύγκριση περιόδων','Period comparison')}</Text>
          <View style={[s.card,card]}>
            <Text style={[s.small,{color:c.muted}]}>
              {tr('Προηγούμενη περίοδος','Previous period')}: {formatDate(range.previousStart)} – {formatDate(range.previousEnd)}
            </Text>
            {comparison(tr('Έσοδα','Income'),summary.income,previous.income,incomeChange)}
            {comparison(tr('Έξοδα','Expenses'),summary.expenses,previous.expenses,expenseChange,true)}
            <View style={[s.row,{marginTop:16}]}>
              <Text style={[s.flex,{color:c.muted}]}>{tr('Μεταβολή υπολοίπου','Balance change')}</Text>
              <Text style={{color:summary.balance >= previous.balance ? c.income : c.expense,fontWeight:'700'}}>
                {summary.balance > previous.balance ? '+' : ''}{formatMoney(summary.balance-previous.balance)}
              </Text>
            </View>
          </View>

          <Text style={[s.heading,{color:c.text}]}>{tr('Ανάλυση ανά κατηγορία','Category analysis')}</Text>
          <View style={[s.card,card]}>
            <View style={[s.selector,{backgroundColor:c.input,borderColor:c.border}]}>
              {(['expense','income'] as const).map(type => {
                const tint = type === 'income' ? c.income : c.expense;
                return <Pressable key={type} onPress={() => {
                  setCategoryType(type);setSelectedCategory(null);
                }} style={[s.tab,{backgroundColor:categoryType === type ? `${tint}20` : 'transparent'}]}>
                  <Text style={{color:categoryType === type ? tint : c.muted,fontWeight:'600'}}>
                    {type === 'income' ? tr('Έσοδα','Income') : tr('Έξοδα','Expenses')}
                  </Text>
                </Pressable>;
              })}
            </View>

            {breakdown.length === 0 ? <View style={s.empty}>
              <Ionicons name="pie-chart-outline" size={48} color={c.accent}/>
              <Text style={{color:c.muted,textAlign:'center'}}>{tr('Δεν υπάρχουν δεδομένα για αυτή την περίοδο.','No data for this period.')}</Text>
            </View> : <>
              {donut()}
              <Text style={[s.small,{color:c.muted,textAlign:'center',marginBottom:18}]}>
                {tr('Πάτησε μια κατηγορία για λεπτομέρειες','Tap a category for details')}
              </Text>
              {breakdown.map(item => <Pressable key={item.id}
                onPress={() => setSelectedCategory(old => old === item.id ? null : item.id)}
                style={[s.categoryRow,{
                  backgroundColor:selectedCategory === item.id ? `${item.color}15` : 'transparent',
                  borderColor:selectedCategory === item.id ? item.color : c.border
                }]}>
                <View style={s.row}>
                  <View style={[s.iconBox,{backgroundColor:`${item.color}22`}]}>
                    <Ionicons name={safeIcon(item.icon)} size={23} color={item.color}/>
                  </View>
                  <View style={s.flex}>
                    <Text style={[s.label,{color:c.text}]}>{item.name}</Text>
                    <Text style={[s.small,{color:c.muted}]}>{item.count} {tr('συναλλαγές','transactions')}</Text>
                  </View>
                  <View style={{alignItems:'flex-end'}}>
                    <Text style={{color:c.text,fontWeight:'700'}}>{formatMoney(item.amount)}</Text>
                    <Text style={{color:item.color,fontSize:12,marginTop:4}}>{item.percentage.toFixed(1)}%</Text>
                  </View>
                </View>
                {bar(item.percentage,item.color)}
                {selectedCategory === item.id && <View style={{paddingTop:5}}>
                  <Text style={[s.small,{color:c.muted}]}>
                    {tr('Μέσο ποσό συναλλαγής','Average transaction')}: {formatMoney(item.amount/item.count)}
                  </Text>
                </View>}
              </Pressable>)}
            </>}
          </View>

          <Text style={[s.heading,{color:c.text}]}>{tr('Μηνιαία οικονομική εξέλιξη','Monthly financial trend')}</Text>
          <View style={[s.card,card]}>
            <View style={s.row}>
              <Text style={[s.section,s.flex,{color:c.text}]}>{analysisYear}</Text>
              <Ionicons name="bar-chart-outline" size={24} color={c.accent}/>
            </View>
            <Text style={[s.small,{color:c.muted,marginTop:5}]}>
              {tr('Έσοδα και έξοδα ανά μήνα','Income and expenses by month')}
            </Text>
            {columnChart(monthlyData)}
            {chartLegend()}
          </View>

          <View style={[s.card,card]}>
            <Pressable onPress={() => setShowMonthlyTable(old => !old)} style={s.row}>
              <Text style={[s.section,s.flex,{color:c.text}]}>{tr('Αναλυτικά ανά μήνα','Monthly breakdown')}</Text>
              <Ionicons name={showMonthlyTable ? 'chevron-up' : 'chevron-down'} size={21} color={c.muted}/>
            </Pressable>
            {showMonthlyTable && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginTop:16}}>
              <View style={{minWidth:480,width:'100%'}}>
                <View style={[s.tableRow,{backgroundColor:c.input}]}>
                  <Text style={[s.tableMonth,{color:c.muted,fontWeight:'700'}]}>{tr('Μήνας','Month')}</Text>
                  <Text style={[s.tableValue,{color:c.income,fontWeight:'700'}]}>{tr('Έσοδα','Income')}</Text>
                  <Text style={[s.tableValue,{color:c.expense,fontWeight:'700'}]}>{tr('Έξοδα','Expenses')}</Text>
                  <Text style={[s.tableValue,{color:c.accent,fontWeight:'700'}]}>{tr('Υπόλοιπο','Balance')}</Text>
                </View>
                {monthlyData.map(item => <Pressable key={item.month} onPress={() => {
                  setYear(analysisYear);setMonth(item.month);setPeriod('month');setSelectedCategory(null);
                }} style={[s.tableRow,{
                  borderBottomWidth:1,borderColor:c.border,
                  backgroundColor:period === 'month' && month === item.month ? c.accentSoft : 'transparent'
                }]}>
                  <Text style={[s.tableMonth,{color:c.text,textTransform:'capitalize'}]}>{item.label}</Text>
                  <Text style={[s.tableValue,{color:c.income}]}>{formatMoney(item.income)}</Text>
                  <Text style={[s.tableValue,{color:c.expense}]}>{formatMoney(item.expenses)}</Text>
                  <Text style={[s.tableValue,{color:item.balance >= 0 ? c.income : c.expense}]}>{formatMoney(item.balance)}</Text>
                </Pressable>)}
                <View style={[s.tableRow,{backgroundColor:c.accentSoft}]}>
                  <Text style={[s.tableMonth,{color:c.text,fontWeight:'700'}]}>{tr('Σύνολο','Total')}</Text>
                  <Text style={[s.tableValue,{color:c.income,fontWeight:'700'}]}>{formatMoney(annualSummary.income)}</Text>
                  <Text style={[s.tableValue,{color:c.expense,fontWeight:'700'}]}>{formatMoney(annualSummary.expenses)}</Text>
                  <Text style={[s.tableValue,{color:annualSummary.balance >= 0 ? c.income : c.expense,fontWeight:'700'}]}>{formatMoney(annualSummary.balance)}</Text>
                </View>
              </View>
            </ScrollView>}
          </View>

          <View style={[s.card,card]}>
            <Pressable onPress={() => setShowDaily(old => !old)} style={s.row}>
              <Ionicons name="pulse-outline" size={25} color={c.accent}/>
              <Text style={[s.section,s.flex,{color:c.text}]}>{tr('Ημερήσια εξέλιξη','Daily activity')}</Text>
              <Ionicons name={showDaily ? 'chevron-up' : 'chevron-down'} size={21} color={c.muted}/>
            </Pressable>
            {showDaily && <>
              {dailyData.length === 0 ? <Text style={[s.small,{color:c.muted,paddingVertical:20,textAlign:'center'}]}>
                {tr('Δεν υπάρχουν συναλλαγές.','No transactions.')}
              </Text> : <>
                <Text style={[s.small,{color:c.muted,marginTop:10}]}>
                  {tr('Τελευταίες 31 ημέρες με συναλλαγές','Latest 31 days with transactions')}
                </Text>
                {columnChart(dailyData.slice(-31),340)}
                {chartLegend()}
                {dailyData.slice(-31).reverse().map(item => <View key={item.date}
                  style={[s.dailyRow,{borderColor:c.border}]}>
                  <View style={s.flex}>
                    <Text style={[s.label,{color:c.text}]}>{formatDate(item.date)}</Text>
                    <Text style={[s.small,{color:c.muted}]}>{item.count} {tr('συναλλαγές','transactions')}</Text>
                  </View>
                  <View style={{alignItems:'flex-end'}}>
                    <Text style={{color:c.income,fontSize:12}}>+{formatMoney(item.income)}</Text>
                    <Text style={{color:c.expense,fontSize:12,marginTop:5}}>-{formatMoney(item.expenses)}</Text>
                  </View>
                </View>)}
              </>}
            </>}
          </View>

          <Text style={[s.heading,{color:c.text}]}>{tr('Μεγαλύτερες συναλλαγές','Largest transactions')}</Text>
          {largestCard(largestExpense,'expense')}
          {largestCard(largestIncome,'income')}

          <View style={[s.info,{backgroundColor:c.accentSoft}]}>
            <Ionicons name="information-circle-outline" size={24} color={c.accent}/>
            <Text style={[s.flex,s.small,{color:c.text}]}>
              {tr('Οι μέσοι όροι υπολογίζονται μέχρι τη σημερινή ημερομηνία. Το ποσοστό αποταμίευσης αφορά τη διαφορά εσόδων και εξόδων, όχι τις καταθέσεις στους στόχους αποταμίευσης.',
                'Averages are calculated up to today. Savings rate measures the difference between income and expenses, not deposits into savings goals.')}
            </Text>
          </View>
        </>}
        <Text style={[s.footer,{color:c.muted}]}>Expenses Calculator · Made by Silia</Text>
      </View>
    </ScrollView>

    <Modal visible={picker} transparent animationType="fade" onRequestClose={() => setPicker(false)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <View style={s.row}>
            <Text style={[s.section,s.flex,{color:c.text}]}>{tr('Επιλογή περιόδου','Select period')}</Text>
            <Pressable onPress={() => setPicker(false)}>
              <Ionicons name="close" size={26} color={c.muted}/>
            </Pressable>
          </View>
          <View style={[s.row,{justifyContent:'space-between',marginVertical:20}]}>
            <Pressable onPress={() => setPickerYear(y => Math.max(1900,y-1))} style={s.action}>
              <Ionicons name="chevron-back" size={24} color={c.text}/>
            </Pressable>
            <Text style={[s.amount,{color:c.text}]}>{pickerYear}</Text>
            <Pressable onPress={() => setPickerYear(y => Math.min(9999,y+1))} style={s.action}>
              <Ionicons name="chevron-forward" size={24} color={c.text}/>
            </Pressable>
          </View>
          {period === 'month' ? <View style={s.monthGrid}>
            {Array.from({length:12},(_,i) => i+1).map(item => {
              const selected = year === pickerYear && month === item;
              return <Pressable key={item} onPress={() => {
                setYear(pickerYear);setMonth(item);setSelectedCategory(null);setPicker(false);
              }} style={[s.monthChoice,{
                backgroundColor:selected ? c.accentSoft : c.input,
                borderColor:selected ? c.accent : c.border
              }]}>
                <Text style={{color:selected ? c.accent : c.text,fontWeight:'600',textTransform:'capitalize'}}>
                  {new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-IE',{month:'short'}).format(new Date(pickerYear,item-1,1))}
                </Text>
              </Pressable>;
            })}
          </View> : <Pressable onPress={() => {
            setYear(pickerYear);setSelectedCategory(null);setPicker(false);
          }} style={[s.button,{backgroundColor:c.accent}]}>
            <Text style={s.buttonText}>{tr('Επιλογή έτους','Select year')}</Text>
          </Pressable>}
          <Pressable onPress={() => {
            const d = new Date();
            setYear(d.getFullYear());setMonth(d.getMonth()+1);
            setSelectedCategory(null);setPicker(false);
          }} style={[s.button,{backgroundColor:c.accentSoft,marginTop:14}]}>
            <Text style={{color:c.accent,fontWeight:'700'}}>{tr('Τρέχουσα περίοδος','Current period')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>

    <Modal visible={customModal} transparent animationType="fade" onRequestClose={() => setCustomModal(false)}>
      <View style={[s.overlay,{backgroundColor:c.overlay}]}>
        <View style={[s.modal,card]}>
          <View style={s.row}>
            <Text style={[s.section,s.flex,{color:c.text}]}>{tr('Προσαρμοσμένη περίοδος','Custom period')}</Text>
            <Pressable onPress={() => setCustomModal(false)}>
              <Ionicons name="close" size={26} color={c.muted}/>
            </Pressable>
          </View>
          <Text style={[s.field,{color:c.text}]}>{tr('Από ημερομηνία','Start date')}</Text>
          <TextInput value={draftStart} onChangeText={value => {
            setDraftStart(value);setDateError('');
          }} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} maxLength={10} style={[s.input,inputStyle]}/>
          <Text style={[s.field,{color:c.text}]}>{tr('Έως ημερομηνία','End date')}</Text>
          <TextInput value={draftEnd} onChangeText={value => {
            setDraftEnd(value);setDateError('');
          }} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} maxLength={10} style={[s.input,inputStyle]}/>
          {!!dateError && <Text style={{color:c.danger,marginTop:12}}>{dateError}</Text>}
          <Pressable onPress={applyCustom} style={[s.button,{backgroundColor:c.accent,marginTop:22}]}>
            <Text style={s.buttonText}>{tr('Εφαρμογή','Apply')}</Text>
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
  row:{flexDirection:'row',alignItems:'center',gap:10},
  title:{fontSize:27,fontWeight:'700'},
  heading:{fontSize:18,fontWeight:'700',marginBottom:14,marginTop:5},
  section:{fontSize:16,fontWeight:'700'},
  label:{fontSize:14,fontWeight:'600'},
  small:{fontSize:12,lineHeight:18,marginTop:3},
  amount:{fontSize:21,fontWeight:'700'},
  headerIcon:{width:48,height:48,borderRadius:15,alignItems:'center',justifyContent:'center'},
  iconBox:{width:43,height:43,borderRadius:13,alignItems:'center',justifyContent:'center'},
  action:{width:42,height:42,borderRadius:12,alignItems:'center',justifyContent:'center'},
  selector:{flexDirection:'row',padding:5,gap:5,borderRadius:15,borderWidth:1,marginBottom:16},
  tab:{flex:1,minHeight:42,borderRadius:11,alignItems:'center',justifyContent:'center'},
  period:{flexDirection:'row',alignItems:'center',padding:10,borderWidth:1,borderRadius:17,marginBottom:20},
  hero:{padding:23,borderRadius:24,marginBottom:23},
  heroAmount:{fontSize:38,fontWeight:'700',marginTop:12},
  heroMetric:{fontSize:21,fontWeight:'700',marginTop:7},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:12,marginBottom:20},
  metric:{width:'48.5%',borderWidth:1,borderRadius:17,padding:15},
  card:{borderWidth:1,borderRadius:20,padding:17,marginBottom:20},
  track:{height:8,borderRadius:5,overflow:'hidden',marginVertical:9},
  bar:{height:8,borderRadius:5},
  comparison:{paddingVertical:16,borderBottomWidth:1},
  donutContainer:{alignItems:'center',justifyContent:'center',paddingVertical:12},
  donut:{width:220,height:220,borderRadius:110,overflow:'hidden',alignItems:'center',justifyContent:'center'},
  donutCenter:{width:128,height:128,borderRadius:64,alignItems:'center',justifyContent:'center',padding:12},
  categoryRow:{borderWidth:1,borderRadius:14,padding:12,marginBottom:10},
  dot:{width:11,height:11,borderRadius:4},
  chartColumn:{flex:1,height:'100%',flexDirection:'row',alignItems:'flex-end',justifyContent:'center',gap:4},
  chartBar:{width:13,borderTopLeftRadius:4,borderTopRightRadius:4},
  tableRow:{flexDirection:'row',alignItems:'center',paddingVertical:14,paddingHorizontal:8,borderRadius:5},
  tableMonth:{width:80,fontSize:12},
  tableValue:{flex:1,fontSize:12,textAlign:'right',paddingHorizontal:4},
  dailyRow:{flexDirection:'row',alignItems:'center',paddingVertical:13,borderBottomWidth:1,gap:10},
  empty:{alignItems:'center',justifyContent:'center',padding:25,gap:12,borderRadius:18},
  info:{flexDirection:'row',alignItems:'center',gap:10,padding:15,borderRadius:15},
  footer:{fontSize:11,textAlign:'center',marginTop:25},
  overlay:{flex:1,alignItems:'center',justifyContent:'center',padding:18},
  modal:{width:'100%',maxWidth:450,borderWidth:1,borderRadius:24,padding:22},
  monthGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},
  monthChoice:{width:'31%',minHeight:46,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},
  button:{minHeight:49,borderRadius:13,alignItems:'center',justifyContent:'center',paddingHorizontal:12},
  buttonText:{color:'#FFF',fontWeight:'700',fontSize:14},
  field:{fontSize:14,fontWeight:'600',marginTop:18,marginBottom:10},
  input:{borderWidth:1,borderRadius:12,minHeight:49,padding:12,fontSize:15}
});