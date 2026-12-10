import AsyncStorage from '@react-native-async-storage/async-storage';

const STATUS_KEY = '@mi-dia/activity-status';
export type ActivityStatus = 'done' | 'pending';
export type DailyStatuses = Record<string, Record<string, ActivityStatus>>;

export function dayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function loadTodayStatuses(): Promise<Record<string, ActivityStatus>> {
  const all = JSON.parse((await AsyncStorage.getItem(STATUS_KEY)) ?? '{}') as DailyStatuses;
  const today = dayKey();
  // El checklist cambia de clave a medianoche. Solo conservamos una semana de historial.
  const recent = Object.fromEntries(Object.entries(all).sort(([a], [b]) => b.localeCompare(a)).slice(0, 7));
  if (Object.keys(recent).length !== Object.keys(all).length) {
    await AsyncStorage.setItem(STATUS_KEY, JSON.stringify(recent));
  }
  return all[today] ?? {};
}

export async function saveActivityStatus(activityId: string, status: ActivityStatus) {
  const all = JSON.parse((await AsyncStorage.getItem(STATUS_KEY)) ?? '{}') as DailyStatuses;
  all[dayKey()] = { ...(all[dayKey()] ?? {}), [activityId]: status };
  await AsyncStorage.setItem(STATUS_KEY, JSON.stringify(all));
}
