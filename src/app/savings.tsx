import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { usePreferences } from '../context/PreferencesContext';
import {
    addSavingsContribution,
    archiveSavingsGoal,
    createSavingsGoal,
    deleteSavingsContribution,
    deleteSavingsGoal,
    getSavingsContributions,
    getSavingsGoals,
    restoreSavingsGoal,
    updateSavingsGoal
} from '../database/expensesdb';
import { translateError } from '../locales/i18n';
import type { SavingsContribution, SavingsContributionType, SavingsGoal } from '../types/finance';

type IconName = keyof typeof Ionicons.glyphMap;
type Action = 'archive' | 'restore' | 'delete' | 'contribution';
type GoalProgress = SavingsGoal & { saved: number; remaining: number; percentage: number };

const ICONS: IconName[] = ['wallet-outline','airplane-outline','car-outline','home-outline','school-outline','laptop-outline','phone-portrait-outline','gift-outline','heart-outline','fitness-outline','football-outline','cart-outline','diamond-outline','shield-checkmark-outline','sunny-outline','cash-outline'];
const COLORS = ['#557CF5','#36BC91','#F5A623','#EF7388','#8B7CF6','#4B9CF5','#EC81CF','#2CB8C5','#F97316','#84CC16','#64748B','#DC2626'];
const safeIcon = (name: string): IconName => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, name) ? name as IconName : 'wallet-outline';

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
function parseAmount(value: string) {
  const v = value.trim().replace(',','.');
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(v)) return NaN;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && Number.isSafeInteger(Math.round(n*100)) ? n : NaN;
}

export default function SavingsScreen() {
  const router = useRouter();
  const { colors: c, greek, currencySymbol, formatMoney, formatDate } = usePreferences();
  const tr = (el: string, en: string) => greek ? el : en;
  const [goals,setGoals] = useState<SavingsGoal[]>([]);
  const [contributions,setContributions] = useState<SavingsContribution[]>([]);
  const [loading,setLoading] = useState(true);
  const [loadError,setLoadError] = useState(false);
  const [busy,setBusy] = useState(false);
  const [showArchived,setShowArchived] = useState(false);
  const [expanded,setExpanded] = useState<number|null>(null);
  const [editor,setEditor] = useState(false);
  const [editing,setEditing] = useState<SavingsGoal|null>(null);
  const [name,setName] = useState('');
  const [description,setDescription] = useState('');
  const [target,setTarget] = useState('');
  const [targetDate,setTargetDate] = useState('');
  const [icon,setIcon] = useState<IconName>('wallet-outline');
  const [color,setColor] = useState(COLORS[0]);
  const [formError,setFormError] = useState('');
  const [movementGoal,setMovementGoal] = useState<GoalProgress|null>(null);
  const [movementType,setMovementType] = useState<SavingsContributionType>('deposit');
  const [movementAmount,setMovementAmount] = useState('');
  const [movementDate,setMovementDate] = useState(today);
  const [movementNote,setMovementNote] = useState('');
  const [confirmation,setConfirmation] = useState<{ action: Action; id: number; name: string }|null>(null);
  const [notice,setNotice] = useState<{ message: string; error: boolean }|null>(null);
  const lock = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setLoadError(false);
    try {
      const [items,movements] = await Promise.all([getSavingsGoals(true),getSavingsContributions()]);
      if (current !== request.current) return;
      setGoals(items);
      setContributions(movements);
    } catch (error) {
      if (current === request.current) setLoadError(true);
      console.error('[SAVINGS]',error);
    } finally {
      if (current === request.current) setLoading(false);
    }
  },[]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current++; };
  },[load]));

  const progress: GoalProgress[] = goals.map(goal => {
    const cents = contributions.filter(x => x.goalId === goal.id)
      .reduce((sum,x) => sum + (x.type === 'deposit' ? x.amountCents : -x.amountCents),0);
    const saved = cents/100;
    return {
      ...goal,saved,
      remaining: Math.max(0,goal.targetAmountCents-cents)/100,
      percentage: goal.targetAmountCents > 0 ? cents/goal.targetAmountCents*100 : 0
    };
  });

  const active = progress.filter(x => x.status !== 'archived');
  const archived = progress.filter(x => x.status === 'archived');
  const completed = active.filter(x => x.percentage >= 100);
  const pending = active.filter(x => x.percentage < 100);
  const totalSaved = active.reduce((sum,x) => sum+Math.round(x.saved*100),0)/100;
  const totalTarget = active.reduce((sum,x) => sum+x.targetAmountCents,0)/100;
  const totalRemaining = active.reduce((sum,x) => sum+Math.round(x.remaining*100),0)/100;
  const totalPercentage = totalTarget > 0 ? totalSaved/totalTarget*100 : 0;

  function openEditor(goal?: SavingsGoal) {
    if (lock.current) return;
    setEditing(goal ?? null);
    setName(goal?.name ?? '');
    setDescription(goal?.description ?? '');
    setTarget(goal ? goal.targetAmount.toFixed(2) : '');
    setTargetDate(goal?.targetDate ?? '');
    setIcon(safeIcon(goal?.icon ?? 'wallet-outline'));
    setColor(goal?.color ?? COLORS[0]);
    setFormError('');
    setEditor(true);
  }

  function openMovement(goal: GoalProgress,type: SavingsContributionType) {
    if (lock.current) return;
    setMovementGoal(goal);
    setMovementType(type);
    setMovementAmount('');
    setMovementDate(today());
    setMovementNote('');
    setFormError('');
  }

  async function saveGoal() {
    if (lock.current) return;
    const value = parseAmount(target);
    if (name.trim().length < 2 || name.trim().length > 60)
      return setFormError(tr('Το όνομα πρέπει να έχει 2–60 χαρακτήρες.','Name must contain 2–60 characters.'));
    if (!Number.isFinite(value))
      return setFormError(tr('Εισάγετε έγκυρο ποσό στόχου.','Enter a valid target amount.'));
    if (targetDate.trim() && !validDate(targetDate.trim()))
      return setFormError(tr('Μη έγκυρη ημερομηνία.','Invalid date.'));
    lock.current = true;
    setBusy(true);
    setFormError('');
    try {
      const input = {
        name: name.trim(),description: description.trim(),
        targetAmount: value,icon,color,targetDate: targetDate.trim() || null
      };
      if (editing) await updateSavingsGoal(editing.id,input);
      else await createSavingsGoal(input);
      setEditor(false);
      setNotice({ message: editing ? tr('Ο στόχος ενημερώθηκε.','Goal updated.') : tr('Ο στόχος δημιουργήθηκε.','Goal created.'),error:false });
      await load();
    } catch (error) {
      setFormError(translateError(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function saveMovement() {
    if (!movementGoal || lock.current) return;
    const value = parseAmount(movementAmount);
    if (!Number.isFinite(value))
      return setFormError(tr('Εισάγετε έγκυρο ποσό.','Enter a valid amount.'));
    if (!validDate(movementDate) || movementDate > today())
      return setFormError(tr('Επιλέξτε έγκυρη ημερομηνία έως σήμερα.','Select a valid date up to today.'));
    if (movementType === 'withdrawal' && Math.round(value*100) > Math.round(movementGoal.saved*100))
      return setFormError(tr('Δεν υπάρχει επαρκές αποταμιευμένο ποσό.','Insufficient savings.'));
    lock.current = true;
    setBusy(true);
    setFormError('');
    try {
      await addSavingsContribution({
        goalId:movementGoal.id,type:movementType,amount:value,
        description:movementNote.trim(),date:movementDate
      });
      setMovementGoal(null);
      setNotice({ message: movementType === 'deposit' ? tr('Η κατάθεση αποθηκεύτηκε.','Deposit saved.') : tr('Η ανάληψη αποθηκεύτηκε.','Withdrawal saved.'),error:false });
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
      const { action,id } = confirmation;
      if (action === 'archive') await archiveSavingsGoal(id);
      else if (action === 'restore') await restoreSavingsGoal(id);
      else if (action === 'delete') await deleteSavingsGoal(id);
      else {
        const movement = contributions.find(x => x.id === id);
        const goal = progress.find(x => x.id === movement?.goalId);
        if (movement?.type === 'deposit' && goal && movement.amountCents > Math.round(goal.saved*100))
          throw new Error('INSUFFICIENT_SAVINGS');
        await deleteSavingsContribution(id);
      }
      setConfirmation(null);
      setNotice({ message:tr('Η ενέργεια ολοκληρώθηκε.','Action completed successfully.'),error:false });
      await load();
    } catch (error) {
      setConfirmation(null);
      setNotice({ message:translateError(error),error:true });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const card = { backgroundColor:c.card,borderColor:c.border };
  const inputStyle = { backgroundColor:c.input,borderColor:c.border,color:c.text };

  function button(label: string,onPress: () => void,tint = c.accent,iconName?: IconName,disabled = false) {
    return (
      <Pressable disabled={busy || disabled} onPress={onPress} style={[s.button,{ backgroundColor:tint,opacity:busy || disabled ? 0.5 : 1 }]}>
        {iconName && <Ionicons name={iconName} size={20} color="#FFF"/>}
        <Text style={s.buttonText}>{label}</Text>
      </Pressable>
    );
  }

  function actionButton(iconName: IconName,tint: string,onPress: () => void) {
    return (
      <Pressable disabled={busy} onPress={onPress} style={[s.action,{ backgroundColor:`${tint}18` }]}>
        <Ionicons name={iconName} size={19} color={tint}/>
      </Pressable>
    );
  }

  function bar(percentage: number,tint: string) {
    return (
      <View style={[s.track,{ backgroundColor:c.track }]}>
        <View style={[s.bar,{ backgroundColor:tint,width:`${Math.max(0,Math.min(100,percentage))}%` }]}/>
      </View>
    );
  }

  function renderGoal(goal: GoalProgress) {
    const isArchived = goal.status === 'archived';
    const done = goal.percentage >= 100;
    const history = contributions.filter(x => x.goalId === goal.id)
      .sort((a,b) => b.date.localeCompare(a.date) || b.id-a.id);
    return (
      <View key={goal.id} style={[s.card,card]}>
        <View style={s.row}>
          <View style={[s.iconBox,{ backgroundColor:`${goal.color}22` }]}>
            <Ionicons name={safeIcon(goal.icon)} size={27} color={goal.color}/>
          </View>
          <View style={s.flex}>
            <Text style={[s.label,{ color:c.text }]}>{goal.name}</Text>
            <Text style={[s.small,{ color:done ? c.income : c.muted }]}>
              {isArchived ? tr('Αρχειοθετημένος','Archived') : done ? tr('Ολοκληρώθηκε!','Completed!') : tr('Σε εξέλιξη','In progress')}
            </Text>
          </View>
          {isArchived ? (
            actionButton('refresh-outline',c.income,() => setConfirmation({ action:'restore',id:goal.id,name:goal.name }))
          ) : (
            <>
              {actionButton('create-outline',c.accent,() => openEditor(goal))}
              {actionButton('archive-outline',c.warning,() => setConfirmation({ action:'archive',id:goal.id,name:goal.name }))}
            </>
          )}
          {actionButton('trash-outline',c.danger,() => setConfirmation({ action:'delete',id:goal.id,name:goal.name }))}
        </View>

        {!!goal.description && <Text style={[s.small,{ color:c.muted,marginTop:12 }]}>{goal.description}</Text>}
        <View style={[s.row,{ justifyContent:'space-between',marginTop:20 }]}>
          <Text style={[s.amount,{ color:c.text }]}>{formatMoney(goal.saved)}</Text>
          <Text style={{ color:goal.color,fontWeight:'700' }}>{goal.percentage.toFixed(1)}%</Text>
        </View>
        {bar(goal.percentage,done ? c.income : goal.color)}
        <View style={[s.row,{ justifyContent:'space-between' }]}>
          <Text style={[s.small,{ color:c.muted }]}>{tr('Στόχος','Target')}: {formatMoney(goal.targetAmount)}</Text>
          <Text style={[s.small,{ color:c.muted }]}>{tr('Απομένουν','Remaining')}: {formatMoney(goal.remaining)}</Text>
        </View>

        {!!goal.targetDate && (
          <View style={[s.row,{ marginTop:14 }]}>
            <Ionicons name="calendar-outline" size={17} color={c.muted}/>
            <Text style={[s.small,{ color:!done && goal.targetDate < today() ? c.warning : c.muted }]}>
              {tr('Ημερομηνία στόχου','Target date')}: {formatDate(goal.targetDate)}
            </Text>
          </View>
        )}

        {!isArchived && (
          <View style={[s.row,{ marginTop:20 }]}>
            <Pressable disabled={busy} onPress={() => openMovement(goal,'deposit')} style={[s.movementButton,{ backgroundColor:c.incomeSoft }]}>
              <Ionicons name="add-circle-outline" size={21} color={c.income}/>
              <Text style={{ color:c.income,fontWeight:'700' }}>{tr('Κατάθεση','Deposit')}</Text>
            </Pressable>
            <Pressable disabled={busy || goal.saved <= 0} onPress={() => openMovement(goal,'withdrawal')} style={[s.movementButton,{ backgroundColor:c.expenseSoft,opacity:goal.saved > 0 ? 1 : 0.4 }]}>
              <Ionicons name="remove-circle-outline" size={21} color={c.expense}/>
              <Text style={{ color:c.expense,fontWeight:'700' }}>{tr('Ανάληψη','Withdraw')}</Text>
            </Pressable>
          </View>
        )}

        <Pressable onPress={() => setExpanded(expanded === goal.id ? null : goal.id)} style={[s.row,{ marginTop:18,paddingTop:14,borderTopWidth:1,borderColor:c.border }]}>
          <Ionicons name="time-outline" size={20} color={c.muted}/>
          <Text style={[s.flex,{ color:c.text,fontWeight:'600' }]}>{tr('Ιστορικό κινήσεων','Contribution history')} ({history.length})</Text>
          <Ionicons name={expanded === goal.id ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted}/>
        </Pressable>

        {expanded === goal.id && (
          <View style={{ marginTop:12 }}>
            {history.length === 0 && <Text style={[s.small,{ color:c.muted,textAlign:'center',padding:15 }]}>{tr('Δεν υπάρχουν κινήσεις.','No contributions yet.')}</Text>}
            {history.map(item => {
              const deposit = item.type === 'deposit';
              const tint = deposit ? c.income : c.expense;
              return (
                <View key={item.id} style={[s.history,{ backgroundColor:c.input }]}>
                  <Ionicons name={deposit ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'} size={25} color={tint}/>
                  <View style={s.flex}>
                    <Text style={{ color:c.text,fontWeight:'600' }}>{deposit ? tr('Κατάθεση','Deposit') : tr('Ανάληψη','Withdrawal')}</Text>
                    <Text style={[s.small,{ color:c.muted }]}>{formatDate(item.date)}</Text>
                    {!!item.description && <Text style={[s.small,{ color:c.muted }]}>{item.description}</Text>}
                  </View>
                  <Text style={{ color:tint,fontWeight:'700' }}>{deposit ? '+' : '-'}{formatMoney(item.amount)}</Text>
                  {actionButton('trash-outline',c.danger,() => setConfirmation({ action:'contribution',id:item.id,name:goal.name }))}
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[s.container,{ backgroundColor:c.background }]}>
      <Stack.Screen options={{ headerShown:false }}/>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.content}>
          <View style={s.header}>
            <Pressable onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }} style={[s.back,card]}>
              <Ionicons name="arrow-back" size={23} color={c.text}/>
            </Pressable>
            <View style={s.flex}>
              <Text style={[s.title,{ color:c.text }]}>{tr('Αποταμίευση','Savings')}</Text>
              <Text style={[s.small,{ color:c.muted }]}>{tr('Κάνε τους στόχους σου πραγματικότητα','Make your goals a reality')}</Text>
            </View>
            <Pressable disabled={busy || loading || loadError} onPress={() => openEditor()} style={[s.back,{ backgroundColor:c.accent }]}>
              <Ionicons name="add" size={28} color="#FFF"/>
            </Pressable>
          </View>

          {loading ? <ActivityIndicator size="large" color={c.accent} style={{ margin:40 }}/> : loadError ? (
            <Pressable onPress={load} style={[s.empty,card]}>
              <Ionicons name="refresh-outline" size={36} color={c.danger}/>
              <Text style={{ color:c.danger }}>{tr('Σφάλμα φόρτωσης. Δοκιμάστε ξανά.','Loading failed. Try again.')}</Text>
            </Pressable>
          ) : (
            <>
              <View style={[s.hero,{ backgroundColor:c.accentSoft,borderColor:c.accent }]}>
                <Ionicons name="wallet-outline" size={32} color={c.accent}/>
                <Text style={[s.small,{ color:c.muted,marginTop:12 }]}>{tr('Συνολική αποταμίευση','Total savings')}</Text>
                <Text style={[s.heroAmount,{ color:c.text }]}>{formatMoney(totalSaved)}</Text>
                {bar(totalPercentage,c.accent)}
                <View style={[s.row,{ justifyContent:'space-between' }]}>
                  <Text style={{ color:c.muted }}>{tr('Στόχος','Target')}: {formatMoney(totalTarget)}</Text>
                  <Text style={{ color:c.accent,fontWeight:'700' }}>{totalPercentage.toFixed(1)}%</Text>
                </View>
                <Text style={[s.small,{ color:c.muted,marginTop:12 }]}>{tr('Απομένουν συνολικά','Total remaining')}: {formatMoney(totalRemaining)}</Text>
              </View>

              <View style={[s.row,{ marginBottom:24 }]}>
                {[
                  { label:tr('Στόχοι','Goals'),value:active.length,icon:'flag-outline' as IconName,tint:c.accent },
                  { label:tr('Σε εξέλιξη','In progress'),value:pending.length,icon:'time-outline' as IconName,tint:c.warning },
                  { label:tr('Ολοκληρωμένοι','Completed'),value:completed.length,icon:'checkmark-circle-outline' as IconName,tint:c.income }
                ].map(item => (
                  <View key={item.icon} style={[s.stat,card]}>
                    <Ionicons name={item.icon} size={25} color={item.tint}/>
                    <Text style={[s.amount,{ color:c.text,marginTop:8 }]}>{item.value}</Text>
                    <Text style={[s.small,{ color:c.muted,textAlign:'center' }]}>{item.label}</Text>
                  </View>
                ))}
              </View>

              <Text style={[s.section,{ color:c.text }]}>{tr('Ενεργοί στόχοι','Active goals')}</Text>
              {pending.map(renderGoal)}
              {pending.length === 0 && (
                <View style={[s.empty,card]}>
                  <Ionicons name="flag-outline" size={42} color={c.accent}/>
                  <Text style={{ color:c.muted,textAlign:'center' }}>{tr('Δεν υπάρχουν ενεργοί στόχοι αποταμίευσης.','No active savings goals.')}</Text>
                </View>
              )}
              {button(tr('Νέος στόχος','New goal'),() => openEditor(),c.accent,'add-circle-outline')}

              {completed.length > 0 && (
                <>
                  <Text style={[s.section,{ color:c.income,marginTop:20 }]}>{tr('Ολοκληρωμένοι στόχοι','Completed goals')}</Text>
                  {completed.map(renderGoal)}
                </>
              )}

              <Pressable onPress={() => setShowArchived(!showArchived)} style={[s.card,card,s.row,{ marginTop:20 }]}>
                <Ionicons name="archive-outline" size={23} color={c.muted}/>
                <Text style={[s.flex,s.label,{ color:c.text }]}>{tr('Αρχειοθετημένοι','Archived')} ({archived.length})</Text>
                <Ionicons name={showArchived ? 'chevron-up' : 'chevron-down'} size={20} color={c.muted}/>
              </Pressable>
              {showArchived && archived.map(renderGoal)}
              {showArchived && archived.length === 0 && <Text style={[s.small,{ color:c.muted,padding:12 }]}>{tr('Δεν υπάρχουν αρχειοθετημένοι στόχοι.','No archived goals.')}</Text>}

              <View style={[s.info,{ backgroundColor:c.accentSoft }]}>
                <Ionicons name="information-circle-outline" size={24} color={c.accent}/>
                <Text style={[s.flex,s.small,{ color:c.text }]}>
                  {tr('Οι καταθέσεις και οι αναλήψεις αποταμίευσης καταγράφονται ξεχωριστά και δεν αλλάζουν τα έσοδα, τα έξοδα ή το συνολικό υπόλοιπό σου.','Savings deposits and withdrawals are tracked separately and do not change income, expenses or your overall balance.')}
                </Text>
              </View>
            </>
          )}
          <Text style={[s.footer,{ color:c.muted }]}>Expenses Calculator · Made by Silia</Text>
        </View>
      </ScrollView>

      <Modal visible={editor} transparent animationType="fade" onRequestClose={() => { if (!busy) setEditor(false); }}>
        <View style={[s.overlay,{ backgroundColor:c.overlay }]}>
          <View style={[s.modal,card]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={s.row}>
                <Text style={[s.section,s.flex,{ color:c.text,marginBottom:0 }]}>{editing ? tr('Επεξεργασία στόχου','Edit goal') : tr('Νέος στόχος','New goal')}</Text>
                <Pressable disabled={busy} onPress={() => setEditor(false)}><Ionicons name="close" size={26} color={c.muted}/></Pressable>
              </View>
              <View style={[s.preview,{ backgroundColor:c.input }]}>
                <View style={[s.previewIcon,{ backgroundColor:`${color}22` }]}>
                  <Ionicons name={icon} size={36} color={color}/>
                </View>
                <Text style={[s.label,{ color:c.text,marginTop:10 }]}>{name.trim() || tr('Ο στόχος μου','My goal')}</Text>
                <Text style={[s.amount,{ color }] }>{formatMoney(parseAmount(target) || 0)}</Text>
              </View>
              <Text style={[s.field,{ color:c.text }]}>{tr('Όνομα στόχου','Goal name')}</Text>
              <TextInput value={name} onChangeText={setName} editable={!busy} maxLength={60} placeholder={tr('π.χ. Ταξίδι στην Ιταλία','e.g. Trip to Italy')} placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
              <Text style={[s.field,{ color:c.text }]}>{tr('Ποσό στόχου','Target amount')} ({currencySymbol})</Text>
              <TextInput value={target} onChangeText={setTarget} editable={!busy} keyboardType="decimal-pad" maxLength={18} placeholder="0.00" placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
              <Text style={[s.field,{ color:c.text }]}>{tr('Ημερομηνία στόχου (προαιρετικά)','Target date (optional)')}</Text>
              <TextInput value={targetDate} onChangeText={setTargetDate} editable={!busy} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
              <Text style={[s.field,{ color:c.text }]}>{tr('Σημειώσεις','Notes')}</Text>
              <TextInput value={description} onChangeText={setDescription} editable={!busy} multiline maxLength={500} placeholder={tr('Προαιρετική περιγραφή','Optional description')} placeholderTextColor={c.muted} style={[s.input,inputStyle,{ minHeight:80,textAlignVertical:'top' }]}/>
              <Text style={[s.field,{ color:c.text }]}>{tr('Χρώμα','Color')}</Text>
              <View style={s.grid}>
                {COLORS.map(item => (
                  <Pressable key={item} disabled={busy} onPress={() => setColor(item)} style={[s.color,{ backgroundColor:item,borderColor:color === item ? c.text : 'transparent' }]}>
                    {color === item && <Ionicons name="checkmark" size={20} color="#FFF"/>}
                  </Pressable>
                ))}
              </View>
              <Text style={[s.field,{ color:c.text }]}>{tr('Εικονίδιο','Icon')}</Text>
              <View style={s.grid}>
                {ICONS.map(item => (
                  <Pressable key={item} disabled={busy} onPress={() => setIcon(item)} style={[s.iconChoice,{ backgroundColor:icon === item ? `${color}22` : c.input,borderColor:icon === item ? color : c.border }]}>
                    <Ionicons name={item} size={24} color={icon === item ? color : c.muted}/>
                  </Pressable>
                ))}
              </View>
              {!!formError && <Text style={{ color:c.danger,marginTop:14 }}>{formError}</Text>}
              <View style={{ marginTop:22 }}>
                {button(tr('Αποθήκευση','Save'),saveGoal,c.accent,'checkmark-circle-outline')}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={movementGoal !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setMovementGoal(null); }}>
        <View style={[s.overlay,{ backgroundColor:c.overlay }]}>
          <View style={[s.modal,card]}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Ionicons name={movementType === 'deposit' ? 'add-circle-outline' : 'remove-circle-outline'} size={48} color={movementType === 'deposit' ? c.income : c.expense} style={{ alignSelf:'center' }}/>
              <Text style={[s.modalTitle,{ color:c.text }]}>{movementType === 'deposit' ? tr('Νέα κατάθεση','New deposit') : tr('Νέα ανάληψη','New withdrawal')}</Text>
              <Text style={[s.message,{ color:c.muted }]}>{movementGoal?.name}</Text>
              <Text style={[s.message,{ color:c.accent }]}>{tr('Αποταμιευμένα','Saved')}: {formatMoney(movementGoal?.saved ?? 0)}</Text>
              <Text style={[s.field,{ color:c.text }]}>{tr('Ποσό','Amount')} ({currencySymbol})</Text>
              <TextInput value={movementAmount} onChangeText={setMovementAmount} editable={!busy} keyboardType="decimal-pad" maxLength={18} placeholder="0.00" placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
              <Text style={[s.field,{ color:c.text }]}>{tr('Ημερομηνία','Date')}</Text>
              <TextInput value={movementDate} onChangeText={setMovementDate} editable={!busy} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={[s.input,inputStyle]}/>
              <Text style={[s.field,{ color:c.text }]}>{tr('Σημειώσεις','Notes')}</Text>
              <TextInput value={movementNote} onChangeText={setMovementNote} editable={!busy} multiline maxLength={500} placeholder={tr('Προαιρετική περιγραφή','Optional description')} placeholderTextColor={c.muted} style={[s.input,inputStyle,{ minHeight:80,textAlignVertical:'top' }]}/>
              {!!formError && <Text style={{ color:c.danger,marginTop:14 }}>{formError}</Text>}
              <View style={{ marginTop:22 }}>
                {button(tr('Αποθήκευση','Save'),saveMovement,movementType === 'deposit' ? c.income : c.expense,'checkmark-circle-outline')}
                <Pressable disabled={busy} onPress={() => setMovementGoal(null)} style={[s.button,{ backgroundColor:c.input }]}>
                  <Text style={[s.buttonText,{ color:c.text }]}>{tr('Ακύρωση','Cancel')}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={confirmation !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirmation(null); }}>
        <View style={[s.overlay,{ backgroundColor:c.overlay }]}>
          <View style={[s.modal,card]}>
            <Ionicons name={confirmation?.action === 'restore' ? 'refresh-outline' : confirmation?.action === 'archive' ? 'archive-outline' : 'trash-outline'} size={48} color={confirmation?.action === 'restore' ? c.income : c.danger} style={{ alignSelf:'center' }}/>
            <Text style={[s.modalTitle,{ color:c.text }]}>
              {confirmation?.action === 'archive' ? tr('Αρχειοθέτηση στόχου;','Archive goal?') :
                confirmation?.action === 'restore' ? tr('Επαναφορά στόχου;','Restore goal?') :
                confirmation?.action === 'contribution' ? tr('Διαγραφή κίνησης;','Delete contribution?') :
                tr('Οριστική διαγραφή στόχου;','Delete goal permanently?')}
            </Text>
            <Text style={[s.message,{ color:c.text }]}>{confirmation?.name}</Text>
            <Text style={[s.message,{ color:c.muted }]}>
              {confirmation?.action === 'delete' ? tr('Ο στόχος και όλες οι κινήσεις του θα διαγραφούν οριστικά.','The goal and all its contributions will be permanently deleted.') :
                confirmation?.action === 'archive' ? tr('Ο στόχος θα κρυφτεί, αλλά οι κινήσεις του θα διατηρηθούν.','The goal will be hidden but its contributions will remain.') :
                confirmation?.action === 'restore' ? tr('Ο στόχος θα εμφανιστεί ξανά.','The goal will become visible again.') :
                tr('Το αποταμιευμένο ποσό θα υπολογιστεί ξανά.','The saved amount will be recalculated.')}
            </Text>
            <View style={{ marginTop:22 }}>
              {button(tr('Επιβεβαίωση','Confirm'),confirmAction,confirmation?.action === 'restore' ? c.income : c.danger)}
              <Pressable disabled={busy} onPress={() => setConfirmation(null)} style={[s.button,{ backgroundColor:c.input }]}>
                <Text style={[s.buttonText,{ color:c.text }]}>{tr('Ακύρωση','Cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={notice !== null} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={[s.overlay,{ backgroundColor:c.overlay }]}>
          <View style={[s.modal,card]}>
            <Ionicons name={notice?.error ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={52} color={notice?.error ? c.danger : c.income} style={{ alignSelf:'center' }}/>
            <Text style={[s.modalTitle,{ color:c.text }]}>{notice?.error ? tr('Σφάλμα','Error') : tr('Επιτυχία!','Success!')}</Text>
            <Text style={[s.message,{ color:c.muted }]}>{notice?.message}</Text>
            <Pressable onPress={() => setNotice(null)} style={[s.button,{ backgroundColor:c.accent,marginTop:22 }]}>
              <Text style={s.buttonText}>OK</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container:{ flex:1 },
  flex:{ flex:1 },
  scroll:{ padding:20,paddingTop:45,paddingBottom:35 },
  content:{ width:'100%',maxWidth:850,alignSelf:'center' },
  header:{ flexDirection:'row',alignItems:'center',gap:12,marginBottom:25 },
  back:{ width:46,height:46,borderRadius:15,alignItems:'center',justifyContent:'center' },
  title:{ fontSize:26,fontWeight:'700' },
  section:{ fontSize:17,fontWeight:'700',marginBottom:15 },
  label:{ fontSize:15,fontWeight:'700' },
  small:{ fontSize:12,lineHeight:18,marginTop:4 },
  row:{ flexDirection:'row',alignItems:'center',gap:8 },
  hero:{ borderWidth:1,borderRadius:24,padding:22,marginBottom:20 },
  heroAmount:{ fontSize:36,fontWeight:'700',marginVertical:8 },
  amount:{ fontSize:22,fontWeight:'700' },
  stat:{ flex:1,borderWidth:1,borderRadius:17,padding:12,alignItems:'center' },
  card:{ borderWidth:1,borderRadius:20,padding:17,marginBottom:15 },
  iconBox:{ width:48,height:48,borderRadius:15,alignItems:'center',justifyContent:'center' },
  action:{ width:33,height:33,borderRadius:10,alignItems:'center',justifyContent:'center' },
  track:{ height:10,borderRadius:6,overflow:'hidden',marginVertical:13 },
  bar:{ height:10,borderRadius:6 },
  movementButton:{ flex:1,minHeight:46,borderRadius:12,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6 },
  history:{ flexDirection:'row',alignItems:'center',gap:8,padding:10,borderRadius:12,marginBottom:8 },
  empty:{ borderRadius:18,padding:25,alignItems:'center',gap:12,marginBottom:15 },
  button:{ minHeight:50,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:12,marginBottom:10 },
  buttonText:{ color:'#FFF',fontSize:14,fontWeight:'700',textAlign:'center' },
  info:{ flexDirection:'row',alignItems:'center',gap:12,borderRadius:15,padding:15,marginTop:15 },
  footer:{ fontSize:11,textAlign:'center',marginTop:25 },
  overlay:{ flex:1,alignItems:'center',justifyContent:'center',padding:18 },
  modal:{ width:'100%',maxWidth:480,maxHeight:'90%',borderWidth:1,borderRadius:24,padding:22 },
  modalTitle:{ fontSize:20,fontWeight:'700',textAlign:'center',marginTop:15 },
  message:{ fontSize:14,lineHeight:21,textAlign:'center',marginTop:10 },
  field:{ fontSize:14,fontWeight:'600',marginTop:16,marginBottom:9 },
  input:{ borderWidth:1,borderRadius:12,minHeight:50,padding:13,fontSize:15 },
  preview:{ alignItems:'center',padding:18,borderRadius:17,marginTop:18 },
  previewIcon:{ width:65,height:65,borderRadius:20,alignItems:'center',justifyContent:'center' },
  grid:{ flexDirection:'row',flexWrap:'wrap',gap:8 },
  color:{ width:36,height:36,borderRadius:18,borderWidth:2,alignItems:'center',justifyContent:'center' },
  iconChoice:{ width:44,height:44,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center' }
});