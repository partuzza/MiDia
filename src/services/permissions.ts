import { Platform } from 'react-native';
import * as Contacts from 'expo-contacts';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { notifyCaregiver } from './caregiver';

const SETUP_KEY = '@mi-dia/setup-complete';

export type PermissionName = 'notifications' | 'location' | 'phoneContacts';
export type PermissionState = Record<PermissionName, boolean>;

export async function requestPermission(name: PermissionName): Promise<boolean> {
  try {
    if (name === 'notifications') {
      return (await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: false,
          allowSound: true,
          allowCriticalAlerts: true,
        },
      })).granted;
    }
    if (name === 'location') return (await Location.requestForegroundPermissionsAsync()).granted;
    // Expo abre las llamadas mediante el marcador del sistema. Contactos es el
    // permiso asistido equivalente; Android/iOS no exponen permiso de llamada directa en Expo.
    if (Platform.OS === 'web') return true;
    return (await Contacts.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function getPermissionState(): Promise<PermissionState> {
  const safe = async (read: () => Promise<{ granted: boolean }>) => {
    try { return (await read()).granted; } catch { return false; }
  };
  return {
    notifications: await safe(Notifications.getPermissionsAsync),
    location: await safe(Location.getForegroundPermissionsAsync),
    phoneContacts: Platform.OS === 'web' ? true : await safe(Contacts.getPermissionsAsync),
  };
}

export async function reportDisabledPermissions(state: PermissionState) {
  await Promise.all(
    (Object.keys(state) as PermissionName[])
      .filter((name) => !state[name])
      .map((name) => notifyCaregiver('permiso desactivado', name)),
  );
}

export async function isSetupComplete() {
  return (await AsyncStorage.getItem(SETUP_KEY)) === 'true';
}

export async function completeSetup() {
  await AsyncStorage.setItem(SETUP_KEY, 'true');
}
