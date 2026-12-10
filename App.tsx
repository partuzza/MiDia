import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Image,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { appointments, family, reassurance, routine, type Contact, type RoutineActivity } from './src/app/day';
import { Icon, type IconName } from './src/app/NativeIcon';
import { alertFromNotification, cancelPendingRepeats, rebuildAlarmSchedule, reconcileEscalations, type AlarmAlert } from './src/services/alarms';
import { makeCall } from './src/services/calls';
import { notifyCaregiver } from './src/services/caregiver';
import { shareCurrentLocationInBackground } from './src/services/location';
import { completeSetup, getPermissionState, isSetupComplete, reportDisabledPermissions, requestPermission, type PermissionName, type PermissionState } from './src/services/permissions';
import { playEventFeedback } from './src/services/sounds';
import { speakConfirmation, stopSpeech, toggleSpeech } from './src/services/speech';
import { dayKey, loadTodayStatuses, saveActivityStatus, type ActivityStatus } from './src/services/storage';

const C = { bg: '#F2F8FC', ink: '#1F3B57', secondary: '#4A5B6B', green: '#1B6E3A', orange: '#B45309', red: '#8E3311', white: '#FFFFFF', border: '#D7E4ED', pale: '#E4F1FA' };
const tabItems = [
  { label: 'Mi Día', icon: 'home' as IconName },
  { label: 'Mi Gente', icon: 'people' as IconName },
  { label: 'Ayuda SOS', icon: 'shield' as IconName },
];
const activityIcons: Record<RoutineActivity['icon'], IconName> = { coffee: 'coffee', park: 'walk', food: 'food', phone: 'phone' };
const setupItems: { permission: PermissionName; icon: IconName; title: string; text: string }[] = [
  { permission: 'notifications', icon: 'bell', title: 'Recordatorios', text: 'Permite los avisos de la rutina y de las citas médicas.' },
  { permission: 'location', icon: 'location', title: 'Ubicación para SOS', text: 'Permite compartir la ubicación con Carmen cuando se pide ayuda.' },
  { permission: 'phoneContacts', icon: 'phone', title: 'Llamadas a la familia', text: 'Permite iniciar llamadas a los números familiares guardados.' },
];

function Button({ children, icon, variant = 'green', onPress, disabled, style }: {
  children: string;
  icon?: IconName;
  variant?: 'green' | 'light' | 'emergency';
  onPress: () => void;
  disabled?: boolean;
  style?: object;
}) {
  const foreground = variant === 'green' ? C.white : variant === 'emergency' ? C.red : C.ink;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, styles[variant], disabled && styles.disabled, pressed && styles.pressed, style]}>
      {icon && <Icon name={icon} size={21} color={foreground} />}
      <Text style={[styles.buttonText, { color: foreground }]}>{children}</Text>
    </Pressable>
  );
}

function Photo({ type, icon, label, large = false }: { type: RoutineActivity['photo'] | Contact['photo']; icon: IconName; label: string; large?: boolean }) {
  const offsets = type === 'park' ? { left: '-100%' as const } : type === 'carmen' ? { top: '-100%' as const } : type === 'lunch' ? { top: '-100%' as const, left: '-100%' as const } : {};
  return (
    <View accessibilityLabel={label} accessibilityRole="image" style={[styles.photo, large && styles.photoLarge]}>
      {type ? <Image source={require('./public/mi-dia.webp')} resizeMode="cover" style={[styles.sprite, offsets]} /> : <Icon name={icon} size={76} color="#426987" strokeWidth={1.35} />}
    </View>
  );
}

function Setup({ onFinished }: { onFinished: (permissions: PermissionState) => void }) {
  const [index, setIndex] = useState(0);
  const item = setupItems[index]!;
  async function next(allow: boolean) {
    if (allow) await requestPermission(item.permission);
    if (index < setupItems.length - 1) setIndex(index + 1);
    else {
      await completeSetup();
      onFinished(await getPermissionState());
    }
  }
  return (
    <SafeAreaView style={styles.setup}>
      <View style={styles.setupCard}>
        <View style={styles.pictogram}><Icon name={item.icon} size={74} color={C.ink} strokeWidth={1.5} /></View>
        <Text style={styles.eyebrow}>PREPARACIÓN {index + 1} DE {setupItems.length}</Text>
        <Text style={styles.setupTitle}>{item.title}</Text>
        <Text style={styles.setupText}>{item.text}</Text>
        <Button onPress={() => { void next(true); }}>Permitir</Button>
        <Button variant="light" onPress={() => { void next(false); }}>Más tarde</Button>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [permissions, setPermissions] = useState<PermissionState>({ notifications: false, location: false, phoneContacts: false });
  const [tab, setTab] = useState(0);
  const [step, setStep] = useState<number | null>(null);
  const [now, setNow] = useState(new Date());
  const [statuses, setStatuses] = useState<Record<string, ActivityStatus>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [alarm, setAlarm] = useState<AlarmAlert | null>(null);
  const [callTarget, setCallTarget] = useState<Contact | null>(null);
  const [callFailed, setCallFailed] = useState<Contact | null>(null);
  const currentDay = useRef(dayKey());
  const inAppFired = useRef(new Set<string>());
  const appointmentDates = useRef(appointments.map((appointment) => {
    const date = new Date();
    date.setDate(date.getDate() + appointment.dayOffset);
    const [hours = 0, minutes = 0] = appointment.time.split(':').map(Number);
    date.setHours(hours, minutes, 0, 0);
    return { appointment, date };
  }));
  const task = routine[0]!;
  const steps = task.steps!;
  const carmen = family[0]!;
  const date = now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = date[0]!.toUpperCase() + date.slice(1);
  const time = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const active = routine.reduce((last, item, index) => item.time <= time ? index : last, 0);

  const refreshPermissions = useCallback(async (report = false) => {
    const state = await getPermissionState();
    setPermissions(state);
    if (report) await reportDisabledPermissions(state);
    return state;
  }, []);

  useEffect(() => {
    void (async () => {
      const [setupDone, saved, state] = await Promise.all([isSetupComplete(), loadTodayStatuses(), getPermissionState()]);
      setStatuses(saved);
      setPermissions(state);
      setNeedsSetup(!setupDone);
      setReady(true);
      if (setupDone) {
        await reportDisabledPermissions(state);
        await rebuildAlarmSchedule(saved);
        await reconcileEscalations();
      }
      const response = await Notifications.getLastNotificationResponseAsync().catch(() => null);
      const openedAlert = response ? alertFromNotification(response.notification) : null;
      if (openedAlert) setAlarm(openedAlert);
    })();
  }, []);

  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener((notification) => {
      const next = alertFromNotification(notification);
      if (!next) return;
      setAlarm(next);
      void playEventFeedback(next.kind);
      speakConfirmation(next.spokenTitle);
    });
    const opened = Notifications.addNotificationResponseReceivedListener((response) => {
      const next = alertFromNotification(response.notification);
      if (!next) return;
      setAlarm(next);
      void playEventFeedback(next.kind);
      speakConfirmation(next.spokenTitle);
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setCallTarget(null);
        void refreshPermissions();
        void reconcileEscalations();
      }
    });
    return () => { received.remove(); opened.remove(); appState.remove(); };
  }, [refreshPermissions]);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = new Date();
      setNow(next);
      if (dayKey(next) !== currentDay.current) {
        currentDay.current = dayKey(next);
        void loadTodayStatuses().then((saved) => {
          setStatuses(saved);
          void rebuildAlarmSchedule(saved);
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (permissions.notifications) return;
    const fallbackEvents: { at: Date; alert: Omit<AlarmAlert, 'repetition'> }[] = routine.map((activity) => {
      const at = new Date(now);
      const [hours = 0, minutes = 0] = activity.time.split(':').map(Number);
      at.setHours(hours, minutes, 0, 0);
      return { at, alert: { alertId: `in-app-routine-${activity.id}`, activityId: activity.id, kind: 'routine', title: activity.title, spokenTitle: activity.spokenTitle, time: activity.time } };
    });
    for (const { appointment, date: appointmentDate } of appointmentDates.current) {
      const previousDay = new Date(appointmentDate);
      previousDay.setDate(previousDay.getDate() - 1);
      previousDay.setHours(18, 0, 0, 0);
      fallbackEvents.push({
        at: previousDay,
        alert: { alertId: `in-app-appointment-${appointment.id}-day-before`, activityId: appointment.id, kind: 'appointment', title: appointment.title, spokenTitle: appointment.spokenTitle, time: appointment.time },
      });
      fallbackEvents.push({
        at: new Date(appointmentDate.getTime() - 30 * 60_000),
        alert: { alertId: `in-app-appointment-${appointment.id}-half-hour`, activityId: appointment.id, kind: 'appointment', title: appointment.title, spokenTitle: appointment.spokenTitle, time: appointment.time },
      });
    }
    for (const event of fallbackEvents) {
      if (statuses[event.alert.activityId]) continue;
      const elapsedMinutes = Math.floor((now.getTime() - event.at.getTime()) / 60_000);
      if ([0, 2, 4, 6].includes(elapsedMinutes)) {
        const repetition = elapsedMinutes / 2;
        const key = `${dayKey(now)}-${event.alert.alertId}-${repetition}`;
        if (!inAppFired.current.has(key)) {
          inAppFired.current.add(key);
          const next = { ...event.alert, repetition };
          if (!alarm) setAlarm(next);
          void playEventFeedback(next.kind);
          speakConfirmation(next.spokenTitle);
        }
      }
      if (elapsedMinutes >= 8 && elapsedMinutes < 9) {
        const escalationKey = `${dayKey(now)}-${event.alert.alertId}-escalated`;
        if (!inAppFired.current.has(escalationKey)) {
          inAppFired.current.add(escalationKey);
          void notifyCaregiver('recordatorio sin respuesta', event.alert);
        }
      }
    }
  }, [alarm, now, permissions.notifications, statuses]);

  const visibleSpeech = useMemo(() => {
    if (step !== null) return `${task.title}. Paso ${step + 1} de ${steps.length}. ${steps[step]}`;
    if (tab === 1) return `Mi Gente. ${family.map((person) => `${person.name}, ${person.role}. ${person.note}`).join('. ')}`;
    if (tab === 2) return `Ayuda SOS. Estás en casa, María. ${reassurance}. Emergencia médica: llama al ciento doce.`;
    return `¡Hola, María! ${dateLabel}. Son las ${time}. Mis actividades de hoy. ${routine.map((item, index) => `${index === active && !statuses[item.id] ? 'Toca hacer esto ahora. ' : ''}${item.time}. ${item.title}. ${statuses[item.id] === 'done' ? 'Hecha.' : statuses[item.id] === 'pending' ? 'Pendiente.' : item.note}`).join('. ')}`;
  }, [active, dateLabel, statuses, step, steps, tab, task.title, time]);

  function go(nextTab: number, nextStep: number | null = null) {
    void stopSpeech();
    setTab(nextTab);
    setStep(nextStep);
  }

  async function setActivity(id: string, status: ActivityStatus, alertId?: string) {
    await saveActivityStatus(id, status);
    const updated = { ...statuses, [id]: status };
    setStatuses(updated);
    if (alertId) await cancelPendingRepeats(alertId);
    else await cancelPendingRepeats(`routine-${id}`);
    if (status === 'done') await playEventFeedback('confirmation');
    setConfirmId(null);
    setAlarm(null);
    if (step !== null) go(0);
  }

  async function call(contact: Contact, sos = false) {
    setCallTarget(contact);
    if (sos) void shareCurrentLocationInBackground();
    const result = await makeCall(contact, sos);
    if (!result.started) {
      setCallTarget(null);
      setCallFailed(contact);
    }
  }

  if (!ready) return <SafeAreaView style={styles.loading}><Text style={styles.bodyText}>Preparando Mi Día…</Text></SafeAreaView>;
  if (needsSetup) return <Setup onFinished={(state) => { setPermissions(state); setNeedsSetup(false); void rebuildAlarmSchedule(statuses); }} />;

  return (
    <SafeAreaView style={styles.app}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={styles.header}>
        <View style={styles.brand}><View style={styles.brandIcon}><Icon name="sun" color="#96470B" /></View><Text style={styles.brandText}>Mi Día</Text></View>
        <Button variant="light" icon="volume" onPress={() => { void toggleSpeech(visibleSpeech); }}>Escuchar</Button>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {step !== null ? (
          <>
            <View style={styles.intro}><Text style={styles.eyebrow}>PASO A PASO</Text><Text style={styles.h1}>{task.title}</Text><Text style={styles.bodyText}>Paso {step + 1} de {steps.length}</Text></View>
            <View style={styles.card}><Photo type={step === 0 ? 'breakfast' : ''} icon={step === 2 ? 'food' : step === 3 ? 'coffee' : 'coffee'} label={steps[step]!} large /><View style={styles.cardBody}><Text style={styles.h2}>{steps[step]}</Text><View style={styles.actions}><Button variant="light" icon="arrowLeft" onPress={() => go(0, step > 0 ? step - 1 : null)}>Atrás</Button><Button icon={step === steps.length - 1 ? 'check' : 'arrowRight'} onPress={() => step === steps.length - 1 ? setConfirmId(task.id) : go(0, step + 1)}>{step === steps.length - 1 ? 'Hecho' : 'Siguiente'}</Button></View></View></View>
          </>
        ) : tab === 0 ? (
          <>
            <View style={styles.welcome}><View style={styles.flex}><Text style={styles.eyebrow}>TU RUTINA DE HOY</Text><Text style={styles.h1}>¡Hola, María!</Text><Text style={styles.bodyText}>{dateLabel}</Text></View><View style={styles.clock}><Icon name="clock" /><Text style={styles.clockText}>{time}</Text></View></View>
            <Text style={styles.sectionTitle}>Mis actividades de hoy</Text>
            {routine.map((item, index) => {
              const current = active === index && !statuses[item.id];
              const status = statuses[item.id];
              return (
                <View key={item.id} style={[styles.card, current && styles.current]}>
                  {current && <View style={styles.ribbon}><Icon name="sun" size={19} color={C.white} /><Text style={styles.ribbonText}>TOCA HACER ESTO AHORA</Text></View>}
                  <View style={styles.activityRow}><Photo type={item.photo} icon={activityIcons[item.icon]} label={item.title} /><View style={styles.cardBody}><Text style={styles.badge}>{item.time}</Text><View style={styles.titleRow}><Icon name={activityIcons[item.icon]} /><Text style={styles.h2}>{item.title}</Text></View><Text style={styles.bodyText}>{item.note}</Text><View style={styles.actions}>{status ? <Text style={[styles.statusBadge, status === 'done' ? styles.done : styles.pending]}>{status === 'done' ? '✓  Hecha' : '○  Pendiente'}</Text> : <Button icon="check" onPress={() => setConfirmId(item.id)}>Marcar como hecha</Button>}{item.steps && <Button variant="light" onPress={() => go(0, 0)}>Ver pasos  ›</Button>}</View></View></View>
                </View>
              );
            })}
            <View style={styles.appointmentNote}><Icon name="calendar" /><View><Text style={styles.appointmentTitle}>{appointments[0].title}</Text><Text style={styles.bodyText}>Mañana, {appointments[0].time}</Text></View></View>
          </>
        ) : tab === 1 ? (
          <>
            <View style={styles.intro}><Text style={styles.eyebrow}>TU FAMILIA</Text><Text style={styles.h1}>Mi Gente</Text><Text style={styles.bodyText}>Llama a quien tú quieras.</Text></View>
            <View style={styles.familyGrid}>{family.map((person) => <View style={[styles.card, styles.person]} key={person.id}><Photo type={person.photo} icon="person" label={person.name} /><View style={styles.cardBody}><Text style={styles.badge}>{person.role.toUpperCase()}</Text><Text style={styles.h2}>{person.name}</Text><Text style={styles.bodyText}>{person.note}</Text>{permissions.phoneContacts ? <Button icon="phone" onPress={() => { void call(person); }}>{callTarget?.id === person.id ? `LLAMANDO A ${person.name.toUpperCase()}…` : `LLAMAR A ${person.name.toUpperCase()}`}</Button> : <View style={styles.phoneFallback}><Text style={styles.fallbackLabel}>LLAMA A {person.name.toUpperCase()}</Text><Text style={styles.phoneNumber}>{person.phone}</Text></View>}</View></View>)}</View>
          </>
        ) : (
          <>
            <View style={[styles.intro, styles.sosIntro]}><Text style={styles.eyebrow}>AYUDA SOS</Text><Text style={styles.h1}>Estás en casa, María</Text><Text style={styles.bodyText}>{reassurance}</Text>{permissions.location && <View style={styles.locationActive}><Icon name="location" size={16} color={C.green} /><Text style={styles.locationText}>Ubicación activa</Text></View>}</View>
            <View style={styles.card}><View style={styles.activityRow}><Photo type={carmen.photo} icon="person" label={carmen.name} /><View style={styles.cardBody}><Text style={styles.badge}>TU HIJA</Text><Text style={styles.h2}>Carmen</Text>{permissions.phoneContacts ? <Button icon="phone" onPress={() => { void call(carmen, true); }}>{callTarget?.id === carmen.id ? 'LLAMANDO A CARMEN…' : 'LLAMAR A CARMEN AHORA'}</Button> : <View style={styles.phoneFallback}><Text style={styles.fallbackLabel}>LLAMA A CARMEN</Text><Text style={styles.phoneNumber}>{carmen.phone}</Text></View>}</View></View></View>
            <Button variant="emergency" icon="phone" style={styles.emergencyButton} onPress={() => { void call({ ...carmen, id: '112', name: 'emergencias', phone: '112' }); }}>¿Emergencia médica? Llamar al 112</Button>
          </>
        )}
      </ScrollView>

      <View style={styles.nav}>{tabItems.map((item, index) => <Pressable key={item.label} accessibilityRole="tab" accessibilityState={{ selected: tab === index }} onPress={() => go(index)} style={[styles.navItem, tab === index && styles.navSelected]}><Icon name={item.icon} color={tab === index ? C.ink : C.secondary} /><Text style={styles.navText}>{item.label}</Text></Pressable>)}</View>

      <Modal transparent visible={confirmId !== null} animationType="fade" onRequestClose={() => setConfirmId(null)}><View style={styles.modalBackdrop}><View style={styles.dialog}><Text style={styles.h2}>¿Ya has terminado?</Text><Text style={styles.bodyText}>{routine.find((item) => item.id === confirmId)?.title}</Text><View style={styles.actions}><Button variant="light" onPress={() => setConfirmId(null)}>Ahora no</Button><Button icon="check" onPress={() => { if (confirmId) void setActivity(confirmId, 'done'); }}>Hecho</Button></View></View></View></Modal>

      <Modal visible={alarm !== null} animationType="fade"><SafeAreaView style={styles.alarmScreen}>{alarm && <><View style={[styles.alarmPictogram, alarm.kind === 'appointment' && styles.alarmMedical]}><Icon name={alarm.kind === 'appointment' ? 'calendar' : activityIcons[routine.find((item) => item.id === alarm.activityId)?.icon ?? 'coffee']} size={90} color={alarm.kind === 'appointment' ? C.orange : C.green} strokeWidth={1.4} /></View><Text style={styles.alarmLabel}>{alarm.kind === 'appointment' ? 'CITA MÉDICA' : 'ES HORA DE'}</Text><Text style={styles.alarmTitle}>{alarm.title}</Text><Text style={styles.alarmTime}>{alarm.time}</Text><View style={styles.alarmActions}><Button icon="check" style={styles.hugeButton} onPress={() => { void setActivity(alarm.activityId, 'done', alarm.alertId); }}>HECHO</Button><Button variant="light" style={styles.hugeButton} onPress={() => { void setActivity(alarm.activityId, 'pending', alarm.alertId); }}>AHORA NO</Button></View></>}</SafeAreaView></Modal>

      <Modal visible={callFailed !== null} animationType="fade"><SafeAreaView style={styles.errorScreen}><Icon name="phone" size={82} color={C.ink} strokeWidth={1.4} /><Text style={styles.errorTitle}>No he podido llamar. Prueba otra vez</Text>{callFailed && <><Button style={styles.hugeButton} onPress={() => { const target = callFailed; setCallFailed(null); void call(target, target.id === carmen.id && tab === 2); }}>Reintentar</Button><Text style={styles.phoneNumber}>{callFailed.phone}</Text></>}</SafeAreaView></Modal>
    </SafeAreaView>
  );
}

const shadow = Platform.select({ web: { boxShadow: '0 1px 2px rgba(31,59,87,.05)' }, default: { elevation: 1, shadowColor: C.ink, shadowOpacity: 0.05, shadowRadius: 2 } });
const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: C.bg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  header: { minHeight: 74, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#DCE8F1', backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: { width: 41, height: 41, borderRadius: 13, backgroundColor: '#FFF0D3', alignItems: 'center', justifyContent: 'center' },
  brandText: { color: C.ink, fontSize: 25, fontWeight: '900' },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 30, gap: 16 },
  welcome: { backgroundColor: C.pale, borderWidth: 1, borderColor: '#D3E6F4', borderRadius: 24, padding: 27, flexDirection: 'row', alignItems: 'center', gap: 16 },
  intro: { backgroundColor: C.pale, borderWidth: 1, borderColor: '#D3E6F4', borderRadius: 24, padding: 27, gap: 5 },
  sosIntro: { gap: 8 },
  flex: { flex: 1 },
  eyebrow: { color: C.ink, fontSize: 14, fontWeight: '900', letterSpacing: 1.2 },
  h1: { color: C.ink, fontSize: 42, lineHeight: 46, fontWeight: '900', letterSpacing: -1.2, marginVertical: 7 },
  h2: { color: C.ink, fontSize: 24, lineHeight: 29, fontWeight: '900', flexShrink: 1 },
  bodyText: { color: C.secondary, fontSize: 17, lineHeight: 25 },
  clock: { backgroundColor: C.white, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  clockText: { color: C.ink, fontWeight: '900', fontSize: 34, fontVariant: ['tabular-nums'] },
  sectionTitle: { color: C.ink, fontSize: 26, fontWeight: '900', marginTop: 5 },
  card: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 20, overflow: 'hidden', ...shadow },
  current: { borderWidth: 2, borderColor: C.orange },
  ribbon: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: C.orange, paddingHorizontal: 18, paddingVertical: 9 },
  ribbonText: { color: C.white, fontSize: 14, fontWeight: '900', letterSpacing: 0.7 },
  activityRow: { flexDirection: 'row', minHeight: 180 },
  photo: { width: '34%', minHeight: 170, backgroundColor: '#E5F0F8', color: '#426987', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoLarge: { width: '100%', height: 290 },
  sprite: { position: 'absolute', width: '200%', height: '200%', top: 0, left: 0 },
  cardBody: { flex: 1, padding: 18, alignItems: 'flex-start', gap: 8 },
  badge: { color: C.ink, backgroundColor: '#E8F2FB', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, fontSize: 14, fontWeight: '900', overflow: 'hidden' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 7, alignItems: 'center' },
  button: { minHeight: 48, borderRadius: 11, paddingHorizontal: 15, paddingVertical: 9, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, lineHeight: 20, fontWeight: '800', textAlign: 'center' },
  green: { backgroundColor: C.green },
  light: { backgroundColor: C.white, borderColor: '#C4D6E4' },
  emergency: { backgroundColor: C.white, borderColor: '#CE9C85' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.76 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, overflow: 'hidden', fontWeight: '900', fontSize: 16 },
  done: { color: C.green, backgroundColor: '#E4F5E9' },
  pending: { color: C.ink, backgroundColor: '#E8F2FB' },
  appointmentNote: { borderWidth: 1, borderColor: C.border, borderRadius: 14, backgroundColor: C.white, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  appointmentTitle: { color: C.ink, fontSize: 18, fontWeight: '900' },
  familyGrid: { gap: 12 },
  person: { flexDirection: 'row', minHeight: 190 },
  phoneFallback: { width: '100%', borderWidth: 2, borderColor: C.green, borderRadius: 12, padding: 10, alignItems: 'center', gap: 3 },
  fallbackLabel: { color: C.green, fontSize: 14, fontWeight: '900' },
  phoneNumber: { color: C.ink, fontSize: 30, lineHeight: 38, fontWeight: '900', letterSpacing: 1 },
  locationActive: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  locationText: { color: C.green, fontSize: 14, fontWeight: '800' },
  emergencyButton: { minHeight: 58 },
  nav: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.border, paddingHorizontal: 12, paddingTop: 7, paddingBottom: Platform.OS === 'ios' ? 5 : 8, flexDirection: 'row' },
  navItem: { flex: 1, minHeight: 61, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 3 },
  navSelected: { backgroundColor: '#E7F3FC' },
  navText: { color: C.secondary, fontSize: 15, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: '#1F3B5780', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 390, backgroundColor: C.white, borderRadius: 20, padding: 24, gap: 9 },
  alarmScreen: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  alarmPictogram: { width: 170, height: 170, borderRadius: 85, backgroundColor: '#E4F5E9', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  alarmMedical: { backgroundColor: '#FFF0DC' },
  alarmLabel: { color: C.secondary, fontSize: 17, fontWeight: '900', letterSpacing: 1.6 },
  alarmTitle: { color: C.ink, fontSize: 44, lineHeight: 50, fontWeight: '900', textAlign: 'center' },
  alarmTime: { color: C.ink, fontSize: 50, fontWeight: '900', fontVariant: ['tabular-nums'] },
  alarmActions: { width: '100%', maxWidth: 500, gap: 13, marginTop: 15 },
  hugeButton: { width: '100%', minHeight: 70 },
  errorScreen: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 24 },
  errorTitle: { color: C.ink, fontSize: 37, lineHeight: 44, fontWeight: '900', textAlign: 'center', maxWidth: 550 },
  setup: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 20 },
  setupCard: { width: '100%', maxWidth: 480, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 24, padding: 28, gap: 14 },
  pictogram: { width: 145, height: 145, borderRadius: 73, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 8 },
  setupTitle: { color: C.ink, fontSize: 38, lineHeight: 44, fontWeight: '900' },
  setupText: { color: C.secondary, fontSize: 20, lineHeight: 29, marginBottom: 8 },
});
