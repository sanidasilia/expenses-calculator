import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView,
  StyleSheet, Switch, Text, TextInput, View
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import {
  deleteAccount, deleteAllUserData,
  getUserByUsername, updatePassword
} from '../database/expensesdb';
import { translateError } from '../locales/i18n';
import {
  exportCSV, exportJSONBackup,
  getBackupSummary,
  previewBackup,
  restoreBackup
} from '../services/backupService';
import { hashPassword, verifyPassword } from '../services/passwordSecurity';
import type { BackupData, Currency } from '../types/finance';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
type Dialog = 'password' | 'logout' | 'deleteAccount' | 'deleteData' | 'restore' | 'reset' | 'notice' | null;

const CURRENCIES: { value: Currency; label: string }[] = [
  { value: 'EUR', label: 'EUR €' },
  { value: 'USD', label: 'USD $' },
  { value: 'GBP', label: 'GBP £' },
  { value: 'CHF', label: 'CHF' },
  { value: 'CAD', label: 'CAD $' },
  { value: 'AUD', label: 'AUD $' },
  { value: 'JPY', label: 'JPY ¥' }
];

export default function Settings() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const p = usePreferences();
  const { colors: c, greek, dark } = p;
  const tr = (el: string, en: string) => greek ? el : en;

  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeSuccess, setNoticeSuccess] = useState(true);
  const [backup, setBackup] = useState<BackupData | null>(null);
  const [backupOwnerId, setBackupOwnerId] = useState<number | null>(null);
  const [restoreConfirmed, setRestoreConfirmed] = useState(false);
  const lock = useRef(false);

  const summary = backup ? getBackupSummary(backup) : null;

  function clearFields() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError('');
    setRestoreConfirmed(false);
  }

  function openDialog(value: Dialog) {
    if (lock.current) return;
    clearFields();
    setDialog(value);
  }

  function closeDialog() {
    if (lock.current) return;
    clearFields();
    setBackup(null);
    setBackupOwnerId(null);
    setDialog(null);
  }

  function showNotice(message: string, success = true) {
    clearFields();
    setNotice(message);
    setNoticeSuccess(success);
    setDialog('notice');
  }

  async function run(action: () => Promise<void>, inDialog = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      const message = translateError(e);
      if (inDialog) setError(message);
      else showNotice(message, false);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function verifyCurrentPassword() {
    if (!user) throw new Error('INVALID_SESSION');
    if (!currentPassword) {
      throw new Error('INVALID_PASSWORD');
    }

    const credentials = await getUserByUsername(user.username);
    if (!credentials || credentials.id !== user.id) {
      throw new Error('INVALID_SESSION');
    }

    const valid = await verifyPassword(
      currentPassword,
      credentials.passwordHash,
      credentials.passwordSalt,
      credentials.hashAlgorithm
    );

    if (!valid) throw new Error('INVALID_PASSWORD');
    return credentials;
  }

  async function changePassword() {
    if (newPassword.length < 6) {
      setError(tr(
        'Ο νέος κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.',
        'The new password must contain at least 6 characters.'
      ));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(tr('Οι κωδικοί δεν ταιριάζουν.', 'Passwords do not match.'));
      return;
    }

    if (newPassword === currentPassword) {
      setError(tr(
        'Χρησιμοποίησε διαφορετικό κωδικό.',
        'Please use a different password.'
      ));
      return;
    }

    await run(async () => {
      const credentials = await verifyCurrentPassword();
      const hashed = await hashPassword(newPassword);

      await updatePassword(
        credentials.id,
        credentials.passwordHash,
        hashed.passwordHash,
        hashed.passwordSalt,
        hashed.hashAlgorithm
      );

      showNotice(tr(
        'Ο κωδικός άλλαξε επιτυχώς.',
        'Password changed successfully.'
      ));
    }, true);
  }

  async function removeAccount() {
    await run(async () => {
      const credentials = await verifyCurrentPassword();
      await deleteAccount(credentials.id);
      clearFields();
      setDialog(null);
      await signOut();
    }, true);
  }

  async function removeData() {
    await run(async () => {
      const credentials = await verifyCurrentPassword();
      await deleteAllUserData(credentials.id);

      try {
        await p.reloadPreferences();
      } catch {
        showNotice(tr(
          'Τα δεδομένα διαγράφηκαν. Άνοιξε ξανά την εφαρμογή για ανανέωση των ρυθμίσεων.',
          'Data deleted. Reopen the app to refresh preferences.'
        ));
        return;
      }

      showNotice(tr(
        'Τα οικονομικά δεδομένα διαγράφηκαν.',
        'Financial data deleted.'
      ));
    }, true);
  }

  async function logout() {
    await run(async () => {
      clearFields();
      setDialog(null);
      await signOut();
    });
  }

  async function downloadCSV() {
    await run(async () => {
      const count = await exportCSV({
        language: p.language,
        currency: p.currency,
        delimiter: ';',
        includeDescription: true
      });

      showNotice(tr(
        `Δημιουργήθηκε CSV με ${count} συναλλαγές.`,
        `CSV created with ${count} transactions.`
      ));
    });
  }

  async function downloadBackup() {
    await run(async () => {
      await exportJSONBackup();
      showNotice(tr(
        'Το αντίγραφο ασφαλείας δημιουργήθηκε.',
        'Backup created successfully.'
      ));
    });
  }

  async function chooseBackup() {
    await run(async () => {
      if (!user) throw new Error('INVALID_SESSION');
      const selected = await previewBackup();
      if (!selected) return;

      clearFields();
      setBackup(selected.backup);
      setBackupOwnerId(user.id);
      setDialog('restore');
    });
  }

  async function importBackup() {
    if (!backup || !restoreConfirmed) return;

    await run(async () => {
      const credentials = await verifyCurrentPassword();

      if (credentials.id !== backupOwnerId) {
        throw new Error('INVALID_SESSION');
      }

      const result = await restoreBackup(backup);

      setBackup(null);
      setBackupOwnerId(null);

      try {
        await p.reloadPreferences();
      } catch {
        showNotice(tr(
          'Η επαναφορά ολοκληρώθηκε. Άνοιξε ξανά την εφαρμογή για ανανέωση των ρυθμίσεων.',
          'Restore completed. Reopen the app to refresh preferences.'
        ));
        return;
      }

      showNotice(tr(
        `Η επαναφορά ολοκληρώθηκε. Εισήχθησαν ${result.transactions} συναλλαγές.`,
        `Restore completed. ${result.transactions} transactions imported.`
      ));
    }, true);
  }

  async function resetSettings() {
    await run(async () => {
      await p.resetPreferences();
      showNotice(tr(
        'Οι προεπιλεγμένες ρυθμίσεις επανήλθαν.',
        'Default preferences restored.'
      ));
    }, true);
  }

  function section(title: string, children: React.ReactNode) {
    return (
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: c.muted }]}>
          {title}
        </Text>
        <View style={[
          styles.card,
          { backgroundColor: c.card, borderColor: c.border }
        ]}>
          {children}
        </View>
      </View>
    );
  }

  function menuRow(
    icon: IconName,
    title: string,
    subtitle: string,
    action: () => void,
    danger = false
  ) {
    const tint = danger ? c.danger : c.accent;
    return (
      <Pressable
        disabled={busy || p.saving}
        onPress={action}
        style={({ pressed }) => [
          styles.menuRow,
          { borderBottomColor: c.border, opacity: pressed ? 0.65 : 1 }
        ]}
      >
        <View style={[
          styles.iconBox,
          { backgroundColor: danger ? c.dangerSoft : c.accentSoft }
        ]}>
          <Ionicons name={icon} size={20} color={tint} />
        </View>
        <View style={styles.flex}>
          <Text style={[
            styles.rowTitle,
            { color: danger ? c.danger : c.text }
          ]}>{title}</Text>
          <Text style={[styles.rowSubtitle, { color: c.muted }]}>
            {subtitle}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Pressable>
    );
  }

  function switchRow(
    icon: IconName,
    title: string,
    subtitle: string,
    value: boolean,
    action: (value: boolean) => Promise<void>
  ) {
    return (
      <View style={[styles.menuRow, { borderBottomColor: c.border }]}>
        <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
          <Ionicons name={icon} size={20} color={c.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.rowTitle, { color: c.text }]}>{title}</Text>
          <Text style={[styles.rowSubtitle, { color: c.muted }]}>
            {subtitle}
          </Text>
        </View>
        <Switch
          disabled={busy || p.saving}
          value={value}
          onValueChange={value => {
            void run(() => action(value));
          }}
          trackColor={{ false: c.track, true: c.accent }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={c.track}
        />
      </View>
    );
  }

  function option<T extends string | number>(
    label: string,
    value: T,
    selected: T,
    action: (value: T) => Promise<void>
  ) {
    const active = selected === value;
    return (
      <Pressable
        key={String(value)}
        disabled={busy || p.saving}
        onPress={() => {
          void run(() => action(value));
        }}
        style={[
          styles.option,
          {
            backgroundColor: active ? c.accentSoft : c.input,
            borderColor: active ? c.accent : c.border
          }
        ]}
      >
        <Text style={[
          styles.optionText,
          { color: active ? c.accent : c.muted }
        ]}>{label}</Text>
        {active && <Ionicons name="checkmark" size={15} color={c.accent} />}
      </Pressable>
    );
  }

  function optionGroup(title: string, children: React.ReactNode, subtitle?: string) {
    return (
      <View style={[styles.optionGroup, { borderBottomColor: c.border }]}>
        <Text style={[styles.rowTitle, { color: c.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.rowSubtitle, { color: c.muted }]}>
            {subtitle}
          </Text>
        ) : null}
        <View style={styles.options}>{children}</View>
      </View>
    );
  }

  function passwordField(
    label: string,
    value: string,
    setter: (value: string) => void
  ) {
    return (
      <View style={styles.field}>
        <Text style={[styles.fieldLabel, { color: c.text }]}>{label}</Text>
        <View style={[
          styles.inputWrapper,
          { backgroundColor: c.input, borderColor: c.border }
        ]}>
          <Ionicons name="lock-closed-outline" size={18} color={c.muted} />
          <TextInput
            value={value}
            onChangeText={setter}
            editable={!busy}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="••••••••"
            placeholderTextColor={c.muted}
            style={[styles.input, { color: c.text }]}
          />
          <Pressable onPress={() => setShowPassword(v => !v)}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={c.muted}
            />
          </Pressable>
        </View>
      </View>
    );
  }

  function modalButton(
    label: string,
    action: () => void,
    danger = false,
    disabled = false
  ) {
    return (
      <Pressable
        disabled={busy || disabled}
        onPress={action}
        style={[
          styles.primaryButton,
          {
            backgroundColor: danger ? c.danger : '#557CF5',
            opacity: busy || disabled ? 0.5 : 1
          }
        ]}
      >
        {busy
          ? <ActivityIndicator color="#FFFFFF" />
          : <Text style={styles.primaryButtonText}>{label}</Text>}
      </Pressable>
    );
  }

  function cancelButton() {
    return (
      <Pressable
        disabled={busy}
        onPress={closeDialog}
        style={[styles.cancelButton, { borderColor: c.border }]}
      >
        <Text style={[styles.cancelText, { color: c.text }]}>
          {tr('Ακύρωση', 'Cancel')}
        </Text>
      </Pressable>
    );
  }

  function summaryRow(label: string, value: string | number) {
    return (
      <View style={styles.summaryRow}>
        <Text style={[styles.rowSubtitle, { color: c.muted }]}>{label}</Text>
        <Text style={[styles.summaryValue, { color: c.text }]}>
          {String(value)}
        </Text>
      </View>
    );
  }

  function warning(message: string) {
    return (
      <View style={[styles.warningBox, { backgroundColor: c.dangerSoft }]}>
        <Ionicons name="warning-outline" size={22} color={c.danger} />
        <Text style={[styles.warningText, { color: c.danger }]}>
          {message}
        </Text>
      </View>
    );
  }

  const titles: Record<Exclude<Dialog, null>, string> = {
    password: tr('Αλλαγή κωδικού', 'Change password'),
    logout: tr('Αποσύνδεση', 'Sign out'),
    deleteAccount: tr('Διαγραφή λογαριασμού', 'Delete account'),
    deleteData: tr('Διαγραφή δεδομένων', 'Delete data'),
    restore: tr('Επαναφορά αντιγράφου', 'Restore backup'),
    reset: tr('Επαναφορά ρυθμίσεων', 'Reset preferences'),
    notice: noticeSuccess
      ? tr('Ολοκληρώθηκε', 'Completed')
      : tr('Σφάλμα', 'Error')
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: c.text }]}>
                {tr('Ρυθμίσεις', 'Settings')}
              </Text>
              <Text style={[styles.subtitle, { color: c.muted }]}>
                {tr('Προσάρμοσε την εφαρμογή σου', 'Personalize your experience')}
              </Text>
            </View>
            <View style={[styles.headerIcon, { backgroundColor: c.accentSoft }]}>
              <Ionicons name="settings-outline" size={25} color={c.accent} />
            </View>
          </View>

          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user?.username?.charAt(0).toUpperCase() || 'U'}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.profileName}>{user?.username ?? 'User'}</Text>
              <Text style={styles.profileSubtitle}>
                {tr('Προσωπικός λογαριασμός', 'Personal account')}
              </Text>
              <View style={styles.localBadge}>
                <Ionicons name="shield-checkmark-outline" size={13} color="#A7F3D0" />
                <Text style={styles.localBadgeText}>
                  {tr('Τοπική αποθήκευση', 'Local storage')}
                </Text>
              </View>
            </View>
            <Ionicons name="person-circle-outline" size={30} color="#A5B9FF" />
          </View>

          {section(tr('ΛΟΓΑΡΙΑΣΜΟΣ', 'ACCOUNT'), <>
            {menuRow(
              'key-outline',
              tr('Αλλαγή κωδικού', 'Change password'),
              tr('Ενημέρωση κωδικού πρόσβασης', 'Update your password'),
              () => openDialog('password')
            )}
          </>)}

          {section(tr('ΕΜΦΑΝΙΣΗ', 'APPEARANCE'), <>
            {optionGroup(tr('Γλώσσα', 'Language'), <>
              {option('Ελληνικά', 'el', p.language, p.setLanguage)}
              {option('English', 'en', p.language, p.setLanguage)}
            </>)}

            {optionGroup(tr('Θέμα εφαρμογής', 'App theme'), <>
              {option(tr('Φωτεινό', 'Light'), 'light', p.theme, p.setTheme)}
              {option(tr('Σκούρο', 'Dark'), 'dark', p.theme, p.setTheme)}
              {option(tr('Συστήματος', 'System'), 'system', p.theme, p.setTheme)}
            </>)}

            {optionGroup(
              tr('Νόμισμα', 'Currency'),
              CURRENCIES.map(item =>
                option(item.label, item.value, p.currency, p.setCurrency)
              ),
              tr(
                'Αλλάζει το σύμβολο, όχι την αξία των ποσών.',
                'Changes the currency display, not the amounts.'
              )
            )}

            {switchRow(
              'eye-outline',
              tr('Εμφάνιση υπολοίπου', 'Show balance'),
              tr('Εμφάνιση ποσών στην αρχική', 'Display amounts on the dashboard'),
              p.showBalance,
              p.setShowBalance
            )}

            {switchRow(
              'wallet-outline',
              tr('Εμφάνιση budget', 'Show budget'),
              tr('Προϋπολογισμός στην αρχική', 'Budget on the dashboard'),
              p.showBudget,
              p.setShowBudget
            )}

            {switchRow(
              'flag-outline',
              tr('Εμφάνιση αποταμιεύσεων', 'Show savings'),
              tr('Στόχοι στην αρχική', 'Savings goals on the dashboard'),
              p.showSavings,
              p.setShowSavings
            )}
          </>)}

          {section(tr('ΟΙΚΟΝΟΜΙΚΕΣ ΡΥΘΜΙΣΕΙΣ', 'FINANCIAL PREFERENCES'), <>
            {switchRow(
              'notifications-outline',
              tr('Ειδοποιήσεις budget', 'Budget warnings'),
              tr('Προειδοποίηση κατά την καταχώριση', 'Warnings when adding transactions'),
              p.budgetWarnings,
              p.setBudgetWarnings
            )}

            {optionGroup(
              tr('Προεπιλεγμένο όριο προειδοποίησης', 'Default warning threshold'),
              [50, 70, 80, 90, 100].map(value =>
                option(`${value}%`, value, p.budgetWarningPercentage,
                  p.setBudgetWarningPercentage)
              ),
              tr(
                'Ισχύει ως προεπιλογή για νέα budgets.',
                'Used as the default for new budgets.'
              )
            )}

            {optionGroup(tr('Πρώτη ημέρα εβδομάδας', 'First day of week'), <>
              {option(tr('Δευτέρα', 'Monday'), 1 as const, p.firstDayOfWeek, p.setFirstDayOfWeek)}
              {option(tr('Κυριακή', 'Sunday'), 0 as const, p.firstDayOfWeek, p.setFirstDayOfWeek)}
            </>)}
          </>)}

          {section(tr('ΔΙΑΧΕΙΡΙΣΗ', 'MANAGEMENT'), <>
            {menuRow(
              'pricetags-outline',
              tr('Κατηγορίες', 'Categories'),
              tr('Δημιουργία και επεξεργασία', 'Create and edit categories'),
              () => router.push('./categories')
            )}

            {menuRow(
              'wallet-outline',
              tr('Προϋπολογισμοί', 'Budgets'),
              tr('Μηνιαία όρια και όρια κατηγοριών', 'Monthly and category limits'),
              () => router.push('./budgets')
            )}

            {menuRow(
              'flag-outline',
              tr('Στόχοι αποταμίευσης', 'Savings goals'),
              tr('Οργάνωσε τις αποταμιεύσεις σου', 'Organize your savings'),
              () => router.push('./savings')
            )}

            {menuRow(
              'repeat-outline',
              tr('Επαναλαμβανόμενες συναλλαγές', 'Recurring transactions'),
              tr('Αυτόματα έσοδα και έξοδα', 'Automatic income and expenses'),
              () => router.push('./recurring')
            )}
          </>)}

          {section(tr('ΔΕΔΟΜΕΝΑ ΚΑΙ BACKUP', 'DATA AND BACKUP'), <>
            {menuRow(
              'document-text-outline',
              tr('Εξαγωγή CSV', 'Export CSV'),
              tr('Όλες οι συναλλαγές για Excel', 'All transactions for Excel'),
              () => { void downloadCSV(); }
            )}

            {menuRow(
              'cloud-download-outline',
              tr('Δημιουργία Backup', 'Create backup'),
              tr('Πλήρες αντίγραφο δεδομένων JSON', 'Complete JSON data backup'),
              () => { void downloadBackup(); }
            )}

            {menuRow(
              'cloud-upload-outline',
              tr('Επαναφορά Backup', 'Restore backup'),
              tr('Εισαγωγή δεδομένων από αρχείο JSON', 'Import data from a JSON file'),
              () => { void chooseBackup(); }
            )}

            <View style={styles.infoRow}>
              <Ionicons name="information-circle-outline" size={20} color={c.accent} />
              <Text style={[styles.infoText, { color: c.muted }]}>
                {tr(
                  'Τα δεδομένα αποθηκεύονται στη συσκευή ή στον browser. Κράτησε αντίγραφα ασφαλείας. Τα αρχεία backup δεν είναι κρυπτογραφημένα.',
                  'Data is stored on your device or browser. Keep regular backups. Backup files are not encrypted.'
                )}
              </Text>
            </View>

            {menuRow(
              'refresh-outline',
              tr('Επαναφορά ρυθμίσεων', 'Reset preferences'),
              tr('Χωρίς διαγραφή συναλλαγών', 'Keep your transactions'),
              () => openDialog('reset')
            )}

            {menuRow(
              'trash-outline',
              tr('Διαγραφή οικονομικών δεδομένων', 'Delete financial data'),
              tr('Διατήρηση του λογαριασμού', 'Keep your account'),
              () => openDialog('deleteData'),
              true
            )}
          </>)}

          {section(tr('ΑΣΦΑΛΕΙΑ', 'SECURITY'), <>
            {menuRow(
              'log-out-outline',
              tr('Αποσύνδεση', 'Sign out'),
              tr('Έξοδος από τον λογαριασμό', 'Sign out of your account'),
              () => openDialog('logout'),
              true
            )}

            {menuRow(
              'person-remove-outline',
              tr('Διαγραφή λογαριασμού', 'Delete account'),
              tr('Οριστική διαγραφή λογαριασμού και δεδομένων', 'Permanently remove account and data'),
              () => openDialog('deleteAccount'),
              true
            )}
          </>)}

          <View style={styles.footer}>
            <View style={[styles.appLogo, { backgroundColor: c.accentSoft }]}>
              <Ionicons name="wallet-outline" size={25} color={c.accent} />
            </View>
            <Text style={[styles.appName, { color: c.text }]}>
              Expenses Calculator
            </Text>
            <Text style={[styles.version, { color: c.muted }]}>
              Version 1.0.0
            </Text>
            <Text style={[styles.madeBy, { color: c.accent }]}>
              Made by Silia
            </Text>
            <Text style={[styles.footerText, { color: c.muted }]}>
              {tr('Τα οικονομικά σου, στα χέρια σου.', 'Your finances, in your hands.')}
            </Text>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={dialog !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!busy) closeDialog();
        }}
      >
        <View style={[styles.overlay, { backgroundColor: c.overlay }]}>
          <View style={[
            styles.modal,
            { backgroundColor: c.card, borderColor: c.border }
          ]}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalContent}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: c.text }]}>
                  {dialog ? titles[dialog] : ''}
                </Text>
                <Pressable disabled={busy} onPress={closeDialog}>
                  <Ionicons name="close" size={25} color={c.muted} />
                </Pressable>
              </View>

              {dialog === 'password' && <>
                {passwordField(
                  tr('Τρέχων κωδικός', 'Current password'),
                  currentPassword,
                  setCurrentPassword
                )}
                {passwordField(
                  tr('Νέος κωδικός', 'New password'),
                  newPassword,
                  setNewPassword
                )}
                {passwordField(
                  tr('Επιβεβαίωση κωδικού', 'Confirm password'),
                  confirmPassword,
                  setConfirmPassword
                )}
                <Text style={[styles.infoText, { color: c.muted }]}>
                  {tr('Τουλάχιστον 6 χαρακτήρες.', 'At least 6 characters.')}
                </Text>
              </>}

              {dialog === 'logout' && (
                <Text style={[styles.modalDescription, { color: c.muted }]}>
                  {tr(
                    'Θέλεις να αποσυνδεθείς; Τα δεδομένα σου θα παραμείνουν αποθηκευμένα.',
                    'Do you want to sign out? Your data will remain saved.'
                  )}
                </Text>
              )}

              {dialog === 'deleteData' && <>
                {warning(tr(
                  'Θα διαγραφούν όλες οι συναλλαγές, κατηγορίες, προϋπολογισμοί, αποταμιεύσεις, επαναλήψεις και οικονομικές ρυθμίσεις σου. Ο λογαριασμός θα παραμείνει ενεργός.',
                  'All your transactions, categories, budgets, savings, recurring rules and financial preferences will be deleted. Your account will remain active.'
                ))}
                {passwordField(
                  tr('Επιβεβαίωση με κωδικό', 'Confirm with password'),
                  currentPassword,
                  setCurrentPassword
                )}
              </>}

              {dialog === 'deleteAccount' && <>
                {warning(tr(
                  'Ο λογαριασμός και όλα τα δεδομένα σου θα διαγραφούν οριστικά. Η ενέργεια δεν μπορεί να αναιρεθεί.',
                  'Your account and all its data will be permanently deleted. This action cannot be undone.'
                ))}
                {passwordField(
                  tr('Επιβεβαίωση με κωδικό', 'Confirm with password'),
                  currentPassword,
                  setCurrentPassword
                )}
              </>}

              {dialog === 'restore' && summary && <>
                {warning(tr(
                  'Η επαναφορά θα αντικαταστήσει όλα τα υπάρχοντα οικονομικά δεδομένα σου. Συνιστάται να έχεις δημιουργήσει νέο backup πρώτα.',
                  'Restore will replace all your existing financial data. Create a fresh backup first.'
                ))}

                <View style={[
                  styles.summary,
                  { backgroundColor: c.surface, borderColor: c.border }
                ]}>
                  {summaryRow(tr('Αρχικός χρήστης', 'Original user'), summary.username)}
                  {summaryRow(
                    tr('Ημερομηνία backup', 'Backup date'),
                    p.formatDate(summary.exportedAt)
                  )}
                  {summaryRow(tr('Συναλλαγές', 'Transactions'), summary.transactions)}
                  {summaryRow(tr('Κατηγορίες', 'Categories'), summary.categories)}
                  {summaryRow(tr('Budgets', 'Budgets'), summary.budgets)}
                  {summaryRow(tr('Budgets κατηγοριών', 'Category budgets'), summary.categoryBudgets)}
                  {summaryRow(tr('Επαναλήψεις', 'Recurring rules'), summary.recurringTransactions)}
                  {summaryRow(tr('Στόχοι', 'Savings goals'), summary.savingsGoals)}
                  {summaryRow(tr('Καταθέσεις / αναλήψεις', 'Savings contributions'), summary.savingsContributions)}
                  {summaryRow(tr('Νόμισμα', 'Currency'), summary.currency)}
                  {summaryRow(
                    tr('Έσοδα', 'Income'),
                    `${summary.totalIncome.toFixed(2)} ${summary.currency}`
                  )}
                  {summaryRow(
                    tr('Έξοδα', 'Expenses'),
                    `${summary.totalExpenses.toFixed(2)} ${summary.currency}`
                  )}
                  {summaryRow(
                    tr('Υπόλοιπο', 'Balance'),
                    `${summary.balance.toFixed(2)} ${summary.currency}`
                  )}
                </View>

                {passwordField(
                  tr('Κωδικός πρόσβασης', 'Account password'),
                  currentPassword,
                  setCurrentPassword
                )}

                <Pressable
                  disabled={busy}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: restoreConfirmed }}
                  onPress={() => setRestoreConfirmed(v => !v)}
                  style={styles.confirmRow}
                >
                  <Ionicons
                    name={restoreConfirmed ? 'checkbox' : 'square-outline'}
                    size={25}
                    color={restoreConfirmed ? c.accent : c.muted}
                  />
                  <Text style={[styles.confirmText, { color: c.text }]}>
                    {tr(
                      'Αποδέχομαι την αντικατάσταση των υπαρχόντων δεδομένων.',
                      'I agree to replace my existing data.'
                    )}
                  </Text>
                </Pressable>
              </>}

              {dialog === 'reset' && (
                <Text style={[styles.modalDescription, { color: c.muted }]}>
                  {tr(
                    'Θα επανέλθουν οι αρχικές ρυθμίσεις εμφάνισης και προτιμήσεων. Οι συναλλαγές σου δεν θα διαγραφούν.',
                    'Default appearance and preferences will be restored. Your transactions will not be deleted.'
                  )}
                </Text>
              )}

              {dialog === 'notice' && (
                <View style={styles.noticeContainer}>
                  <View style={[
                    styles.noticeIcon,
                    { backgroundColor: noticeSuccess ? c.incomeSoft : c.dangerSoft }
                  ]}>
                    <Ionicons
                      name={noticeSuccess ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                      size={38}
                      color={noticeSuccess ? c.success : c.danger}
                    />
                  </View>
                  <Text style={[styles.noticeText, { color: c.text }]}>
                    {notice}
                  </Text>
                </View>
              )}

              {error ? (
                <Text style={[
                  styles.error,
                  { color: c.danger, backgroundColor: c.dangerSoft }
                ]}>{error}</Text>
              ) : null}

              <View style={styles.modalActions}>
                {dialog !== 'notice' && cancelButton()}

                {dialog === 'password' && modalButton(
                  tr('Αποθήκευση', 'Save'),
                  () => { void changePassword(); },
                  false,
                  !currentPassword || !newPassword || !confirmPassword
                )}

                {dialog === 'logout' && modalButton(
                  tr('Αποσύνδεση', 'Sign out'),
                  () => { void logout(); },
                  true
                )}

                {dialog === 'deleteAccount' && modalButton(
                  tr('Οριστική διαγραφή', 'Delete permanently'),
                  () => { void removeAccount(); },
                  true,
                  !currentPassword
                )}

                {dialog === 'deleteData' && modalButton(
                  tr('Διαγραφή', 'Delete'),
                  () => { void removeData(); },
                  true,
                  !currentPassword
                )}

                {dialog === 'restore' && modalButton(
                  tr('Επαναφορά', 'Restore'),
                  () => { void importBackup(); },
                  false,
                  !restoreConfirmed || !currentPassword
                )}

                {dialog === 'reset' && modalButton(
                  tr('Επαναφορά', 'Reset'),
                  () => { void resetSettings(); }
                )}

                {dialog === 'notice' && modalButton('OK', closeDialog)}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {busy && dialog === null && (
        <View style={[styles.loadingOverlay, { backgroundColor: c.overlay }]}>
          <View style={[styles.loadingCard, { backgroundColor: c.card }]}>
            <ActivityIndicator size="large" color={c.accent} />
            <Text style={[styles.rowTitle, { color: c.text }]}>
              {tr('Παρακαλώ περίμενε...', 'Please wait...')}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, paddingTop: 45, paddingBottom: 35 },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center' },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 22
  },
  title: { fontSize: 30, fontWeight: '700' },
  subtitle: { fontSize: 13, marginTop: 5 },
  headerIcon: {
    width: 48, height: 48, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center'
  },
  profile: {
    backgroundColor: '#25365D', borderRadius: 20,
    padding: 20, flexDirection: 'row', alignItems: 'center',
    gap: 15, marginBottom: 25
  },
  avatar: {
    width: 60, height: 60, borderRadius: 20,
    backgroundColor: '#557CF5',
    alignItems: 'center', justifyContent: 'center'
  },
  avatarText: { color: '#FFFFFF', fontSize: 27, fontWeight: '700' },
  profileName: { color: '#FFFFFF', fontSize: 21, fontWeight: '600' },
  profileSubtitle: { color: '#B9C9F0', fontSize: 12, marginTop: 4 },
  localBadge: {
    alignSelf: 'flex-start', flexDirection: 'row',
    alignItems: 'center', gap: 5, marginTop: 9,
    paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 8, backgroundColor: '#284D4D'
  },
  localBadgeText: { color: '#A7F3D0', fontSize: 10, fontWeight: '600' },
  section: { marginBottom: 23 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', letterSpacing: 1,
    marginBottom: 10, marginLeft: 3
  },
  card: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 15, minHeight: 76, borderBottomWidth: StyleSheet.hairlineWidth
  },
  iconBox: {
    width: 40, height: 40, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center'
  },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowSubtitle: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  optionGroup: {
    padding: 15, gap: 5,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 13, paddingVertical: 10,
    borderRadius: 10, borderWidth: 1
  },
  optionText: { fontSize: 12, fontWeight: '600' },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 15 },
  infoText: { flexShrink: 1, fontSize: 12, lineHeight: 19 },
  footer: { alignItems: 'center', paddingVertical: 20, gap: 6 },
  appLogo: {
    width: 52, height: 52, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4
  },
  appName: { fontSize: 16, fontWeight: '700' },
  version: { fontSize: 11 },
  madeBy: { fontSize: 13, fontWeight: '600', marginTop: 3 },
  footerText: { fontSize: 12, marginTop: 3 },
  overlay: {
    flex: 1, alignItems: 'center',
    justifyContent: 'center', padding: 20
  },
  modal: {
    width: '100%', maxWidth: 480, maxHeight: '90%',
    borderRadius: 22, borderWidth: 1, overflow: 'hidden'
  },
  modalContent: { padding: 22, gap: 16 },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 10
  },
  modalTitle: { fontSize: 19, fontWeight: '700', flex: 1 },
  modalDescription: { fontSize: 14, lineHeight: 22 },
  field: { gap: 7 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderRadius: 12,
    paddingHorizontal: 13, gap: 10, minHeight: 49
  },
  input: { flex: 1, fontSize: 14, paddingVertical: 13 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 5 },
  primaryButton: {
    flex: 1, minHeight: 47, padding: 12,
    borderRadius: 12, alignItems: 'center', justifyContent: 'center'
  },
  primaryButtonText: {
    color: '#FFFFFF', fontSize: 13,
    fontWeight: '600', textAlign: 'center'
  },
  cancelButton: {
    flex: 1, borderWidth: 1, borderRadius: 12,
    minHeight: 47, alignItems: 'center', justifyContent: 'center'
  },
  cancelText: { fontSize: 13, fontWeight: '600' },
  warningBox: {
    flexDirection: 'row', alignItems: 'flex-start',
    padding: 13, gap: 9, borderRadius: 12
  },
  warningText: { flex: 1, fontSize: 12, lineHeight: 19 },
  summary: { borderWidth: 1, borderRadius: 13, padding: 14, gap: 9 },
  summaryRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 12
  },
  summaryValue: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  confirmText: { flex: 1, fontSize: 12, lineHeight: 19 },
  noticeContainer: { alignItems: 'center', gap: 15, paddingVertical: 8 },
  noticeIcon: {
    width: 70, height: 70, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center'
  },
  noticeText: { fontSize: 14, lineHeight: 22, textAlign: 'center' },
  error: { padding: 12, borderRadius: 10, fontSize: 12, lineHeight: 18 },
  loadingOverlay: {
  position: 'absolute',
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
  alignItems: 'center',
  justifyContent: 'center'
},
  loadingCard: {
    borderRadius: 18, padding: 25, gap: 15, alignItems: 'center'
  }
});