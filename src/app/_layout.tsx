import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BottomNavigation from '../components/BottomNavigation';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { PreferencesProvider, usePreferences } from '../context/PreferencesContext';
import { processRecurringTransactions } from '../database/expensesdb';
import '../locales/i18n';

const NAVIGATION_ROUTES = [
  '/',
  '/history',
  '/add-expense',
  '/edit-expense',
  '/analytics',
  '/settings',
  '/categories',
  '/budgets',
  '/savings',
  '/recurring'
];

function AppLayout() {
  const { user, loading: authLoading } = useAuth();
  const { colors: c, dark, loading: preferencesLoading } = usePreferences();
  const pathname = usePathname();
  const processing = useRef(false);

  const authenticated = Boolean(user);
  const userId = user?.id;
  const showNavigation = authenticated && NAVIGATION_ROUTES.includes(pathname);

  useEffect(() => {
    if (!userId || authLoading || preferencesLoading) return;

    let cancelled = false;

    async function processRecurring() {
      if (cancelled || processing.current) return;
      processing.current = true;

      try {
        const result = await processRecurringTransactions();

        if (result.failed > 0) {
          console.warn('Recurring transaction errors:', result.errors);
        }
      } catch (error) {
        console.warn('Recurring processing failed:', error);
      } finally {
        processing.current = false;
      }
    }

    void processRecurring();

    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void processRecurring();
      }
    });

    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        void processRecurring();
      }
    }, 60000);

    return () => {
      cancelled = true;
      subscription.remove();
      clearInterval(timer);
    };
  }, [userId, authLoading, preferencesLoading]);

  const baseTheme = dark ? DarkTheme : DefaultTheme;

  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: c.accent,
      background: c.background,
      card: c.card,
      text: c.text,
      border: c.border,
      notification: c.danger
    }
  };

  if (authLoading || (authenticated && preferencesLoading)) {
    return (
      <View style={[styles.loading, { backgroundColor: c.background }]}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={c.accent} />
      </View>
    );
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <StatusBar style={dark ? 'light' : 'dark'} />

        <View style={styles.navigator}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: c.background },
              animation: 'fade'
            }}
          >
            <Stack.Protected guard={!authenticated}>
              <Stack.Screen name="login" />
              <Stack.Screen name="register" />
            </Stack.Protected>

            <Stack.Protected guard={authenticated}>
              <Stack.Screen name="index" />
              <Stack.Screen name="history" />
              <Stack.Screen name="add-expense" />
              <Stack.Screen name="edit-expense" />
              <Stack.Screen name="analytics" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="categories" />
              <Stack.Screen name="budgets" />
              <Stack.Screen name="savings" />
              <Stack.Screen name="recurring" />
              <Stack.Screen name="explore" />
            </Stack.Protected>
          </Stack>
        </View>

        {showNavigation && <BottomNavigation />}
      </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PreferencesProvider>
          <AppLayout />
        </PreferencesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  navigator: { flex: 1 },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
});