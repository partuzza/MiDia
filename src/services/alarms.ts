import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { alertSettings, appointments, routine } from '../app/day';
import { notifyCaregiver } from './caregiver';
import type { ActivityStatus } from './storage';

const IDS_KEY = '@mi-dia/alarm-ids';
const ANSWERED_KEY = '@mi-dia/answered-alerts';
const CHANNEL_ROUTINE = 'rutina';
const CHANNEL_APPOINTMENT = 'citas-medicas';

export type AlertKind = 'routine' | 'appointment';
export type AlarmAlert = {
  alertId: string;
  activityId: string;
  kind: AlertKind;
  title: string;
  spokenTitle: string;
  time: string;
  repetition: number;
};

type StoredIds = Record<string, string[]>;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function atTime(date: Date, time: string) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const result = new Date(date);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

function appointmentDate(dayOffset: number, time: string) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  return atTime(date, time);
}

async function createChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ROUTINE, {
    name: 'Rutina diaria',
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'routine.wav',
    vibrationPattern: [...alertSettings.vibration.routine],
    enableVibrate: true,
    audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM },
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_APPOINTMENT, {
    name: 'Citas médicas',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'appointment.wav',
    vibrationPattern: [...alertSettings.vibration.appointment],
    enableVibrate: true,
    audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM },
  });
}

async function schedule(
  alert: Omit<AlarmAlert, 'repetition'>,
  trigger: Notifications.NotificationTriggerInput,
  ids: StoredIds,
) {
  ids[alert.alertId] = [];
  for (let repetition = 0; repetition <= alertSettings.maximumRepeats; repetition += 1) {
    let repeatedTrigger = trigger;
    if (trigger && typeof trigger === 'object' && 'date' in trigger && trigger.date instanceof Date) {
      repeatedTrigger = {
        ...trigger,
        date: new Date(trigger.date.getTime() + repetition * alertSettings.repeatEveryMinutes * 60_000),
      };
    } else if (trigger && typeof trigger === 'object' && 'hour' in trigger && 'minute' in trigger && typeof trigger.hour === 'number' && typeof trigger.minute === 'number') {
      const total = trigger.hour * 60 + trigger.minute + repetition * alertSettings.repeatEveryMinutes;
      repeatedTrigger = { ...trigger, hour: Math.floor(total / 60) % 24, minute: total % 60 };
    }
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: alert.title,
        body: repetition === 0 ? alert.spokenTitle : `Recordatorio: ${alert.title}`,
        sound: alert.kind === 'appointment' ? 'appointment.wav' : 'routine.wav',
        data: { ...alert, repetition },
        interruptionLevel: alert.kind === 'appointment' ? 'timeSensitive' : 'active',
      },
      trigger: repeatedTrigger,
    });
    ids[alert.alertId]?.push(id);
  }
}

export async function rebuildAlarmSchedule(statuses: Record<string, ActivityStatus>) {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return false;
    await createChannels();
    await Notifications.cancelAllScheduledNotificationsAsync();
    const ids: StoredIds = {};

    for (const activity of routine) {
      if (statuses[activity.id]) continue;
      const [hour = 0, minute = 0] = activity.time.split(':').map(Number);
      await schedule(
        {
          alertId: `routine-${activity.id}`,
          activityId: activity.id,
          kind: 'routine',
          title: activity.title,
          spokenTitle: activity.spokenTitle,
          time: activity.time,
        },
        { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
        ids,
      );
    }

    for (const appointment of appointments) {
      const date = appointmentDate(appointment.dayOffset, appointment.time);
      const previousDay = new Date(date);
      previousDay.setDate(previousDay.getDate() - 1);
      previousDay.setHours(18, 0, 0, 0);
      const halfHourBefore = new Date(date.getTime() - 30 * 60_000);
      for (const [suffix, triggerDate] of [['day-before', previousDay], ['half-hour', halfHourBefore]] as const) {
        if (triggerDate <= new Date()) continue;
        await schedule(
          {
            alertId: `appointment-${appointment.id}-${suffix}`,
            activityId: appointment.id,
            kind: 'appointment',
            title: appointment.title,
            spokenTitle: appointment.spokenTitle,
            time: appointment.time,
          },
          { type: Notifications.SchedulableTriggerInputTypes.DATE, date: triggerDate },
          ids,
        );
      }
    }
    await AsyncStorage.setItem(IDS_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export async function cancelPendingRepeats(alertId: string) {
  const ids = JSON.parse((await AsyncStorage.getItem(IDS_KEY)) ?? '{}') as StoredIds;
  await Promise.all((ids[alertId] ?? []).map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  await markAlertAnswered(alertId);
}

async function markAlertAnswered(alertId: string) {
  const answered = JSON.parse((await AsyncStorage.getItem(ANSWERED_KEY)) ?? '[]') as string[];
  await AsyncStorage.setItem(ANSWERED_KEY, JSON.stringify([...new Set([...answered, alertId])].slice(-100)));
}

export function alertFromNotification(notification: Notifications.Notification): AlarmAlert | null {
  const data = notification.request.content.data as Partial<AlarmAlert>;
  if (!data.alertId || !data.activityId || !data.kind || !data.title || !data.time || data.repetition === undefined) return null;
  return data as AlarmAlert;
}

export async function reconcileEscalations() {
  try {
    const [presented, rawAnswered] = await Promise.all([
      Notifications.getPresentedNotificationsAsync(),
      AsyncStorage.getItem(ANSWERED_KEY),
    ]);
    const answered = new Set(JSON.parse(rawAnswered ?? '[]') as string[]);
    for (const notification of presented) {
      const alert = alertFromNotification(notification);
      if (alert && alert.repetition >= alertSettings.maximumRepeats && !answered.has(alert.alertId)) {
        await notifyCaregiver('recordatorio sin respuesta', alert);
        await markAlertAnswered(alert.alertId);
      }
    }
  } catch {
    // La reconciliación se repetirá en el próximo arranque si el SO no permite leerlas.
  }
}
