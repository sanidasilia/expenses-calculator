import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View
} from 'react-native';

import { useAuth } from '../context/AuthContext';
import { getUserByUsername } from '../database/expensesdb';
import { setAppLanguage } from '../locales/i18n';
import { verifyPassword } from '../services/passwordSecurity';

import '../locales/i18n';

const labels = {
  el: {
    welcome: 'Καλώς ήρθες!',
    subtitle: 'Συνδέσου για να διαχειριστείς τα έξοδά σου',
    username: 'Όνομα χρήστη',
    password: 'Κωδικός πρόσβασης',
    login: 'Σύνδεση',
    loading: 'Σύνδεση...',
    registerQuestion: 'Δεν έχεις λογαριασμό;',
    register: 'Εγγραφή',
    error: 'Σφάλμα',
    required: 'Συμπλήρωσε username και password.',
    invalid: 'Λάθος όνομα χρήστη ή κωδικός.',
    loginError: 'Δεν ήταν δυνατή η σύνδεση.',
    offline: 'Τα δεδομένα σου αποθηκεύονται τοπικά',
    ok: 'Εντάξει'
  },
  en: {
    welcome: 'Welcome back!',
    subtitle: 'Sign in to manage your expenses',
    username: 'Username',
    password: 'Password',
    login: 'Sign In',
    loading: 'Signing in...',
    registerQuestion: "Don't have an account?",
    register: 'Create Account',
    error: 'Error',
    required: 'Enter your username and password.',
    invalid: 'Incorrect username or password.',
    loginError: 'Could not sign in.',
    offline: 'Your data is stored locally',
    ok: 'OK'
  }
};

export default function Login() {

  const router = useRouter();

  const { signIn } = useAuth();

  const { i18n } = useTranslation();

  const greek = i18n.resolvedLanguage !== 'en';

  const l = labels[greek ? 'el' : 'en'];

  const dark = useColorScheme() === 'dark';

  const [username, setUsername] = useState('');

  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [notice, setNotice] =
    useState<string | null>(null);

  const loginRef = useRef(false);

  const colors = {
    bg: dark ? '#0B1120' : '#F5F7FB',
    card: dark ? '#172237' : '#FFFFFF',
    input: dark ? '#202E45' : '#F5F7FB',
    text: dark ? '#F8FAFC' : '#172238',
    muted: dark ? '#94A3B8' : '#718096',
    accent: '#557CF5',
    error: '#EF7388'
  };

  // ==========================================
  // LOGIN
  // ==========================================

  const login = async () => {

    if (loginRef.current || notice !== null) {
      return;
    }

    const name = username.trim();

    if (!name || !password) {
      setNotice(l.required);
      return;
    }

    let stage = 'database';

    try {

      loginRef.current = true;
      setLoading(true);

      if (__DEV__) {
        console.log('[LOGIN] Searching for user');
      }

      // Find user in database

      const user = await getUserByUsername(name);

      if (!user) {

        if (__DEV__) {
          console.log('[LOGIN] User not found');
        }

        setNotice(l.invalid);
        return;
      }

      if (__DEV__) {
        console.log('[LOGIN] User found');
      }

      // Verify password

      stage = 'password';

      const valid = await verifyPassword(
        password,
        user.passwordHash,
        user.passwordSalt,
        user.hashAlgorithm
      );

      if (!valid) {

        if (__DEV__) {
          console.log('[LOGIN] Invalid password');
        }

        setNotice(l.invalid);
        return;
      }

      if (__DEV__) {
        console.log('[LOGIN] Password verified');
      }

      // Create authenticated session

      stage = 'session';

      await signIn(user.id);

      if (__DEV__) {
        console.log('[LOGIN] Session created successfully');
      }

      setPassword('');

      // AuthContext and protected routes
      // automatically open the Dashboard.

    } catch (error) {

      console.error(
        `[LOGIN] Error at stage: ${stage}`,
        error
      );

      setNotice(l.loginError);

    } finally {

      loginRef.current = false;
      setLoading(false);

    }
  };

  // ==========================================
  // LANGUAGE
  // ==========================================

  const changeLanguage = async (
    language: 'el' | 'en'
  ) => {

    try {

      await setAppLanguage(language);

    } catch (error) {

      console.error(
        'Language error:',
        error
      );

    }
  };

  // ==========================================
  // UI
  // ==========================================

  return (

    <View
      style={[
        styles.container,
        { backgroundColor: colors.bg }
      ]}
    >

      <Stack.Screen
        options={{ headerShown: false }}
      />

      <StatusBar
        barStyle={
          dark
            ? 'light-content'
            : 'dark-content'
        }
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* LANGUAGE */}

          <View style={styles.languageRow}>

            <Pressable
              onPress={() =>
                void changeLanguage('el')
              }
              style={[
                styles.languageButton,
                {
                  backgroundColor: greek
                    ? colors.accent
                    : colors.card
                }
              ]}
            >

              <Text
                style={{
                  color: greek
                    ? '#FFFFFF'
                    : colors.text,
                  fontWeight: '600'
                }}
              >
                Ελληνικά
              </Text>

            </Pressable>

            <Pressable
              onPress={() =>
                void changeLanguage('en')
              }
              style={[
                styles.languageButton,
                {
                  backgroundColor: !greek
                    ? colors.accent
                    : colors.card
                }
              ]}
            >

              <Text
                style={{
                  color: !greek
                    ? '#FFFFFF'
                    : colors.text,
                  fontWeight: '600'
                }}
              >
                English
              </Text>

            </Pressable>

          </View>

          {/* BRAND */}

          <View style={styles.brand}>

            <View style={styles.logo}>

              <Ionicons
                name="wallet-outline"
                size={42}
                color="#FFFFFF"
              />

            </View>

            <Text
              style={[
                styles.appName,
                { color: colors.text }
              ]}
            >
              Expenses Calculator
            </Text>

            <Text
              style={[
                styles.brandSubtitle,
                { color: colors.muted }
              ]}
            >
              Made by Silia
            </Text>

          </View>

          {/* TITLE */}

          <Text
            style={[
              styles.title,
              { color: colors.text }
            ]}
          >
            {l.welcome}
          </Text>

          <Text
            style={[
              styles.subtitle,
              { color: colors.muted }
            ]}
          >
            {l.subtitle}
          </Text>

          {/* LOGIN FORM */}

          <View
            style={[
              styles.form,
              { backgroundColor: colors.card }
            ]}
          >

            {/* USERNAME */}

            <Text
              style={[
                styles.label,
                { color: colors.text }
              ]}
            >
              {l.username}
            </Text>

            <View
              style={[
                styles.inputRow,
                { backgroundColor: colors.input }
              ]}
            >

              <Ionicons
                name="person-outline"
                size={21}
                color={colors.muted}
              />

              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="username"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                editable={!loading}
                maxLength={30}
                style={[
                  styles.input,
                  { color: colors.text }
                ]}
              />

            </View>

            {/* PASSWORD */}

            <Text
              style={[
                styles.label,
                {
                  color: colors.text,
                  marginTop: 23
                }
              ]}
            >
              {l.password}
            </Text>

            <View
              style={[
                styles.inputRow,
                { backgroundColor: colors.input }
              ]}
            >

              <Ionicons
                name="lock-closed-outline"
                size={21}
                color={colors.muted}
              />

              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••••••"
                placeholderTextColor={colors.muted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                editable={!loading}
                returnKeyType="go"
                onSubmitEditing={() => void login()}
                style={[
                  styles.input,
                  { color: colors.text }
                ]}
              />

              <Pressable
                onPress={() =>
                  setShowPassword(value => !value)
                }
                accessibilityRole="button"
              >

                <Ionicons
                  name={
                    showPassword
                      ? 'eye-off-outline'
                      : 'eye-outline'
                  }
                  size={22}
                  color={colors.muted}
                />

              </Pressable>

            </View>

            {/* LOGIN BUTTON */}

            <Pressable
              onPress={login}
              disabled={loading || notice !== null}
              style={[
                styles.loginButton,
                { opacity: loading ? 0.7 : 1 }
              ]}
            >

              {loading ? (

                <ActivityIndicator
                  color="#FFFFFF"
                />

              ) : (

                <Ionicons
                  name="log-in-outline"
                  size={23}
                  color="#FFFFFF"
                />

              )}

              <Text style={styles.loginText}>
                {loading ? l.loading : l.login}
              </Text>

            </Pressable>

            {/* REGISTER */}

            <View style={styles.registerRow}>

              <Text
                style={{
                  color: colors.muted,
                  fontSize: 13
                }}
              >
                {l.registerQuestion}
              </Text>

              <Pressable
                disabled={loading}
                onPress={() =>
                  router.push('/register')
                }
              >

                <Text style={styles.registerLink}>
                  {l.register}
                </Text>

              </Pressable>

            </View>

          </View>

          {/* OFFLINE INFORMATION */}

          <View style={styles.offlineRow}>

            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color="#36BC91"
            />

            <Text
              style={[
                styles.offlineText,
                { color: colors.muted }
              ]}
            >
              {l.offline}
            </Text>

          </View>

          {/* FOOTER */}

          <Text
            style={[
              styles.footer,
              { color: colors.muted }
            ]}
          >
            © 2026 Silia
          </Text>

        </ScrollView>

      </KeyboardAvoidingView>

      {/* ERROR MODAL */}

      <Modal
        visible={notice !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setNotice(null)}
      >

        <View style={styles.overlay}>

          <View
            style={[
              styles.dialog,
              { backgroundColor: colors.card }
            ]}
          >

            <View style={styles.dialogIcon}>

              <Ionicons
                name="alert-circle-outline"
                size={48}
                color={colors.error}
              />

            </View>

            <Text
              style={[
                styles.dialogTitle,
                { color: colors.text }
              ]}
            >
              {l.error}
            </Text>

            <Text
              style={[
                styles.dialogMessage,
                { color: colors.muted }
              ]}
            >
              {notice}
            </Text>

            <Pressable
              onPress={() => setNotice(null)}
              style={styles.dialogButton}
            >

              <Text style={styles.loginText}>
                {l.ok}
              </Text>

            </Pressable>

          </View>

        </View>

      </Modal>

    </View>

  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({

  container: {
    flex: 1
  },

  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 55,
    paddingBottom: 35
  },

  languageRow: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    gap: 9
  },

  languageButton: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11
  },

  brand: {
    alignItems: 'center',
    marginTop: 36,
    marginBottom: 34
  },

  logo: {
    width: 84,
    height: 84,
    borderRadius: 27,
    backgroundColor: '#557CF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 17
  },

  appName: {
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center'
  },

  brandSubtitle: {
    fontSize: 12,
    marginTop: 7
  },

  title: {
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 8
  },

  subtitle: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 25
  },

  form: {
    borderRadius: 23,
    padding: 21
  },

  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 11
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    minHeight: 56,
    paddingHorizontal: 15,
    gap: 11
  },

  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    paddingVertical: 12
  },

  loginButton: {
    backgroundColor: '#557CF5',
    minHeight: 57,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 30
  },

  loginText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700'
  },

  registerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
    marginTop: 25
  },

  registerLink: {
    color: '#557CF5',
    fontSize: 13,
    fontWeight: '800'
  },

  offlineRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 30
  },

  offlineText: {
    fontSize: 12
  },

  footer: {
    textAlign: 'center',
    fontSize: 11,
    marginTop: 30
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24
  },

  dialog: {
    width: '100%',
    maxWidth: 420,
    padding: 28,
    borderRadius: 24,
    alignItems: 'center'
  },

  dialogIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#EF738820',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20
  },

  dialogTitle: {
    fontSize: 23,
    fontWeight: '800',
    marginBottom: 12
  },

  dialogMessage: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 23,
    marginBottom: 25
  },

  dialogButton: {
    backgroundColor: '#557CF5',
    minHeight: 52,
    borderRadius: 14,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center'
  }

});