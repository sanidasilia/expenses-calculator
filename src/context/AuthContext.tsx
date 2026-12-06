import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';

import {
  AppState,
  Platform
} from 'react-native';

import {
  createUser,
  deleteAccount,
  deleteAllUserData,
  getUserById,
  getUserByUsername,
  initDatabase,
  processRecurringTransactions,
  updatePassword
} from '../database/expensesdb';

import type {
  LocalUser,
  RecurringExecutionResult
} from '../types/finance';

import {
  clearSession,
  getSessionUserId,
  saveSession
} from '../services/authSession';

import {
  hashPassword,
  verifyPassword
} from '../services/passwordSecurity';

// ==========================================
// TYPES
// ==========================================

interface AuthContextType {
  user: LocalUser | null;

  loading: boolean;

  busy: boolean;

  isAuthenticated: boolean;

  authError: string | null;

  lastRecurringResult:
    RecurringExecutionResult | null;

  signIn: (
    userId: number
  ) => Promise<void>;

  login: (
    username: string,
    password: string
  ) => Promise<void>;

  register: (
    username: string,
    password: string,
    confirmPassword: string
  ) => Promise<number>;

  signOut: () => Promise<void>;

  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<void>;

  removeAccount: (
    password: string
  ) => Promise<void>;

  clearFinancialData: (
    password: string
  ) => Promise<void>;

  refreshUser: () => Promise<void>;

  refreshRecurringTransactions:
    () => Promise<RecurringExecutionResult | null>;

  clearAuthError: () => void;
}

interface AuthProviderProps {
  children: ReactNode;
}

// ==========================================
// CONFIGURATION
// ==========================================

const MIN_PASSWORD_LENGTH = 6;

const MAX_PASSWORD_LENGTH = 128;

const RECURRING_CHECK_INTERVAL =
  60 * 1000;

const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined
  );

// ==========================================
// VALIDATION
// ==========================================

function validateUsername(
  username: string
): string {
  const value = username.trim();

  if (
    !/^[a-zA-Z0-9_]{3,30}$/.test(value)
  ) {
    throw new Error('INVALID_USERNAME');
  }

  return value;
}

function validateNewPassword(
  password: string,
  confirmPassword: string
): void {
  if (!password || !confirmPassword) {
    throw new Error('PASSWORD_REQUIRED');
  }

  if (
    password.length < MIN_PASSWORD_LENGTH
  ) {
    throw new Error('PASSWORD_TOO_SHORT');
  }

  if (
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error('PASSWORD_TOO_LONG');
  }

  if (password !== confirmPassword) {
    throw new Error(
      'PASSWORDS_DO_NOT_MATCH'
    );
  }
}

function getErrorMessage(
  error: unknown
): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

// ==========================================
// AUTH PROVIDER
// ==========================================

export function AuthProvider({
  children
}: AuthProviderProps) {

  const [user, setUser] =
    useState<LocalUser | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [authError, setAuthError] =
    useState<string | null>(null);

  const [
    lastRecurringResult,
    setLastRecurringResult
  ] = useState<RecurringExecutionResult | null>(
    null
  );

  const mountedRef = useRef(true);

  const userRef =
    useRef<LocalUser | null>(null);

  const operationLock =
    useRef(false);

  const recurringLock =
    useRef(false);

  const lastRecurringCheck =
    useRef(0);

  const recurringPromise =
    useRef<
      Promise<RecurringExecutionResult | null>
      | null
    >(null);

  // ========================================
  // STATE HELPERS
  // ========================================

  const updateUserState = useCallback(
    (nextUser: LocalUser | null) => {
      userRef.current = nextUser;

      if (mountedRef.current) {
        setUser(nextUser);
      }
    },
    []
  );

  const clearAuthError = useCallback(
    () => {
      setAuthError(null);
    },
    []
  );

  const resetRecurringState =
    useCallback(() => {
      lastRecurringCheck.current = 0;

      if (mountedRef.current) {
        setLastRecurringResult(null);
      }
    }, []);

  // ========================================
  // OPERATION LOCK
  // ========================================

  const runAuthOperation = useCallback(
    async <T,>(
      operation: () => Promise<T>
    ): Promise<T> => {

      if (operationLock.current) {
        throw new Error(
          'OPERATION_IN_PROGRESS'
        );
      }

      operationLock.current = true;

      if (mountedRef.current) {
        setBusy(true);
        setAuthError(null);
      }

      try {
        return await operation();

      } catch (error) {
        if (mountedRef.current) {
          setAuthError(
            getErrorMessage(error)
          );
        }

        throw error;

      } finally {
        operationLock.current = false;

        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    []
  );

  // ========================================
  // SESSION VALIDATION
  // ========================================

  const requireCurrentUser =
    useCallback(async (): Promise<LocalUser> => {

      const currentUser =
        userRef.current;

      if (!currentUser) {
        throw new Error(
          'AUTHENTICATION_REQUIRED'
        );
      }

      const sessionId =
        await getSessionUserId();

      if (
        sessionId !== currentUser.id
      ) {
        throw new Error(
          'INVALID_SESSION'
        );
      }

      const existing =
        await getUserById(currentUser.id);

      if (!existing) {
        throw new Error(
          'USER_NOT_FOUND'
        );
      }

      return existing;

    }, []);

  // ========================================
  // PASSWORD VERIFICATION
  // ========================================

  const verifyCurrentUser =
    useCallback(
      async (password: string) => {

        if (!password) {
          throw new Error(
            'PASSWORD_REQUIRED'
          );
        }

        const currentUser =
          await requireCurrentUser();

        const credentials =
          await getUserByUsername(
            currentUser.username
          );

        if (
          !credentials ||
          credentials.id !== currentUser.id
        ) {
          throw new Error(
            'USER_NOT_FOUND'
          );
        }

        const valid =
          await verifyPassword(
            password,
            credentials.passwordHash,
            credentials.passwordSalt,
            credentials.hashAlgorithm
          );

        if (!valid) {
          throw new Error(
            'INVALID_PASSWORD'
          );
        }

        return credentials;
      },
      [requireCurrentUser]
    );

  // ========================================
  // RECURRING TRANSACTIONS
  // ========================================

  const refreshRecurringTransactions =
    useCallback(
      async (): Promise<
        RecurringExecutionResult | null
      > => {

        if (!userRef.current) {
          return null;
        }

        if (recurringPromise.current) {
          return recurringPromise.current;
        }

        if (operationLock.current) {
          return null;
        }

        const expectedUserId =
          userRef.current.id;

        recurringLock.current = true;

        const task = (
          async (): Promise<
            RecurringExecutionResult | null
          > => {

            try {
              const sessionId =
                await getSessionUserId();

              if (
                sessionId !== expectedUserId
              ) {
                return null;
              }

              const result =
                await processRecurringTransactions();

              if (
                mountedRef.current &&
                userRef.current?.id ===
                  expectedUserId
              ) {
                setLastRecurringResult(result);

                lastRecurringCheck.current =
                  Date.now();
              }

              return result;

            } catch (error) {
              console.error(
                '[AUTH] Recurring processing failed:',
                error
              );

              return null;

            } finally {
              recurringLock.current = false;

              recurringPromise.current = null;
            }
          }
        )();

        recurringPromise.current = task;

        return task;
      },
      []
    );

  const waitForRecurringOperations =
    useCallback(async () => {

      if (recurringPromise.current) {
        await recurringPromise.current;
      }

    }, []);

  // ========================================
  // RESTORE SESSION
  // ========================================

  useEffect(() => {

    let cancelled = false;

    mountedRef.current = true;

    async function restoreSession() {
      try {
        await initDatabase();

        const sessionId =
          await getSessionUserId();

        if (cancelled) return;

        if (!sessionId) {
          updateUserState(null);
          return;
        }

        const existingUser =
          await getUserById(sessionId);

        if (cancelled) return;

        if (!existingUser) {
          await clearSession();

          if (!cancelled) {
            updateUserState(null);
          }

          return;
        }

        updateUserState(existingUser);

      } catch (error) {
        console.error(
          '[AUTH] Session restore failed:',
          error
        );

        if (!cancelled) {
          setAuthError(
            getErrorMessage(error)
          );

          updateUserState(null);
        }

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };

  }, [updateUserState]);

  // ========================================
  // RUN RECURRING AFTER LOGIN
  // ========================================

  useEffect(() => {

    if (
      loading ||
      busy ||
      !user
    ) {
      return;
    }

    if (
      Date.now() -
        lastRecurringCheck.current <
      RECURRING_CHECK_INTERVAL
    ) {
      return;
    }

    void refreshRecurringTransactions();

  }, [
    user,
    loading,
    busy,
    refreshRecurringTransactions
  ]);

  // ========================================
  // APP FOREGROUND
  // ========================================

  useEffect(() => {

    if (!user) return;

    const subscription =
      AppState.addEventListener(
        'change',
        state => {

          if (
            state === 'active' &&
            !operationLock.current &&
            !recurringLock.current &&
            Date.now() -
              lastRecurringCheck.current >=
              RECURRING_CHECK_INTERVAL
          ) {
            void refreshRecurringTransactions();
          }
        }
      );

    return () => {
      subscription.remove();
    };

  }, [
    user,
    refreshRecurringTransactions
  ]);

  // ========================================
  // WEB TAB VISIBILITY
  // ========================================

  useEffect(() => {

    if (
      Platform.OS !== 'web' ||
      typeof document === 'undefined' ||
      !user
    ) {
      return;
    }

    const handleVisibility = () => {

      if (
        document.visibilityState === 'visible' &&
        !operationLock.current &&
        !recurringLock.current &&
        Date.now() -
          lastRecurringCheck.current >=
          RECURRING_CHECK_INTERVAL
      ) {
        void refreshRecurringTransactions();
      }
    };

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };

  }, [
    user,
    refreshRecurringTransactions
  ]);

  // ========================================
  // PERIODIC RECURRING CHECK
  // ========================================

  useEffect(() => {

    if (!user) return;

    const interval = setInterval(
      () => {

        if (
          operationLock.current ||
          recurringLock.current
        ) {
          return;
        }

        if (
          Platform.OS === 'web' &&
          typeof document !== 'undefined' &&
          document.visibilityState !== 'visible'
        ) {
          return;
        }

        if (
          Platform.OS !== 'web' &&
          AppState.currentState !== 'active'
        ) {
          return;
        }

        if (
          Date.now() -
            lastRecurringCheck.current >=
            RECURRING_CHECK_INTERVAL
        ) {
          void refreshRecurringTransactions();
        }

      },
      RECURRING_CHECK_INTERVAL
    );

    return () => {
      clearInterval(interval);
    };

  }, [
    user,
    refreshRecurringTransactions
  ]);

  // ========================================
  // INTERNAL SESSION CREATION
  // ========================================

  const establishSession =
    useCallback(
      async (userId: number): Promise<void> => {

        if (
          !Number.isSafeInteger(userId) ||
          userId <= 0
        ) {
          throw new Error(
            'INVALID_USER_ID'
          );
        }

        await initDatabase();

        const existingUser =
          await getUserById(userId);

        if (!existingUser) {
          throw new Error(
            'USER_NOT_FOUND'
          );
        }

        await waitForRecurringOperations();

        await saveSession(
          existingUser.id
        );

        resetRecurringState();

        updateUserState(existingUser);
      },
      [
        updateUserState,
        resetRecurringState,
        waitForRecurringOperations
      ]
    );

  // ========================================
  // SIGN IN
  // ========================================

  const signIn = useCallback(
    async (userId: number): Promise<void> => {

      return runAuthOperation(
        async () => {
          await establishSession(userId);
        }
      );
    },
    [
      runAuthOperation,
      establishSession
    ]
  );

  // ========================================
  // LOGIN WITH USERNAME AND PASSWORD
  // ========================================

  const login = useCallback(
    async (
      username: string,
      password: string
    ): Promise<void> => {

      return runAuthOperation(
        async () => {

          const name =
            username.trim();

          if (!name || !password) {
            throw new Error(
              'CREDENTIALS_REQUIRED'
            );
          }

          await initDatabase();

          const credentials =
            await getUserByUsername(name);

          if (!credentials) {
            throw new Error(
              'INVALID_CREDENTIALS'
            );
          }

          const valid =
            await verifyPassword(
              password,
              credentials.passwordHash,
              credentials.passwordSalt,
              credentials.hashAlgorithm
            );

          if (!valid) {
            throw new Error(
              'INVALID_CREDENTIALS'
            );
          }

          await establishSession(
            credentials.id
          );
        }
      );
    },
    [
      runAuthOperation,
      establishSession
    ]
  );

  // ========================================
  // REGISTER
  // ========================================

  const register = useCallback(
    async (
      username: string,
      password: string,
      confirmPassword: string
    ): Promise<number> => {

      return runAuthOperation(
        async () => {

          const name =
            validateUsername(username);

          validateNewPassword(
            password,
            confirmPassword
          );

          await initDatabase();

          const existing =
            await getUserByUsername(name);

          if (existing) {
            throw new Error(
              'USERNAME_ALREADY_EXISTS'
            );
          }

          const security =
            await hashPassword(password);

          const userId =
            await createUser(
              name,
              security.passwordHash,
              security.passwordSalt,
              security.hashAlgorithm
            );

          return userId;
        }
      );
    },
    [runAuthOperation]
  );

  // ========================================
  // SIGN OUT
  // ========================================

  const signOut = useCallback(
    async (): Promise<void> => {

      return runAuthOperation(
        async () => {

          await waitForRecurringOperations();

          await clearSession();

          resetRecurringState();

          updateUserState(null);
        }
      );
    },
    [
      runAuthOperation,
      updateUserState,
      resetRecurringState,
      waitForRecurringOperations
    ]
  );

  // ========================================
  // CHANGE PASSWORD
  // ========================================

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
      confirmPassword: string
    ): Promise<void> => {

      return runAuthOperation(
        async () => {

          validateNewPassword(
            newPassword,
            confirmPassword
          );

          const credentials =
            await verifyCurrentUser(
              currentPassword
            );

          if (
            currentPassword === newPassword
          ) {
            throw new Error(
              'SAME_PASSWORD'
            );
          }

          const security =
            await hashPassword(
              newPassword
            );

          const sessionId =
            await getSessionUserId();

          if (
            sessionId !== credentials.id
          ) {
            throw new Error(
              'INVALID_SESSION'
            );
          }

          await updatePassword(
            credentials.id,
            credentials.passwordHash,
            security.passwordHash,
            security.passwordSalt,
            security.hashAlgorithm
          );
        }
      );
    },
    [
      runAuthOperation,
      verifyCurrentUser
    ]
  );

  // ========================================
  // DELETE ACCOUNT
  // ========================================

  const removeAccount = useCallback(
    async (
      password: string
    ): Promise<void> => {

      return runAuthOperation(
        async () => {

          const credentials =
            await verifyCurrentUser(
              password
            );

          await waitForRecurringOperations();

          const sessionId =
            await getSessionUserId();

          if (
            sessionId !== credentials.id
          ) {
            throw new Error(
              'INVALID_SESSION'
            );
          }

          await deleteAccount(
            credentials.id
          );

          try {
            await clearSession();

          } catch (error) {
            console.error(
              '[AUTH] Session cleanup failed:',
              error
            );

          } finally {
            resetRecurringState();

            updateUserState(null);
          }
        }
      );
    },
    [
      runAuthOperation,
      verifyCurrentUser,
      updateUserState,
      resetRecurringState,
      waitForRecurringOperations
    ]
  );

  // ========================================
  // RESET FINANCIAL DATA
  // ========================================

  const clearFinancialData = useCallback(
    async (
      password: string
    ): Promise<void> => {

      return runAuthOperation(
        async () => {

          const credentials =
            await verifyCurrentUser(
              password
            );

          await waitForRecurringOperations();

          const sessionId =
            await getSessionUserId();

          if (
            sessionId !== credentials.id
          ) {
            throw new Error(
              'INVALID_SESSION'
            );
          }

          await deleteAllUserData(
            credentials.id
          );

          resetRecurringState();
        }
      );
    },
    [
      runAuthOperation,
      verifyCurrentUser,
      resetRecurringState,
      waitForRecurringOperations
    ]
  );

  // ========================================
  // REFRESH CURRENT USER
  // ========================================

  const refreshUser = useCallback(
    async (): Promise<void> => {

      return runAuthOperation(
        async () => {

          const currentUser =
            userRef.current;

          if (!currentUser) {
            return;
          }

          const sessionId =
            await getSessionUserId();

          if (
            sessionId !== currentUser.id
          ) {
            resetRecurringState();

            updateUserState(null);

            return;
          }

          const existing =
            await getUserById(
              currentUser.id
            );

          if (!existing) {
            await clearSession();

            resetRecurringState();

            updateUserState(null);

            return;
          }

          updateUserState(existing);
        }
      );
    },
    [
      runAuthOperation,
      updateUserState,
      resetRecurringState
    ]
  );

  // ========================================
  // CONTEXT VALUE
  // ========================================

  const value =
    useMemo<AuthContextType>(
      () => ({
        user,
        loading,
        busy,

        isAuthenticated:
          user !== null,

        authError,
        lastRecurringResult,

        signIn,
        login,
        register,
        signOut,
        changePassword,
        removeAccount,
        clearFinancialData,
        refreshUser,
        refreshRecurringTransactions,
        clearAuthError
      }),
      [
        user,
        loading,
        busy,
        authError,
        lastRecurringResult,
        signIn,
        login,
        register,
        signOut,
        changePassword,
        removeAccount,
        clearFinancialData,
        refreshUser,
        refreshRecurringTransactions,
        clearAuthError
      ]
    );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ==========================================
// AUTH HOOK
// ==========================================

export function useAuth(): AuthContextType {

  const context =
    useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used inside AuthProvider'
    );
  }

  return context;
}