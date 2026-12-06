import AsyncStorage from '@react-native-async-storage/async-storage';
import { AESEncryptionKey, AESKeySize, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import type { SessionStorage } from './sessionStorage.types';

/**
 * Android/iOS nativo, decisão D4 ("LargeSecureStore").
 *
 * - Uma chave AES-256 aleatória fica no SecureStore (Keystore/Keychain).
 * - A sessão do Supabase (maior que o limite de ~2 KB do SecureStore) é
 *   cifrada com AES-GCM e só o texto CIFRADO vai para o AsyncStorage.
 * - Nenhum token é gravado em texto puro no AsyncStorage.
 */
const KEY_ALIAS = 'mg.session-encryption-key';
const BLOB_PREFIX = 'mg.session.';

let cachedKey: AESEncryptionKey | null = null;

async function getOrCreateKey(): Promise<AESEncryptionKey> {
  if (cachedKey) return cachedKey;
  const stored = await SecureStore.getItemAsync(KEY_ALIAS);
  if (stored) {
    cachedKey = await AESEncryptionKey.import(stored, 'base64');
    return cachedKey;
  }
  const key = await AESEncryptionKey.generate(AESKeySize.AES256);
  await SecureStore.setItemAsync(KEY_ALIAS, await key.encoded('base64'));
  cachedKey = key;
  return key;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const sessionStorage: SessionStorage = {
  async getItem(key) {
    const blob = await AsyncStorage.getItem(BLOB_PREFIX + key);
    if (!blob) return null;
    try {
      const sealed = AESSealedData.fromCombined(blob);
      const plain = await aesDecryptAsync(sealed, await getOrCreateKey());
      return decoder.decode(plain);
    } catch {
      // Blob corrompido ou chave trocada: descarta e exige novo login.
      await AsyncStorage.removeItem(BLOB_PREFIX + key);
      return null;
    }
  },
  async setItem(key, value) {
    const sealed = await aesEncryptAsync(encoder.encode(value), await getOrCreateKey());
    await AsyncStorage.setItem(BLOB_PREFIX + key, await sealed.combined('base64'));
  },
  async removeItem(key) {
    await AsyncStorage.removeItem(BLOB_PREFIX + key);
  },
};
