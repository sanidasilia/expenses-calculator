import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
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

import {
  createUser,
  getUserByUsername
} from '../database/expensesdb';
import '../locales/i18n';
import { hashPassword } from '../services/passwordSecurity';

const labels = {
  el: {
    title: 'Δημιουργία λογαριασμού',
    subtitle: 'Ξεκίνα να οργανώνεις τα έξοδά σου',
    username: 'Όνομα χρήστη',
    usernameHint: '3–30 λατινικοί χαρακτήρες, αριθμοί ή _',
    password: 'Κωδικός πρόσβασης',
    passwordHint: 'Τουλάχιστον 6 χαρακτήρες',
    confirm: 'Επιβεβαίωση κωδικού',
    create: 'Δημιουργία λογαριασμού',
    creating: 'Δημιουργία...',
    invalidUsername: 'Το username πρέπει να έχει 3–30 λατινικούς χαρακτήρες, αριθμούς ή _.',
    invalidPassword: 'Ο κωδικός πρέπει να έχει τουλάχιστον 12 χαρακτήρες.',
    mismatch: 'Οι κωδικοί δεν ταιριάζουν.',
    exists: 'Το όνομα χρήστη χρησιμοποιείται ήδη.',
    error: 'Σφάλμα',
    failed: 'Δεν ήταν δυνατή η δημιουργία λογαριασμού.',
    success: 'Επιτυχής εγγραφή!',
    created: 'Ο λογαριασμός σου δημιουργήθηκε με επιτυχία. Μπορείς πλέον να συνδεθείς.',
    back: 'Πίσω',
    signIn: 'Σύνδεση'
  },
  en: {
    title: 'Create Account',
    subtitle: 'Start organizing your expenses',
    username: 'Username',
    usernameHint: '3–30 letters, numbers or _',
    password: 'Password',
    passwordHint: 'At least 6 characters',
    confirm: 'Confirm Password',
    create: 'Create Account',
    creating: 'Creating...',
    invalidUsername: 'Username must contain 3–30 letters, numbers or _.',
    invalidPassword: 'Password must contain at least 12 characters.',
    mismatch: 'Passwords do not match.',
    exists: 'This username is already taken.',
    error: 'Error',
    failed: 'Could not create account.',
    success: 'Account created successfully!',
    created: 'Your account was created successfully. You can now sign in.',
    back: 'Back',
    signIn: 'Sign in'
  }
};

export default function Register() {
  const router = useRouter();
  const { i18n } = useTranslation();

  const l = labels[
    i18n.resolvedLanguage === 'en' ? 'en' : 'el'
  ];

  const dark = useColorScheme() === 'dark';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [notice, setNotice] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const colors = {
    bg: dark ? '#0B1120' : '#F5F7FB',
    card: dark ? '#172237' : '#FFFFFF',
    input: dark ? '#202E45' : '#F5F7FB',
    text: dark ? '#F8FAFC' : '#172238',
    muted: dark ? '#94A3B8' : '#718096',
    border: dark ? '#273449' : '#E5EAF2',
    accent: '#557CF5'
  };

  const closeNotice = () => {
    const success = notice?.success;

    setNotice(null);

    if (success) {
      router.replace('/login');
    }
  };

  const register = async () => {
    if (loading || notice) return;

    const name = username.trim();

    if (!/^[a-zA-Z0-9_]{3,30}$/.test(name)) {
      setNotice({
        success: false,
        message: l.invalidUsername
      });
      return;
    }

    if (password.length < 6) {
      setNotice({
        success: false,
        message: l.invalidPassword
      });
      return;
    }

    if (password !== confirm) {
      setNotice({
        success: false,
        message: l.mismatch
      });
      return;
    }

    try {
      setLoading(true);

      const existingUser = await getUserByUsername(name);

      if (existingUser) {
        setNotice({
          success: false,
          message: l.exists
        });
        return;
      }

      const credentials = await hashPassword(password);

      await createUser(
        name,
        credentials.passwordHash,
        credentials.passwordSalt,
        credentials.hashAlgorithm
      );

      setPassword('');
      setConfirm('');

      setNotice({
        success: true,
        message: l.created
      });

    } catch (error) {
      console.error('Register error:', error);

      const message = String(error).includes(
        'UNIQUE constraint failed'
      )
        ? l.exists
        : l.failed;

      setNotice({
        success: false,
        message
      });

    } finally {
      setLoading(false);
    }
  };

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
        barStyle={dark ? 'light-content' : 'dark-content'}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >

          {/* Back button */}

          <Pressable
            onPress={() => router.replace('/login')}
            disabled={loading}
            style={[
              styles.backButton,
              { backgroundColor: colors.card }
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={23}
              color={colors.text}
            />
          </Pressable>

          {/* Application branding */}

          <View style={styles.brand}>
            <View style={styles.logo}>
              <Ionicons
                name="wallet-outline"
                size={37}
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

          {/* Page title */}

          <Text
            style={[
              styles.title,
              { color: colors.text }
            ]}
          >
            {l.title}
          </Text>

          <Text
            style={[
              styles.subtitle,
              { color: colors.muted }
            ]}
          >
            {l.subtitle}
          </Text>

          {/* Registration form */}

          <View
            style={[
              styles.form,
              { backgroundColor: colors.card }
            ]}
          >

            {/* Username */}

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
                size={20}
                color={colors.muted}
              />

              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                maxLength={30}
                placeholder="username"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  { color: colors.text }
                ]}
              />
            </View>

            <Text
              style={[
                styles.hint,
                { color: colors.muted }
              ]}
            >
              {l.usernameHint}
            </Text>

            {/* Password */}

            <Text
              style={[
                styles.label,
                { color: colors.text }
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
                size={20}
                color={colors.muted}
              />

              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                maxLength={128}
                placeholder="••••••"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  { color: colors.text }
                ]}
              />

              <Pressable
                onPress={() =>
                  setShowPassword(!showPassword)
                }
              >
                <Ionicons
                  name={
                    showPassword
                      ? 'eye-off-outline'
                      : 'eye-outline'
                  }
                  size={21}
                  color={colors.muted}
                />
              </Pressable>
            </View>

            <Text
              style={[
                styles.hint,
                { color: colors.muted }
              ]}
            >
              {l.passwordHint}
            </Text>

            {/* Confirm password */}

            <Text
              style={[
                styles.label,
                { color: colors.text }
              ]}
            >
              {l.confirm}
            </Text>

            <View
              style={[
                styles.inputRow,
                { backgroundColor: colors.input }
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={colors.muted}
              />

              <TextInput
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                maxLength={128}
                placeholder="••••••••••••"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  { color: colors.text }
                ]}
              />
            </View>

            {/* Register button */}

            <Pressable
              onPress={register}
              disabled={loading || notice !== null}
              style={[
                styles.button,
                { opacity: loading ? 0.7 : 1 }
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Ionicons
                  name="person-add-outline"
                  size={21}
                  color="#FFFFFF"
                />
              )}

              <Text style={styles.buttonText}>
                {loading ? l.creating : l.create}
              </Text>
            </Pressable>

          </View>

          {/* Footer */}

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

      {/* Success and error modal */}

      <Modal
        visible={notice !== null}
        transparent
        animationType="fade"
        onRequestClose={closeNotice}
      >
        <View style={styles.overlay}>

          <View
            style={[
              styles.dialog,
              { backgroundColor: colors.card }
            ]}
          >

            <View
              style={[
                styles.dialogIcon,
                {
                  backgroundColor: notice?.success
                    ? '#36BC9120'
                    : '#EF738820'
                }
              ]}
            >
              <Ionicons
                name={
                  notice?.success
                    ? 'checkmark-circle-outline'
                    : 'alert-circle-outline'
                }
                size={48}
                color={
                  notice?.success
                    ? '#36BC91'
                    : '#EF7388'
                }
              />
            </View>

            <Text
              style={[
                styles.dialogTitle,
                { color: colors.text }
              ]}
            >
              {notice?.success ? l.success : l.error}
            </Text>

            <Text
              style={[
                styles.dialogMessage,
                { color: colors.muted }
              ]}
            >
              {notice?.message}
            </Text>

            <Pressable
              onPress={closeNotice}
              style={styles.dialogButton}
            >
              <Text style={styles.buttonText}>
                {notice?.success ? l.signIn : 'OK'}
              </Text>
            </Pressable>

          </View>

        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    flex: 1
  },

  content: {
    paddingHorizontal: 22,
    paddingTop: 55,
    paddingBottom: 40
  },

  backButton: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center'
  },

  brand: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 32
  },

  logo: {
    width: 75,
    height: 75,
    borderRadius: 24,
    backgroundColor: '#557CF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14
  },

  appName: {
    fontSize: 21,
    fontWeight: '800'
  },

  brandSubtitle: {
    fontSize: 12,
    marginTop: 6
  },

  title: {
    fontSize: 25,
    fontWeight: '800',
    marginBottom: 7
  },

  subtitle: {
    fontSize: 13,
    marginBottom: 25
  },

  form: {
    borderRadius: 22,
    padding: 20
  },

  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 55,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 11
  },

  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 12
  },

  hint: {
    fontSize: 11,
    marginTop: 7,
    marginBottom: 22
  },

  button: {
    backgroundColor: '#557CF5',
    minHeight: 55,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 27
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700'
  },

  footer: {
    textAlign: 'center',
    fontSize: 11,
    marginTop: 30
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24
  },

  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    padding: 28,
    alignItems: 'center'
  },

  dialogIcon: {
    width: 85,
    height: 85,
    borderRadius: 43,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20
  },

  dialogTitle: {
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center',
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