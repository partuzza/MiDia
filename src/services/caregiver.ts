import AsyncStorage from '@react-native-async-storage/async-storage';

const LOG_KEY = '@mi-dia/caregiver-log';

export type CaregiverLogEntry = {
  at: string;
  reason: string;
  activity: unknown;
};

async function append(entry: CaregiverLogEntry) {
  const previous = JSON.parse((await AsyncStorage.getItem(LOG_KEY)) ?? '[]') as CaregiverLogEntry[];
  await AsyncStorage.setItem(LOG_KEY, JSON.stringify([...previous.slice(-99), entry]));
  console.info('[Aviso local al cuidador]', entry);
}

/**
 * PLACEHOLDER: sustituir por una llamada segura al backend o una notificación
 * push al familiar cuando se conecte el servicio de cuidadores.
 */
export async function notifyCaregiver(reason: string, activity: unknown) {
  await append({ at: new Date().toISOString(), reason, activity });
}

/**
 * PLACEHOLDER: sustituir por el envío seguro de ubicación al backend familiar.
 * Nunca bloquea ni condiciona la llamada SOS.
 */
export async function sendLocationToCaregiver(
  coords: { latitude: number; longitude: number },
  link: string,
) {
  await append({ at: new Date().toISOString(), reason: 'ubicación SOS', activity: { coords, link } });
}
