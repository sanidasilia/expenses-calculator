import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// ==========================================
// CONFIGURATION
// ==========================================

const LANGUAGE_KEY = 'expenses-language';

export type AppLanguage = 'el' | 'en';

// ==========================================
// GREEK TRANSLATIONS
// ==========================================

const el = {
  // APPLICATION

  appName: 'Expenses Calculator',
  madeBy: 'Made by Silia',
  welcome: 'Καλώς ήρθες',
  welcomeBack: 'Καλώς ήρθες ξανά',
  appDescription: 'Ο προσωπικός σου οικονομικός βοηθός',

  // COMMON

  overview: 'Επισκόπηση',
  dashboard: 'Αρχική',
  history: 'Ιστορικό',
  analytics: 'Στατιστικά',
  settings: 'Ρυθμίσεις',
  more: 'Περισσότερα',

  save: 'Αποθήκευση',
  saving: 'Αποθήκευση...',
  saved: 'Η καταχώρηση αποθηκεύτηκε επιτυχώς.',
  cancel: 'Ακύρωση',
  back: 'Πίσω',
  close: 'Κλείσιμο',
  done: 'Ολοκλήρωση',
  continue: 'Συνέχεια',
  confirm: 'Επιβεβαίωση',
  edit: 'Επεξεργασία',
  delete: 'Διαγραφή',
  add: 'Προσθήκη',
  create: 'Δημιουργία',
  update: 'Ενημέρωση',
  reset: 'Επαναφορά',
  retry: 'Δοκιμή ξανά',
  refresh: 'Ανανέωση',
  search: 'Αναζήτηση',
  select: 'Επιλογή',
  clear: 'Καθαρισμός',
  apply: 'Εφαρμογή',
  viewAll: 'Προβολή όλων',
  loading: 'Φόρτωση...',
  processing: 'Επεξεργασία...',
  success: 'Επιτυχία',
  error: 'Σφάλμα',
  warning: 'Προειδοποίηση',
  information: 'Πληροφορίες',
  optional: 'Προαιρετικό',
  required: 'Υποχρεωτικό',
  yes: 'Ναι',
  no: 'Όχι',
  all: 'Όλα',
  none: 'Κανένα',
  active: 'Ενεργό',
  inactive: 'Ανενεργό',
  paused: 'Σε παύση',
  completed: 'Ολοκληρωμένο',
  archived: 'Αρχειοθετημένο',
  enabled: 'Ενεργοποιημένο',
  disabled: 'Απενεργοποιημένο',
  noData: 'Δεν υπάρχουν δεδομένα',
  noResults: 'Δεν βρέθηκαν αποτελέσματα',
  tryAgain: 'Προσπάθησε ξανά.',
  comingSoon: 'Σύντομα',
  details: 'Λεπτομέρειες',
  name: 'Όνομα',
  color: 'Χρώμα',
  icon: 'Εικονίδιο',
  status: 'Κατάσταση',
  type: 'Τύπος',
  total: 'Σύνολο',

  // AUTHENTICATION

  auth: {
    login: 'Σύνδεση',
    register: 'Εγγραφή',
    logout: 'Αποσύνδεση',
    username: 'Όνομα χρήστη',
    password: 'Κωδικός πρόσβασης',
    confirmPassword: 'Επιβεβαίωση κωδικού',
    currentPassword: 'Τρέχων κωδικός',
    newPassword: 'Νέος κωδικός',
    confirmNewPassword: 'Επιβεβαίωση νέου κωδικού',
    showPassword: 'Εμφάνιση κωδικού',
    hidePassword: 'Απόκρυψη κωδικού',

    usernameHint: '3–30 λατινικοί χαρακτήρες, αριθμοί ή κάτω παύλα',
    passwordHint: 'Τουλάχιστον 6 χαρακτήρες',

    enterUsername: 'Εισαγωγή ονόματος χρήστη',
    enterPassword: 'Εισαγωγή κωδικού',
    enterCurrentPassword: 'Εισαγωγή τρέχοντος κωδικού',
    enterNewPassword: 'Εισαγωγή νέου κωδικού',

    createAccount: 'Δημιουργία λογαριασμού',
    noAccount: 'Δεν έχεις λογαριασμό;',
    alreadyAccount: 'Έχεις ήδη λογαριασμό;',
    accountCreated: 'Ο λογαριασμός δημιουργήθηκε επιτυχώς!',
    accountCreatedMessage: 'Μπορείς τώρα να συνδεθείς.',
    loginSuccess: 'Η σύνδεση ολοκληρώθηκε.',
    loggingIn: 'Σύνδεση...',
    registering: 'Δημιουργία λογαριασμού...',
    loggingOut: 'Αποσύνδεση...',
    signedInAs: 'Συνδεδεμένος χρήστης',
    logoutTitle: 'Αποσύνδεση λογαριασμού',
    logoutMessage: 'Θέλεις να αποσυνδεθείς;',

    changePassword: 'Αλλαγή κωδικού',
    changePasswordHint: 'Ενημέρωσε τον κωδικό πρόσβασής σου.',
    passwordChanged: 'Ο κωδικός άλλαξε επιτυχώς.',

    deleteAccount: 'Διαγραφή λογαριασμού',
    deleteAccountTitle: 'Οριστική διαγραφή λογαριασμού',
    deleteAccountMessage:
      'Ο λογαριασμός και όλα τα δεδομένα του θα διαγραφούν οριστικά.',
    deleteAccountWarning: 'Η ενέργεια δεν μπορεί να αναιρεθεί.',
    accountDeleted: 'Ο λογαριασμός διαγράφηκε.',
    confirmIdentity: 'Εισήγαγε τον κωδικό σου για επιβεβαίωση.',

    localAccount: 'Τοπικός λογαριασμός',
    localAccountHint: 'Τα στοιχεία αποθηκεύονται στη συσκευή σου.',
    noRecovery: 'Δεν υποστηρίζεται ανάκτηση κωδικού μέσω email.'
  },

  // DATES AND PERIODS

  today: 'Σήμερα',
  yesterday: 'Χθες',
  tomorrow: 'Αύριο',
  week: 'Εβδομάδα',
  month: 'Μήνας',
  year: 'Έτος',
  thisWeek: 'Αυτή την εβδομάδα',
  thisMonth: 'Αυτόν τον μήνα',
  thisYear: 'Αυτό το έτος',
  lastWeek: 'Προηγούμενη εβδομάδα',
  lastMonth: 'Προηγούμενος μήνας',
  lastYear: 'Προηγούμενο έτος',
  allTime: 'Όλες οι περίοδοι',
  customPeriod: 'Προσαρμοσμένη περίοδος',
  selectMonth: 'Επιλογή μήνα',
  selectYear: 'Επιλογή έτους',
  startDate: 'Ημερομηνία έναρξης',
  endDate: 'Ημερομηνία λήξης',
  fromDate: 'Από ημερομηνία',
  toDate: 'Έως ημερομηνία',
  date: 'Ημερομηνία',
  dateHint: 'ΕΕΕΕ-ΜΜ-ΗΗ',

  months: {
    january: 'Ιανουάριος',
    february: 'Φεβρουάριος',
    march: 'Μάρτιος',
    april: 'Απρίλιος',
    may: 'Μάιος',
    june: 'Ιούνιος',
    july: 'Ιούλιος',
    august: 'Αύγουστος',
    september: 'Σεπτέμβριος',
    october: 'Οκτώβριος',
    november: 'Νοέμβριος',
    december: 'Δεκέμβριος'
  },

  weekdays: {
    monday: 'Δευτέρα',
    tuesday: 'Τρίτη',
    wednesday: 'Τετάρτη',
    thursday: 'Πέμπτη',
    friday: 'Παρασκευή',
    saturday: 'Σάββατο',
    sunday: 'Κυριακή'
  },

  // TRANSACTIONS

  income: 'Έσοδο',
  incomes: 'Έσοδα',
  expense: 'Έξοδο',
  expenses: 'Έξοδα',
  transaction: 'Συναλλαγή',
  transactions: 'Συναλλαγές',

  addExpense: 'Νέο έξοδο',
  addIncome: 'Νέο έσοδο',
  addTransaction: 'Νέα συναλλαγή',
  editTransaction: 'Επεξεργασία συναλλαγής',
  deleteTransaction: 'Διαγραφή συναλλαγής',

  transactionType: 'Τύπος συναλλαγής',
  selectTransactionType: 'Επίλεξε τύπο συναλλαγής',

  amount: 'Ποσό',
  enterAmount: 'Εισαγωγή ποσού',
  category: 'Κατηγορία',
  description: 'Περιγραφή',
  descriptionHint: 'Πρόσθεσε μια προαιρετική σημείωση...',
  notes: 'Σημειώσεις',

  transactionSaved: 'Η συναλλαγή αποθηκεύτηκε επιτυχώς.',
  transactionUpdated: 'Η συναλλαγή ενημερώθηκε επιτυχώς.',
  transactionDeleted: 'Η συναλλαγή διαγράφηκε.',
  deleteTransactionMessage: 'Θέλεις να διαγράψεις αυτή τη συναλλαγή;',
  addAnother: 'Νέα καταχώρηση',

  noTransactions: 'Δεν υπάρχουν συναλλαγές.',
  noExpenses: 'Δεν υπάρχουν έξοδα.',
  noIncomes: 'Δεν υπάρχουν έσοδα.',
  noMonth: 'Δεν υπάρχουν έξοδα αυτόν τον μήνα.',
  firstTransaction: 'Πρόσθεσε την πρώτη σου συναλλαγή.',

  // DEFAULT CATEGORIES

  categories: {
    'Food & Drinks': 'Φαγητό & Ποτά',
    'Shopping': 'Αγορές',
    'Transport': 'Μεταφορές',
    'Bills': 'Λογαριασμοί',
    'Health': 'Υγεία',
    'Entertainment': 'Διασκέδαση',
    'Other': 'Άλλα',

    'Salary': 'Μισθός',
    'Freelance': 'Ελεύθερο επάγγελμα',
    'Bonus': 'Bonus',
    'Investments': 'Επενδύσεις',
    'Refund': 'Επιστροφή χρημάτων',
    'Rental Income': 'Ενοίκια',
    'Other Income': 'Άλλα έσοδα'
  },

  // CATEGORY MANAGEMENT

  categoryManagement: {
    title: 'Διαχείριση κατηγοριών',
    subtitle: 'Οργάνωσε τις προσωπικές σου κατηγορίες.',
    defaultCategories: 'Προεπιλεγμένες κατηγορίες',
    customCategories: 'Προσωπικές κατηγορίες',
    expenseCategories: 'Κατηγορίες εξόδων',
    incomeCategories: 'Κατηγορίες εσόδων',
    newCategory: 'Νέα κατηγορία',
    editCategory: 'Επεξεργασία κατηγορίας',
    deleteCategory: 'Διαγραφή κατηγορίας',
    restoreCategory: 'Επαναφορά κατηγορίας',
    archivedCategories: 'Αρχειοθετημένες κατηγορίες',
    categoryName: 'Όνομα κατηγορίας',
    nameHint: 'π.χ. Ταξίδια',
    selectIcon: 'Επιλογή εικονιδίου',
    selectColor: 'Επιλογή χρώματος',
    preview: 'Προεπισκόπηση',
    created: 'Η κατηγορία δημιουργήθηκε.',
    updated: 'Η κατηγορία ενημερώθηκε.',
    deleted: 'Η κατηγορία αρχειοθετήθηκε.',
    restored: 'Η κατηγορία επανήλθε.',
    noCustomCategories: 'Δεν υπάρχουν προσωπικές κατηγορίες.',
    noArchivedCategories: 'Δεν υπάρχουν αρχειοθετημένες κατηγορίες.',
    defaultCannotEdit: 'Οι προεπιλεγμένες κατηγορίες δεν τροποποιούνται.',
    deleteMessage:
      'Η κατηγορία θα αφαιρεθεί από τις νέες καταχωρήσεις. Οι υπάρχουσες συναλλαγές θα διατηρηθούν.',
    recurringPaused:
      'Οι ενεργές επαναλαμβανόμενες συναλλαγές αυτής της κατηγορίας θα τεθούν σε παύση.',
    usedTransactions: 'Συναλλαγές: {{count}}'
  },

  // DASHBOARD

  totalMonth: 'Σύνολο μήνα',
  totalIncome: 'Συνολικά έσοδα',
  totalExpenses: 'Συνολικά έξοδα',
  totalBalance: 'Συνολικό υπόλοιπο',
  monthlyBalance: 'Υπόλοιπο μήνα',
  availableBalance: 'Διαθέσιμο μετά την αποταμίευση',
  monthlyIncome: 'Έσοδα μήνα',
  monthlyExpenses: 'Έξοδα μήνα',
  todayExpenses: 'Σημερινά έξοδα',
  weeklyExpenses: 'Εβδομαδιαία έξοδα',
  breakdown: 'Κατανομή ανά κατηγορία',
  recent: 'Πρόσφατες συναλλαγές',
  latest: 'Τελευταίες καταχωρήσεις',
  transactionCount: 'Αριθμός συναλλαγών',
  quickActions: 'Γρήγορες ενέργειες',
  financialOverview: 'Οικονομική επισκόπηση',
  financialTools: 'Οικονομικά εργαλεία',
  hideBalance: 'Απόκρυψη υπολοίπου',
  showBalance: 'Εμφάνιση υπολοίπου',
  positiveBalance: 'Θετικό υπόλοιπο',
  negativeBalance: 'Αρνητικό υπόλοιπο',
  budgetProgress: 'Πρόοδος προϋπολογισμού',
  savingsProgress: 'Πρόοδος αποταμίευσης',

  // HISTORY AND FILTERS

  filters: {
    title: 'Φίλτρα',
    searchHint: 'Αναζήτηση συναλλαγών...',
    allTypes: 'Όλοι οι τύποι',
    allCategories: 'Όλες οι κατηγορίες',
    allDates: 'Όλες οι ημερομηνίες',
    minimumAmount: 'Ελάχιστο ποσό',
    maximumAmount: 'Μέγιστο ποσό',
    dateRange: 'Εύρος ημερομηνιών',
    sortBy: 'Ταξινόμηση κατά',
    sortDirection: 'Σειρά ταξινόμησης',
    newest: 'Νεότερες πρώτα',
    oldest: 'Παλαιότερες πρώτα',
    highestAmount: 'Μεγαλύτερο ποσό',
    lowestAmount: 'Μικρότερο ποσό',
    ascending: 'Αύξουσα',
    descending: 'Φθίνουσα',
    clearFilters: 'Καθαρισμός φίλτρων',
    applyFilters: 'Εφαρμογή φίλτρων',
    results: 'Αποτελέσματα: {{count}}',
    filteredTotals: 'Σύνολα αποτελεσμάτων',
    noMatchingTransactions: 'Δεν βρέθηκαν συναλλαγές με αυτά τα φίλτρα.'
  },

  // BUDGETS

  budgets: {
    title: 'Προϋπολογισμοί',
    subtitle: 'Διατήρησε τον έλεγχο των εξόδων σου.',
    monthlyBudget: 'Μηνιαίος προϋπολογισμός',
    categoryBudget: 'Προϋπολογισμός κατηγορίας',
    categoryBudgets: 'Προϋπολογισμοί κατηγοριών',
    newBudget: 'Νέος προϋπολογισμός',
    editBudget: 'Επεξεργασία προϋπολογισμού',
    deleteBudget: 'Διαγραφή προϋπολογισμού',
    setBudget: 'Ορισμός προϋπολογισμού',
    budgetAmount: 'Όριο προϋπολογισμού',
    spent: 'Έχει δαπανηθεί',
    remaining: 'Απομένουν',
    exceeded: 'Υπέρβαση',
    used: 'Χρησιμοποιήθηκε',
    warningPercentage: 'Ποσοστό προειδοποίησης',
    warningThreshold: 'Όριο προειδοποίησης',
    withinBudget: 'Εντός προϋπολογισμού',
    nearLimit: 'Πλησιάζεις το όριο',
    limitReached: 'Το όριο καλύφθηκε',
    overBudget: 'Υπέρβαση προϋπολογισμού',
    noBudget: 'Δεν έχει οριστεί προϋπολογισμός.',
    noCategoryBudgets: 'Δεν υπάρχουν προϋπολογισμοί κατηγοριών.',
    saved: 'Ο προϋπολογισμός αποθηκεύτηκε.',
    deleted: 'Ο προϋπολογισμός διαγράφηκε.',
    deleteMessage: 'Θέλεις να διαγράψεις αυτόν τον προϋπολογισμό;',
    usage: '{{percentage}}% του προϋπολογισμού',
    warningMessage: 'Έχεις χρησιμοποιήσει το {{percentage}}% του ορίου σου.',
    exceededMessage: 'Έχεις ξεπεράσει το όριό σου κατά {{amount}}.',
    monthlyLimitHint: 'Το συνολικό όριο εξόδων για τον επιλεγμένο μήνα.'
  },

  // SAVINGS

  savings: {
    title: 'Αποταμίευση',
    subtitle: 'Κάνε τους οικονομικούς στόχους σου πραγματικότητα.',
    goals: 'Στόχοι αποταμίευσης',
    newGoal: 'Νέος στόχος',
    editGoal: 'Επεξεργασία στόχου',
    deleteGoal: 'Διαγραφή στόχου',
    archiveGoal: 'Αρχειοθέτηση στόχου',
    restoreGoal: 'Επαναφορά στόχου',
    goalName: 'Όνομα στόχου',
    goalNameHint: 'π.χ. Διακοπές',
    targetAmount: 'Ποσό στόχου',
    targetDate: 'Ημερομηνία στόχου',
    savedAmount: 'Αποταμιευμένο ποσό',
    totalSaved: 'Συνολική αποταμίευση',
    totalTarget: 'Συνολικό ποσό στόχων',
    remainingAmount: 'Ποσό που απομένει',
    progress: 'Πρόοδος',
    deposit: 'Κατάθεση',
    withdrawal: 'Ανάληψη',
    addMoney: 'Προσθήκη χρημάτων',
    withdrawMoney: 'Ανάληψη χρημάτων',
    contributions: 'Κινήσεις αποταμίευσης',
    contributionHistory: 'Ιστορικό αποταμίευσης',
    deleteContribution: 'Διαγραφή κίνησης',
    activeGoals: 'Ενεργοί στόχοι',
    completedGoals: 'Ολοκληρωμένοι στόχοι',
    archivedGoals: 'Αρχειοθετημένοι στόχοι',
    goalCompleted: 'Ο στόχος επιτεύχθηκε!',
    congratulations: 'Συγχαρητήρια!',
    noGoals: 'Δεν υπάρχουν στόχοι αποταμίευσης.',
    noContributions: 'Δεν υπάρχουν κινήσεις αποταμίευσης.',
    createFirstGoal: 'Δημιούργησε τον πρώτο σου στόχο.',
    goalCreated: 'Ο στόχος δημιουργήθηκε.',
    goalUpdated: 'Ο στόχος ενημερώθηκε.',
    goalDeleted: 'Ο στόχος διαγράφηκε.',
    goalArchived: 'Ο στόχος αρχειοθετήθηκε.',
    goalRestored: 'Ο στόχος επανήλθε.',
    depositSaved: 'Η κατάθεση καταχωρήθηκε.',
    withdrawalSaved: 'Η ανάληψη καταχωρήθηκε.',
    contributionDeleted: 'Η κίνηση διαγράφηκε.',
    deleteGoalMessage:
      'Ο στόχος και το ιστορικό αποταμίευσής του θα διαγραφούν.',
    deleteContributionMessage: 'Θέλεις να διαγράψεις αυτή την κίνηση;',
    insufficientSavings: 'Δεν υπάρχει αρκετό αποταμιευμένο ποσό.',
    allocationHint:
      'Η αποταμίευση αποτελεί δέσμευση χρημάτων και όχι νέο έξοδο.'
  },

  // RECURRING TRANSACTIONS

  recurring: {
    title: 'Επαναλαμβανόμενες συναλλαγές',
    subtitle: 'Αυτοματοποίησε τα τακτικά έσοδα και έξοδά σου.',
    newRecurring: 'Νέα επανάληψη',
    editRecurring: 'Επεξεργασία επανάληψης',
    deleteRecurring: 'Διαγραφή επανάληψης',
    frequency: 'Συχνότητα',
    daily: 'Καθημερινά',
    weekly: 'Κάθε εβδομάδα',
    biweekly: 'Κάθε δύο εβδομάδες',
    monthly: 'Κάθε μήνα',
    quarterly: 'Κάθε τρεις μήνες',
    yearly: 'Κάθε χρόνο',
    startDate: 'Έναρξη επανάληψης',
    endDate: 'Λήξη επανάληψης',
    noEndDate: 'Χωρίς ημερομηνία λήξης',
    nextRun: 'Επόμενη καταχώρηση',
    lastRun: 'Τελευταία καταχώρηση',
    neverRun: 'Δεν έχει εκτελεστεί',
    pause: 'Παύση',
    resume: 'Συνέχιση',
    active: 'Ενεργή',
    paused: 'Σε παύση',
    completed: 'Ολοκληρωμένη',
    processNow: 'Έλεγχος εκκρεμοτήτων',
    processing: 'Έλεγχος επαναλήψεων...',
    noRecurring: 'Δεν υπάρχουν επαναλαμβανόμενες συναλλαγές.',
    created: 'Η επανάληψη δημιουργήθηκε.',
    updated: 'Η επανάληψη ενημερώθηκε.',
    deleted: 'Η επανάληψη διαγράφηκε.',
    pausedMessage: 'Η επανάληψη τέθηκε σε παύση.',
    resumedMessage: 'Η επανάληψη ενεργοποιήθηκε.',
    generated: 'Νέες αυτόματες συναλλαγές: {{count}}',
    noPending: 'Δεν υπάρχουν εκκρεμείς επαναλήψεις.',
    processingFailed: 'Ορισμένες επαναλήψεις δεν ολοκληρώθηκαν.',
    deleteMessage:
      'Η επανάληψη θα διαγραφεί. Οι ήδη καταχωρημένες συναλλαγές θα διατηρηθούν.',
    automaticHint:
      'Οι εκκρεμείς συναλλαγές καταχωρούνται όταν η εφαρμογή είναι ενεργή.',
    generatedTransaction: 'Αυτόματη συναλλαγή'
  },

  // ANALYTICS

  statistics: {
    title: 'Στατιστικά',
    subtitle: 'Κατανόησε καλύτερα τα οικονομικά σου.',
    monthly: 'Μηνιαία',
    yearly: 'Ετήσια',
    comparison: 'Σύγκριση περιόδων',
    incomeVsExpenses: 'Έσοδα και έξοδα',
    monthlyTrend: 'Μηνιαία εξέλιξη',
    yearlyTrend: 'Ετήσια εξέλιξη',
    expenseBreakdown: 'Κατανομή εξόδων',
    incomeBreakdown: 'Κατανομή εσόδων',
    averageDailyExpense: 'Μέσο ημερήσιο έξοδο',
    averageMonthlyExpense: 'Μέσο μηνιαίο έξοδο',
    largestExpense: 'Μεγαλύτερο έξοδο',
    largestIncome: 'Μεγαλύτερο έσοδο',
    savingsRate: 'Ποσοστό αποταμίευσης',
    previousPeriod: 'Προηγούμενη περίοδος',
    currentPeriod: 'Τρέχουσα περίοδος',
    change: 'Μεταβολή',
    increase: 'Αύξηση',
    decrease: 'Μείωση',
    noChange: 'Χωρίς μεταβολή',
    lastSixMonths: 'Τελευταίοι 6 μήνες',
    lastTwelveMonths: 'Τελευταίοι 12 μήνες',
    topCategories: 'Κορυφαίες κατηγορίες',
    noStatistics: 'Δεν υπάρχουν αρκετά δεδομένα.',
    savingsRateHint: 'Ποσοστό εσόδων που απομένει μετά τα έξοδα.'
  },

  // SETTINGS

  language: 'Γλώσσα',

  preferences: {
    title: 'Προτιμήσεις',
    subtitle: 'Προσάρμοσε την εφαρμογή στις ανάγκες σου.',
    appearance: 'Εμφάνιση',
    appearanceHint: 'Επίλεξε το θέμα της εφαρμογής.',
    light: 'Φωτεινό',
    dark: 'Σκούρο',
    system: 'Συστήματος',
    language: 'Γλώσσα',
    languageHint: 'Επίλεξε γλώσσα εφαρμογής.',
    greek: 'Ελληνικά',
    english: 'English',
    currency: 'Νόμισμα',
    currencyHint: 'Επίλεξε το νόμισμα εμφάνισης.',
    currencyWarning: 'Η αλλαγή νομίσματος δεν μετατρέπει τα ποσά.',
    firstDayOfWeek: 'Πρώτη ημέρα εβδομάδας',
    dashboardSettings: 'Ρυθμίσεις αρχικής σελίδας',
    showBalance: 'Εμφάνιση υπολοίπου',
    showBudget: 'Εμφάνιση προϋπολογισμού',
    showSavings: 'Εμφάνιση αποταμίευσης',
    budgetWarnings: 'Προειδοποιήσεις προϋπολογισμού',
    budgetWarningHint: 'Εμφάνιση προειδοποίησης όταν πλησιάζεις το όριο.',
    warningPercentage: 'Προειδοποίηση στο',
    privacy: 'Ιδιωτικότητα',
    resetPreferences: 'Επαναφορά ρυθμίσεων',
    resetMessage: 'Θέλεις να επαναφέρεις τις προεπιλεγμένες ρυθμίσεις;',
    resetSuccess: 'Οι ρυθμίσεις επανήλθαν.',
    saved: 'Οι ρυθμίσεις αποθηκεύτηκαν.'
  },

  // BACKUP AND EXPORT

  backup: {
    title: 'Δεδομένα και αντίγραφα ασφαλείας',
    subtitle: 'Διαχειρίσου και προστάτευσε τα δεδομένα σου.',
    exportCSV: 'Εξαγωγή CSV',
    exportCSVHint: 'Εξαγωγή συναλλαγών για Excel.',
    exportJSON: 'Δημιουργία αντιγράφου JSON',
    exportJSONHint: 'Αποθήκευση αντιγράφου των οικονομικών δεδομένων.',
    importJSON: 'Επαναφορά αντιγράφου',
    importJSONHint: 'Εισαγωγή δεδομένων από αρχείο JSON.',
    selectFile: 'Επιλογή αρχείου',
    exporting: 'Εξαγωγή...',
    importing: 'Εισαγωγή...',
    validating: 'Έλεγχος αρχείου...',
    exportSuccess: 'Η εξαγωγή ολοκληρώθηκε.',
    importSuccess: 'Η επαναφορά ολοκληρώθηκε.',
    exportFailed: 'Η εξαγωγή απέτυχε.',
    importFailed: 'Η επαναφορά απέτυχε.',
    invalidFile: 'Μη έγκυρο αρχείο αντιγράφου.',
    unsupportedVersion: 'Μη υποστηριζόμενη έκδοση αντιγράφου.',
    backupPreview: 'Προεπισκόπηση αντιγράφου',
    backupDate: 'Ημερομηνία αντιγράφου',
    restore: 'Επαναφορά δεδομένων',
    restoreWarning:
      'Η επαναφορά θα αντικαταστήσει τα υπάρχοντα οικονομικά δεδομένα του λογαριασμού.',
    backupWarning:
      'Το αρχείο περιέχει προσωπικά οικονομικά δεδομένα και δεν είναι κρυπτογραφημένο.',
    credentialsExcluded: 'Οι κωδικοί πρόσβασης δεν περιλαμβάνονται στο αντίγραφο.',
    clearData: 'Διαγραφή οικονομικών δεδομένων',
    clearDataHint: 'Μηδενισμός δεδομένων χωρίς διαγραφή λογαριασμού.',
    clearDataWarning:
      'Όλα τα οικονομικά δεδομένα και οι προσωπικές ρυθμίσεις θα διαγραφούν οριστικά.',
    dataCleared: 'Τα δεδομένα διαγράφηκαν.',
    keepBackup: 'Διατήρησε ένα αντίγραφο πριν συνεχίσεις.'
  },

  // STORAGE AND PWA

  storage: {
    title: 'Αποθήκευση',
    localStorage: 'Τοπική αποθήκευση',
    localStorageHint: 'Τα δεδομένα αποθηκεύονται στη συσκευή σου.',
    offline: 'Λειτουργία χωρίς σύνδεση',
    offlineHint: 'Χρήση της εφαρμογής χωρίς διαδίκτυο.',
    online: 'Σε σύνδεση',
    offlineStatus: 'Εκτός σύνδεσης',
    noCloud: 'Δεν υπάρχει συγχρονισμός μεταξύ συσκευών.',
    browserStorageWarning:
      'Η εκκαθάριση δεδομένων του browser μπορεί να διαγράψει τα στοιχεία σου.',
    installApp: 'Εγκατάσταση εφαρμογής',
    installHint: 'Πρόσθεσε την εφαρμογή στην αρχική οθόνη.',
    iosInstallHint:
      'Στο Safari επίλεξε Κοινοποίηση και Προσθήκη στην οθόνη Αφετηρίας.',
    androidInstallHint:
      'Από το μενού του browser επίλεξε Εγκατάσταση εφαρμογής.',
    installed: 'Η εφαρμογή είναι εγκατεστημένη.',
    updateAvailable: 'Υπάρχει διαθέσιμη ενημέρωση.',
    updateNow: 'Ενημέρωση τώρα'
  },

  // ABOUT

  about: {
    title: 'Σχετικά με την εφαρμογή',
    version: 'Έκδοση',
    developer: 'Δημιουργός',
    description: 'Προσωπική διαχείριση εσόδων, εξόδων και αποταμίευσης.',
    designedBy: 'Σχεδιάστηκε και αναπτύχθηκε από τη Silia.',
    rights: 'Με επιφύλαξη παντός δικαιώματος.'
  },

  // LEGACY ERROR KEYS

  loadError: 'Αποτυχία φόρτωσης δεδομένων.',
  saveError: 'Αποτυχία αποθήκευσης.',
  deleteError: 'Αποτυχία διαγραφής.',
  updateError: 'Αποτυχία ενημέρωσης.',
  invalidAmount: 'Εισήγαγε ένα έγκυρο θετικό ποσό.',
  invalidDate: 'Εισήγαγε μια έγκυρη ημερομηνία.',
  selectCategory: 'Επίλεξε κατηγορία.',

  // ERROR CODES

  errors: {
    UNKNOWN_ERROR: 'Παρουσιάστηκε ένα απρόβλεπτο σφάλμα.',
    AUTHENTICATION_REQUIRED: 'Απαιτείται σύνδεση.',
    INVALID_SESSION: 'Η σύνδεσή σου δεν είναι πλέον έγκυρη.',
    INVALID_USER_ID: 'Μη έγκυρος χρήστης.',
    USER_NOT_FOUND: 'Ο χρήστης δεν βρέθηκε.',
    INVALID_USERNAME: 'Μη έγκυρο όνομα χρήστη.',
    USERNAME_ALREADY_EXISTS: 'Το όνομα χρήστη χρησιμοποιείται ήδη.',
    CREDENTIALS_REQUIRED: 'Συμπλήρωσε όνομα χρήστη και κωδικό.',
    INVALID_CREDENTIALS: 'Λανθασμένο όνομα χρήστη ή κωδικός.',
    PASSWORD_REQUIRED: 'Συμπλήρωσε τον κωδικό πρόσβασης.',
    INVALID_PASSWORD: 'Ο κωδικός πρόσβασης είναι λανθασμένος.',
    PASSWORD_TOO_SHORT: 'Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.',
    PASSWORD_TOO_LONG: 'Ο κωδικός δεν μπορεί να ξεπερνά τους 128 χαρακτήρες.',
    PASSWORDS_DO_NOT_MATCH: 'Οι κωδικοί δεν ταιριάζουν.',
    SAME_PASSWORD: 'Ο νέος κωδικός πρέπει να είναι διαφορετικός.',
    INVALID_PASSWORD_DATA: 'Μη έγκυρα στοιχεία κωδικού.',
    PASSWORD_UPDATE_FAILED: 'Η αλλαγή κωδικού απέτυχε.',
    OPERATION_IN_PROGRESS: 'Μια άλλη ενέργεια βρίσκεται σε εξέλιξη.',

    INVALID_AMOUNT: 'Εισήγαγε ένα έγκυρο θετικό ποσό.',
    INVALID_DATE: 'Μη έγκυρη ημερομηνία.',
    INVALID_DATE_RANGE: 'Μη έγκυρο εύρος ημερομηνιών.',
    INVALID_MONTH: 'Μη έγκυρος μήνας ή έτος.',
    INVALID_TRANSACTION_TYPE: 'Μη έγκυρος τύπος συναλλαγής.',
    TRANSACTION_NOT_FOUND: 'Η συναλλαγή δεν βρέθηκε.',

    INVALID_CATEGORY_ID: 'Μη έγκυρη κατηγορία.',
    INVALID_CATEGORY_TYPE: 'Μη έγκυρος τύπος κατηγορίας.',
    CATEGORY_NAME_TOO_SHORT: 'Το όνομα πρέπει να έχει τουλάχιστον 2 χαρακτήρες.',
    CATEGORY_NAME_TOO_LONG: 'Το όνομα δεν μπορεί να ξεπερνά τους 40 χαρακτήρες.',
    INVALID_CATEGORY_NAME: 'Μη έγκυρο όνομα κατηγορίας.',
    INVALID_CATEGORY_ICON: 'Μη έγκυρο εικονίδιο.',
    INVALID_CATEGORY_COLOR: 'Μη έγκυρο χρώμα.',
    CATEGORY_ALREADY_EXISTS: 'Υπάρχει ήδη κατηγορία με αυτό το όνομα.',
    CATEGORY_NOT_FOUND: 'Η κατηγορία δεν βρέθηκε.',
    CATEGORY_TYPE_CANNOT_CHANGE: 'Ο τύπος της κατηγορίας δεν μπορεί να αλλάξει.',

    INVALID_WARNING_PERCENTAGE: 'Το ποσοστό πρέπει να είναι από 1 έως 100.',
    INVALID_FREQUENCY: 'Μη έγκυρη συχνότητα επανάληψης.',
    INVALID_STATUS: 'Μη έγκυρη κατάσταση.',
    RECURRING_NOT_FOUND: 'Η επανάληψη δεν βρέθηκε.',
    RECURRING_NOT_AVAILABLE: 'Η επανάληψη δεν είναι διαθέσιμη.',
    RECURRING_RANGE_TOO_LARGE: 'Το χρονικό διάστημα επανάληψης είναι πολύ μεγάλο.',

    INVALID_GOAL_NAME: 'Το όνομα στόχου πρέπει να έχει 2–80 χαρακτήρες.',
    GOAL_NOT_FOUND: 'Ο στόχος δεν βρέθηκε.',
    GOAL_NOT_AVAILABLE: 'Ο στόχος δεν είναι διαθέσιμος.',
    INVALID_CONTRIBUTION_TYPE: 'Μη έγκυρος τύπος κίνησης.',
    CONTRIBUTION_NOT_FOUND: 'Η κίνηση δεν βρέθηκε.',
    INSUFFICIENT_SAVINGS: 'Δεν υπάρχει αρκετό αποταμιευμένο ποσό.',

    INVALID_LANGUAGE: 'Μη υποστηριζόμενη γλώσσα.',
    INVALID_THEME: 'Μη έγκυρο θέμα εμφάνισης.',
    INVALID_CURRENCY: 'Μη υποστηριζόμενο νόμισμα.',
    INVALID_FIRST_DAY: 'Μη έγκυρη πρώτη ημέρα εβδομάδας.',
    INVALID_PREFERENCE: 'Μη έγκυρη ρύθμιση.',

    INVALID_BACKUP: 'Μη έγκυρο αντίγραφο ασφαλείας.',
    UNSUPPORTED_BACKUP_VERSION: 'Μη υποστηριζόμενη έκδοση αντιγράφου.',
    BACKUP_EXPORT_FAILED: 'Η δημιουργία αντιγράφου απέτυχε.',
    BACKUP_IMPORT_FAILED: 'Η επαναφορά αντιγράφου απέτυχε.',

    INDEXEDDB_NOT_AVAILABLE: 'Η τοπική βάση δεδομένων δεν είναι διαθέσιμη.',
    DATABASE_OPEN_FAILED: 'Αδυναμία ανοίγματος βάσης δεδομένων.',
    DATABASE_REQUEST_FAILED: 'Αποτυχία αιτήματος στη βάση δεδομένων.',
    DATABASE_TRANSACTION_FAILED: 'Αποτυχία συναλλαγής στη βάση δεδομένων.',
    DATABASE_TRANSACTION_ABORTED: 'Η συναλλαγή στη βάση ακυρώθηκε.'
  }
};

// ==========================================
// ENGLISH TRANSLATIONS
// ==========================================

const en: typeof el = {
  // APPLICATION

  appName: 'Expenses Calculator',
  madeBy: 'Made by Silia',
  welcome: 'Welcome',
  welcomeBack: 'Welcome back',
  appDescription: 'Your personal financial assistant',

  // COMMON

  overview: 'Overview',
  dashboard: 'Home',
  history: 'History',
  analytics: 'Analytics',
  settings: 'Settings',
  more: 'More',

  save: 'Save',
  saving: 'Saving...',
  saved: 'The entry was saved successfully.',
  cancel: 'Cancel',
  back: 'Back',
  close: 'Close',
  done: 'Done',
  continue: 'Continue',
  confirm: 'Confirm',
  edit: 'Edit',
  delete: 'Delete',
  add: 'Add',
  create: 'Create',
  update: 'Update',
  reset: 'Reset',
  retry: 'Retry',
  refresh: 'Refresh',
  search: 'Search',
  select: 'Select',
  clear: 'Clear',
  apply: 'Apply',
  viewAll: 'View all',
  loading: 'Loading...',
  processing: 'Processing...',
  success: 'Success',
  error: 'Error',
  warning: 'Warning',
  information: 'Information',
  optional: 'Optional',
  required: 'Required',
  yes: 'Yes',
  no: 'No',
  all: 'All',
  none: 'None',
  active: 'Active',
  inactive: 'Inactive',
  paused: 'Paused',
  completed: 'Completed',
  archived: 'Archived',
  enabled: 'Enabled',
  disabled: 'Disabled',
  noData: 'No data available',
  noResults: 'No results found',
  tryAgain: 'Please try again.',
  comingSoon: 'Coming soon',
  details: 'Details',
  name: 'Name',
  color: 'Color',
  icon: 'Icon',
  status: 'Status',
  type: 'Type',
  total: 'Total',

  // AUTHENTICATION

  auth: {
    login: 'Sign in',
    register: 'Register',
    logout: 'Sign out',
    username: 'Username',
    password: 'Password',
    confirmPassword: 'Confirm password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    confirmNewPassword: 'Confirm new password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',

    usernameHint: '3–30 Latin letters, numbers or underscores',
    passwordHint: 'At least 6 characters',

    enterUsername: 'Enter username',
    enterPassword: 'Enter password',
    enterCurrentPassword: 'Enter current password',
    enterNewPassword: 'Enter new password',

    createAccount: 'Create account',
    noAccount: 'Don’t have an account?',
    alreadyAccount: 'Already have an account?',
    accountCreated: 'Your account was created successfully!',
    accountCreatedMessage: 'You can now sign in.',
    loginSuccess: 'You signed in successfully.',
    loggingIn: 'Signing in...',
    registering: 'Creating account...',
    loggingOut: 'Signing out...',
    signedInAs: 'Signed in as',
    logoutTitle: 'Sign out',
    logoutMessage: 'Do you want to sign out?',

    changePassword: 'Change password',
    changePasswordHint: 'Update your account password.',
    passwordChanged: 'Your password was changed successfully.',

    deleteAccount: 'Delete account',
    deleteAccountTitle: 'Permanently delete account',
    deleteAccountMessage:
      'Your account and all associated data will be permanently deleted.',
    deleteAccountWarning: 'This action cannot be undone.',
    accountDeleted: 'Your account was deleted.',
    confirmIdentity: 'Enter your password to confirm.',

    localAccount: 'Local account',
    localAccountHint: 'Your account details are stored on your device.',
    noRecovery: 'Password recovery by email is not supported.'
  },

  // DATES AND PERIODS

  today: 'Today',
  yesterday: 'Yesterday',
  tomorrow: 'Tomorrow',
  week: 'Week',
  month: 'Month',
  year: 'Year',
  thisWeek: 'This week',
  thisMonth: 'This month',
  thisYear: 'This year',
  lastWeek: 'Last week',
  lastMonth: 'Last month',
  lastYear: 'Last year',
  allTime: 'All time',
  customPeriod: 'Custom period',
  selectMonth: 'Select month',
  selectYear: 'Select year',
  startDate: 'Start date',
  endDate: 'End date',
  fromDate: 'From date',
  toDate: 'To date',
  date: 'Date',
  dateHint: 'YYYY-MM-DD',

  months: {
    january: 'January',
    february: 'February',
    march: 'March',
    april: 'April',
    may: 'May',
    june: 'June',
    july: 'July',
    august: 'August',
    september: 'September',
    october: 'October',
    november: 'November',
    december: 'December'
  },

  weekdays: {
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday'
  },

  // TRANSACTIONS

  income: 'Income',
  incomes: 'Income',
  expense: 'Expense',
  expenses: 'Expenses',
  transaction: 'Transaction',
  transactions: 'Transactions',

  addExpense: 'New expense',
  addIncome: 'New income',
  addTransaction: 'New transaction',
  editTransaction: 'Edit transaction',
  deleteTransaction: 'Delete transaction',

  transactionType: 'Transaction type',
  selectTransactionType: 'Select transaction type',

  amount: 'Amount',
  enterAmount: 'Enter amount',
  category: 'Category',
  description: 'Description',
  descriptionHint: 'Add an optional note...',
  notes: 'Notes',

  transactionSaved: 'The transaction was saved successfully.',
  transactionUpdated: 'The transaction was updated successfully.',
  transactionDeleted: 'The transaction was deleted.',
  deleteTransactionMessage: 'Do you want to delete this transaction?',
  addAnother: 'Add another',

  noTransactions: 'No transactions yet.',
  noExpenses: 'No expenses yet.',
  noIncomes: 'No income yet.',
  noMonth: 'No expenses this month.',
  firstTransaction: 'Add your first transaction.',

  // DEFAULT CATEGORIES

  categories: {
    'Food & Drinks': 'Food & Drinks',
    'Shopping': 'Shopping',
    'Transport': 'Transport',
    'Bills': 'Bills',
    'Health': 'Health',
    'Entertainment': 'Entertainment',
    'Other': 'Other',

    'Salary': 'Salary',
    'Freelance': 'Freelance',
    'Bonus': 'Bonus',
    'Investments': 'Investments',
    'Refund': 'Refund',
    'Rental Income': 'Rental Income',
    'Other Income': 'Other Income'
  },

  // CATEGORY MANAGEMENT

  categoryManagement: {
    title: 'Manage categories',
    subtitle: 'Organize your personal categories.',
    defaultCategories: 'Default categories',
    customCategories: 'Custom categories',
    expenseCategories: 'Expense categories',
    incomeCategories: 'Income categories',
    newCategory: 'New category',
    editCategory: 'Edit category',
    deleteCategory: 'Delete category',
    restoreCategory: 'Restore category',
    archivedCategories: 'Archived categories',
    categoryName: 'Category name',
    nameHint: 'e.g. Travel',
    selectIcon: 'Select icon',
    selectColor: 'Select color',
    preview: 'Preview',
    created: 'The category was created.',
    updated: 'The category was updated.',
    deleted: 'The category was archived.',
    restored: 'The category was restored.',
    noCustomCategories: 'No custom categories yet.',
    noArchivedCategories: 'No archived categories.',
    defaultCannotEdit: 'Default categories cannot be edited.',
    deleteMessage:
      'The category will be removed from new entries. Existing transactions will be preserved.',
    recurringPaused:
      'Active recurring transactions in this category will be paused.',
    usedTransactions: 'Transactions: {{count}}'
  },

  // DASHBOARD

  totalMonth: 'Monthly total',
  totalIncome: 'Total income',
  totalExpenses: 'Total expenses',
  totalBalance: 'Total balance',
  monthlyBalance: 'Monthly balance',
  availableBalance: 'Available after savings',
  monthlyIncome: 'Monthly income',
  monthlyExpenses: 'Monthly expenses',
  todayExpenses: 'Today’s expenses',
  weeklyExpenses: 'Weekly expenses',
  breakdown: 'Category breakdown',
  recent: 'Recent transactions',
  latest: 'Latest entries',
  transactionCount: 'Transaction count',
  quickActions: 'Quick actions',
  financialOverview: 'Financial overview',
  financialTools: 'Financial tools',
  hideBalance: 'Hide balance',
  showBalance: 'Show balance',
  positiveBalance: 'Positive balance',
  negativeBalance: 'Negative balance',
  budgetProgress: 'Budget progress',
  savingsProgress: 'Savings progress',

  // HISTORY AND FILTERS

  filters: {
    title: 'Filters',
    searchHint: 'Search transactions...',
    allTypes: 'All types',
    allCategories: 'All categories',
    allDates: 'All dates',
    minimumAmount: 'Minimum amount',
    maximumAmount: 'Maximum amount',
    dateRange: 'Date range',
    sortBy: 'Sort by',
    sortDirection: 'Sort direction',
    newest: 'Newest first',
    oldest: 'Oldest first',
    highestAmount: 'Highest amount',
    lowestAmount: 'Lowest amount',
    ascending: 'Ascending',
    descending: 'Descending',
    clearFilters: 'Clear filters',
    applyFilters: 'Apply filters',
    results: 'Results: {{count}}',
    filteredTotals: 'Filtered totals',
    noMatchingTransactions: 'No transactions match these filters.'
  },

  // BUDGETS

  budgets: {
    title: 'Budgets',
    subtitle: 'Stay in control of your spending.',
    monthlyBudget: 'Monthly budget',
    categoryBudget: 'Category budget',
    categoryBudgets: 'Category budgets',
    newBudget: 'New budget',
    editBudget: 'Edit budget',
    deleteBudget: 'Delete budget',
    setBudget: 'Set budget',
    budgetAmount: 'Budget limit',
    spent: 'Spent',
    remaining: 'Remaining',
    exceeded: 'Exceeded',
    used: 'Used',
    warningPercentage: 'Warning percentage',
    warningThreshold: 'Warning threshold',
    withinBudget: 'Within budget',
    nearLimit: 'Approaching limit',
    limitReached: 'Budget limit reached',
    overBudget: 'Over budget',
    noBudget: 'No budget has been set.',
    noCategoryBudgets: 'No category budgets yet.',
    saved: 'The budget was saved.',
    deleted: 'The budget was deleted.',
    deleteMessage: 'Do you want to delete this budget?',
    usage: '{{percentage}}% of budget',
    warningMessage: 'You have used {{percentage}}% of your budget.',
    exceededMessage: 'You have exceeded your budget by {{amount}}.',
    monthlyLimitHint: 'The total spending limit for the selected month.'
  },

  // SAVINGS

  savings: {
    title: 'Savings',
    subtitle: 'Turn your financial goals into reality.',
    goals: 'Savings goals',
    newGoal: 'New goal',
    editGoal: 'Edit goal',
    deleteGoal: 'Delete goal',
    archiveGoal: 'Archive goal',
    restoreGoal: 'Restore goal',
    goalName: 'Goal name',
    goalNameHint: 'e.g. Holidays',
    targetAmount: 'Target amount',
    targetDate: 'Target date',
    savedAmount: 'Saved amount',
    totalSaved: 'Total savings',
    totalTarget: 'Total goal amount',
    remainingAmount: 'Remaining amount',
    progress: 'Progress',
    deposit: 'Deposit',
    withdrawal: 'Withdrawal',
    addMoney: 'Add money',
    withdrawMoney: 'Withdraw money',
    contributions: 'Savings contributions',
    contributionHistory: 'Savings history',
    deleteContribution: 'Delete contribution',
    activeGoals: 'Active goals',
    completedGoals: 'Completed goals',
    archivedGoals: 'Archived goals',
    goalCompleted: 'Goal achieved!',
    congratulations: 'Congratulations!',
    noGoals: 'No savings goals yet.',
    noContributions: 'No savings contributions yet.',
    createFirstGoal: 'Create your first savings goal.',
    goalCreated: 'The goal was created.',
    goalUpdated: 'The goal was updated.',
    goalDeleted: 'The goal was deleted.',
    goalArchived: 'The goal was archived.',
    goalRestored: 'The goal was restored.',
    depositSaved: 'The deposit was recorded.',
    withdrawalSaved: 'The withdrawal was recorded.',
    contributionDeleted: 'The contribution was deleted.',
    deleteGoalMessage:
      'The goal and its savings history will be deleted.',
    deleteContributionMessage: 'Do you want to delete this contribution?',
    insufficientSavings: 'There are insufficient savings.',
    allocationHint:
      'Savings are an allocation of money, not a new expense.'
  },

  // RECURRING TRANSACTIONS

  recurring: {
    title: 'Recurring transactions',
    subtitle: 'Automate your regular income and expenses.',
    newRecurring: 'New recurring transaction',
    editRecurring: 'Edit recurring transaction',
    deleteRecurring: 'Delete recurring transaction',
    frequency: 'Frequency',
    daily: 'Daily',
    weekly: 'Weekly',
    biweekly: 'Every two weeks',
    monthly: 'Monthly',
    quarterly: 'Every three months',
    yearly: 'Yearly',
    startDate: 'Start date',
    endDate: 'End date',
    noEndDate: 'No end date',
    nextRun: 'Next occurrence',
    lastRun: 'Last occurrence',
    neverRun: 'Never processed',
    pause: 'Pause',
    resume: 'Resume',
    active: 'Active',
    paused: 'Paused',
    completed: 'Completed',
    processNow: 'Check pending transactions',
    processing: 'Processing recurring transactions...',
    noRecurring: 'No recurring transactions yet.',
    created: 'The recurring transaction was created.',
    updated: 'The recurring transaction was updated.',
    deleted: 'The recurring transaction was deleted.',
    pausedMessage: 'The recurring transaction was paused.',
    resumedMessage: 'The recurring transaction was resumed.',
    generated: 'New automatic transactions: {{count}}',
    noPending: 'There are no pending recurring transactions.',
    processingFailed: 'Some recurring transactions could not be processed.',
    deleteMessage:
      'The recurring rule will be deleted. Existing transactions will be preserved.',
    automaticHint:
      'Pending transactions are processed while the application is active.',
    generatedTransaction: 'Automatic transaction'
  },

  // ANALYTICS

  statistics: {
    title: 'Analytics',
    subtitle: 'Understand your finances better.',
    monthly: 'Monthly',
    yearly: 'Yearly',
    comparison: 'Period comparison',
    incomeVsExpenses: 'Income vs expenses',
    monthlyTrend: 'Monthly trend',
    yearlyTrend: 'Yearly trend',
    expenseBreakdown: 'Expense breakdown',
    incomeBreakdown: 'Income breakdown',
    averageDailyExpense: 'Average daily expense',
    averageMonthlyExpense: 'Average monthly expense',
    largestExpense: 'Largest expense',
    largestIncome: 'Largest income',
    savingsRate: 'Savings rate',
    previousPeriod: 'Previous period',
    currentPeriod: 'Current period',
    change: 'Change',
    increase: 'Increase',
    decrease: 'Decrease',
    noChange: 'No change',
    lastSixMonths: 'Last 6 months',
    lastTwelveMonths: 'Last 12 months',
    topCategories: 'Top categories',
    noStatistics: 'Not enough data available.',
    savingsRateHint: 'Percentage of income remaining after expenses.'
  },

  // SETTINGS

  language: 'Language',

  preferences: {
    title: 'Preferences',
    subtitle: 'Customize the application to your needs.',
    appearance: 'Appearance',
    appearanceHint: 'Choose your application theme.',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
    language: 'Language',
    languageHint: 'Choose your application language.',
    greek: 'Ελληνικά',
    english: 'English',
    currency: 'Currency',
    currencyHint: 'Choose your display currency.',
    currencyWarning: 'Changing currency does not convert amounts.',
    firstDayOfWeek: 'First day of week',
    dashboardSettings: 'Dashboard settings',
    showBalance: 'Show balance',
    showBudget: 'Show budget',
    showSavings: 'Show savings',
    budgetWarnings: 'Budget warnings',
    budgetWarningHint: 'Show a warning when approaching your budget limit.',
    warningPercentage: 'Warn at',
    privacy: 'Privacy',
    resetPreferences: 'Reset preferences',
    resetMessage: 'Do you want to restore the default preferences?',
    resetSuccess: 'Preferences were reset.',
    saved: 'Preferences were saved.'
  },

  // BACKUP AND EXPORT

  backup: {
    title: 'Data and backups',
    subtitle: 'Manage and protect your data.',
    exportCSV: 'Export CSV',
    exportCSVHint: 'Export transactions for Excel.',
    exportJSON: 'Create JSON backup',
    exportJSONHint: 'Save a backup of your financial data.',
    importJSON: 'Restore backup',
    importJSONHint: 'Import data from a JSON file.',
    selectFile: 'Select file',
    exporting: 'Exporting...',
    importing: 'Importing...',
    validating: 'Validating file...',
    exportSuccess: 'The export was completed.',
    importSuccess: 'The restore was completed.',
    exportFailed: 'The export failed.',
    importFailed: 'The restore failed.',
    invalidFile: 'Invalid backup file.',
    unsupportedVersion: 'Unsupported backup version.',
    backupPreview: 'Backup preview',
    backupDate: 'Backup date',
    restore: 'Restore data',
    restoreWarning:
      'Restoring will replace the existing financial data in your account.',
    backupWarning:
      'The file contains personal financial data and is not encrypted.',
    credentialsExcluded: 'Passwords are not included in the backup.',
    clearData: 'Delete financial data',
    clearDataHint: 'Reset your data without deleting your account.',
    clearDataWarning:
      'All financial data and personal preferences will be permanently deleted.',
    dataCleared: 'Your data was deleted.',
    keepBackup: 'Keep a backup before continuing.'
  },

  // STORAGE AND PWA

  storage: {
    title: 'Storage',
    localStorage: 'Local storage',
    localStorageHint: 'Your data is stored on your device.',
    offline: 'Offline mode',
    offlineHint: 'Use the application without an internet connection.',
    online: 'Online',
    offlineStatus: 'Offline',
    noCloud: 'Data is not synchronized across devices.',
    browserStorageWarning:
      'Clearing browser data may delete your information.',
    installApp: 'Install application',
    installHint: 'Add the application to your home screen.',
    iosInstallHint:
      'In Safari, select Share and Add to Home Screen.',
    androidInstallHint:
      'Select Install app from your browser menu.',
    installed: 'The application is installed.',
    updateAvailable: 'An update is available.',
    updateNow: 'Update now'
  },

  // ABOUT

  about: {
    title: 'About the application',
    version: 'Version',
    developer: 'Developer',
    description: 'Personal income, expense and savings management.',
    designedBy: 'Designed and developed by Silia.',
    rights: 'All rights reserved.'
  },

  // LEGACY ERROR KEYS

  loadError: 'Failed to load data.',
  saveError: 'Failed to save data.',
  deleteError: 'Failed to delete data.',
  updateError: 'Failed to update data.',
  invalidAmount: 'Enter a valid positive amount.',
  invalidDate: 'Enter a valid date.',
  selectCategory: 'Select a category.',

  // ERROR CODES

  errors: {
    UNKNOWN_ERROR: 'An unexpected error occurred.',
    AUTHENTICATION_REQUIRED: 'Authentication is required.',
    INVALID_SESSION: 'Your session is no longer valid.',
    INVALID_USER_ID: 'Invalid user.',
    USER_NOT_FOUND: 'User not found.',
    INVALID_USERNAME: 'Invalid username.',
    USERNAME_ALREADY_EXISTS: 'This username is already in use.',
    CREDENTIALS_REQUIRED: 'Enter your username and password.',
    INVALID_CREDENTIALS: 'Incorrect username or password.',
    PASSWORD_REQUIRED: 'Enter your password.',
    INVALID_PASSWORD: 'Incorrect password.',
    PASSWORD_TOO_SHORT: 'The password must contain at least 6 characters.',
    PASSWORD_TOO_LONG: 'The password cannot exceed 128 characters.',
    PASSWORDS_DO_NOT_MATCH: 'Passwords do not match.',
    SAME_PASSWORD: 'The new password must be different.',
    INVALID_PASSWORD_DATA: 'Invalid password data.',
    PASSWORD_UPDATE_FAILED: 'Failed to change password.',
    OPERATION_IN_PROGRESS: 'Another operation is in progress.',

    INVALID_AMOUNT: 'Enter a valid positive amount.',
    INVALID_DATE: 'Invalid date.',
    INVALID_DATE_RANGE: 'Invalid date range.',
    INVALID_MONTH: 'Invalid month or year.',
    INVALID_TRANSACTION_TYPE: 'Invalid transaction type.',
    TRANSACTION_NOT_FOUND: 'Transaction not found.',

    INVALID_CATEGORY_ID: 'Invalid category.',
    INVALID_CATEGORY_TYPE: 'Invalid category type.',
    CATEGORY_NAME_TOO_SHORT: 'The name must contain at least 2 characters.',
    CATEGORY_NAME_TOO_LONG: 'The name cannot exceed 40 characters.',
    INVALID_CATEGORY_NAME: 'Invalid category name.',
    INVALID_CATEGORY_ICON: 'Invalid icon.',
    INVALID_CATEGORY_COLOR: 'Invalid color.',
    CATEGORY_ALREADY_EXISTS: 'A category with this name already exists.',
    CATEGORY_NOT_FOUND: 'Category not found.',
    CATEGORY_TYPE_CANNOT_CHANGE: 'The category type cannot be changed.',

    INVALID_WARNING_PERCENTAGE: 'The percentage must be between 1 and 100.',
    INVALID_FREQUENCY: 'Invalid recurrence frequency.',
    INVALID_STATUS: 'Invalid status.',
    RECURRING_NOT_FOUND: 'Recurring transaction not found.',
    RECURRING_NOT_AVAILABLE: 'Recurring transaction is not available.',
    RECURRING_RANGE_TOO_LARGE: 'The recurrence date range is too large.',

    INVALID_GOAL_NAME: 'The goal name must contain 2–80 characters.',
    GOAL_NOT_FOUND: 'Savings goal not found.',
    GOAL_NOT_AVAILABLE: 'Savings goal is not available.',
    INVALID_CONTRIBUTION_TYPE: 'Invalid contribution type.',
    CONTRIBUTION_NOT_FOUND: 'Contribution not found.',
    INSUFFICIENT_SAVINGS: 'Insufficient savings.',

    INVALID_LANGUAGE: 'Unsupported language.',
    INVALID_THEME: 'Invalid appearance theme.',
    INVALID_CURRENCY: 'Unsupported currency.',
    INVALID_FIRST_DAY: 'Invalid first day of week.',
    INVALID_PREFERENCE: 'Invalid preference.',

    INVALID_BACKUP: 'Invalid backup file.',
    UNSUPPORTED_BACKUP_VERSION: 'Unsupported backup version.',
    BACKUP_EXPORT_FAILED: 'Failed to create backup.',
    BACKUP_IMPORT_FAILED: 'Failed to restore backup.',

    INDEXEDDB_NOT_AVAILABLE: 'The local database is not available.',
    DATABASE_OPEN_FAILED: 'Failed to open the database.',
    DATABASE_REQUEST_FAILED: 'Database request failed.',
    DATABASE_TRANSACTION_FAILED: 'Database transaction failed.',
    DATABASE_TRANSACTION_ABORTED: 'Database transaction was aborted.'
  }
};

// ==========================================
// RESOURCES
// ==========================================

export const resources = {
  el: {
    translation: el
  },
  en: {
    translation: en
  }
};

// ==========================================
// INITIALIZE I18NEXT
// ==========================================

const initialization = i18n
  .use(initReactI18next)
  .init({
    resources,

    lng: 'el',

    fallbackLng: 'el',

    supportedLngs: ['el', 'en'],

    defaultNS: 'translation',

    compatibilityJSON: 'v4',

    interpolation: {
      escapeValue: false
    },

    react: {
      useSuspense: false
    },

    returnNull: false,

    returnEmptyString: false,

    debug: false
  });

// ==========================================
// RESTORE SAVED LANGUAGE
// ==========================================

let languageRevision = 0;

export const languageReady = (async () => {
  try {
    await initialization;

    const revision = languageRevision;

    const stored = await AsyncStorage.getItem(
      LANGUAGE_KEY
    );

    if (
      revision === languageRevision &&
      (stored === 'el' || stored === 'en')
    ) {
      await i18n.changeLanguage(stored);
    }

  } catch (error) {
    console.error(
      '[I18N] Failed to restore language:',
      error
    );
  }
})();

// ==========================================
// LANGUAGE HELPERS
// ==========================================

export function getAppLanguage(): AppLanguage {
  return i18n.resolvedLanguage === 'en'
    ? 'en'
    : 'el';
}

export function isGreekLanguage(): boolean {
  return getAppLanguage() === 'el';
}

let languageQueue: Promise<void> =
  Promise.resolve();

export async function setAppLanguage(
  language: AppLanguage
): Promise<void> {

  if (
    language !== 'el' &&
    language !== 'en'
  ) {
    throw new Error('INVALID_LANGUAGE');
  }

  languageRevision++;

  const task = languageQueue
    .catch(() => undefined)
    .then(async () => {

      await languageReady;

      await i18n.changeLanguage(language);

      try {
        await AsyncStorage.setItem(
          LANGUAGE_KEY,
          language
        );

      } catch (error) {
        console.error(
          '[I18N] Failed to save language:',
          error
        );
      }
    });

  languageQueue = task;

  return task;
}

export async function toggleAppLanguage():
  Promise<void> {

  const current = getAppLanguage();

  await setAppLanguage(
    current === 'el'
      ? 'en'
      : 'el'
  );
}

// ==========================================
// TRANSLATE ERROR CODES
// ==========================================

export function translateError(
  error: unknown,
  fallbackKey = 'errors.UNKNOWN_ERROR'
): string {

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const code = message.trim();

  const key = `errors.${code}`;

  if (code && i18n.exists(key)) {
    return i18n.t(key);
  }

  if (i18n.exists(fallbackKey)) {
    return i18n.t(fallbackKey);
  }

  return i18n.t('errors.UNKNOWN_ERROR');
}

// ==========================================
// TRANSLATE CATEGORY NAMES
// ==========================================

export function translateCategory(
  name: string
): string {

  if (!name) {
    return '';
  }

  const key = `categories.${name}`;

  return i18n.exists(key)
    ? i18n.t(key)
    : name;
}

// ==========================================
// TRANSLATE TRANSACTION TYPE
// ==========================================

export function translateTransactionType(
  type: 'expense' | 'income'
): string {

  return i18n.t(
    type === 'income'
      ? 'income'
      : 'expense'
  );
}

// ==========================================
// TRANSLATE RECURRING FREQUENCY
// ==========================================

export function translateFrequency(
  frequency: string
): string {

  const key = `recurring.${frequency}`;

  return i18n.exists(key)
    ? i18n.t(key)
    : frequency;
}

// ==========================================
// TRANSLATE STATUS
// ==========================================

export function translateStatus(
  status: string
): string {

  return i18n.exists(status)
    ? i18n.t(status)
    : status;
}

// ==========================================
// MONTH TRANSLATIONS
// ==========================================

export const MONTH_KEYS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december'
] as const;

export function translateMonth(
  month: number
): string {

  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return '—';
  }

  return i18n.t(
    `months.${MONTH_KEYS[month - 1]}`
  );
}

// ==========================================
// EXPORT
// ==========================================

export default i18n;