
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SESSION_KEY = 'expenses_active_user';

export async function saveSession(userId: number): Promise<void> {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error('Invalid user ID.');
  }

  const value = String(userId);

  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(SESSION_KEY, value);
  } else {
    await SecureStore.setItemAsync(SESSION_KEY, value);
  }
}

export async function getSessionUserId(): Promise<number | null> {
  let value: string | null;

  if (Platform.OS === 'web') {
    value = await AsyncStorage.getItem(SESSION_KEY);
  } else {
    value = await SecureStore.getItemAsync(SESSION_KEY);
  }

  if (!value) return null;

  const userId = Number(value);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    await clearSession();
    return null;
  }

  return userId;
}

export async function clearSession(): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(SESSION_KEY);
  } else {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  }
}
