export type Contact = {
  id: string;
  name: string;
  role: string;
  note: string;
  photo: 'carmen' | '';
  phone: string;
};

export type RoutineActivity = {
  id: string;
  time: string;
  title: string;
  spokenTitle: string;
  note: string;
  photo: 'breakfast' | 'park' | 'lunch' | '';
  icon: 'coffee' | 'park' | 'food' | 'phone';
  steps?: string[];
};

export const family: Contact[] = [
  { id: 'carmen', name: 'Carmen', role: 'Tu hija', note: 'Viene a comer hoy contigo a las 14:00', photo: 'carmen', phone: '+34600000001' },
  { id: 'carlos', name: 'Carlos', role: 'Tu hijo', note: 'Te llama por teléfono por las tardes', photo: '', phone: '+34600000002' },
  { id: 'ana', name: 'Ana', role: 'Tu nieta', note: 'Le encanta dibujar flores y darte abrazos', photo: '', phone: '+34600000003' },
];

export const routine: RoutineActivity[] = [
  { id: 'breakfast', time: '09:00', title: 'Desayuno y medicación', spokenTitle: 'Es hora del desayuno y la medicación', note: 'Toma la pastilla de la tensión con el vaso de agua', photo: 'breakfast', icon: 'coffee', steps: ['Prepara el desayuno en la mesa.', 'Desayuna con calma.', 'Llena un vaso de agua.', 'Toma la pastilla de la tensión con el vaso de agua.'] },
  { id: 'walk', time: '11:30', title: 'Paseo por el parque', spokenTitle: 'Es hora del paseo', note: 'Paseo de 20 minutos con zapatos cómodos', photo: 'park', icon: 'park' },
  { id: 'lunch', time: '14:00', title: 'Comida con Carmen', spokenTitle: 'Es hora de comer', note: 'Carmen viene a comer contigo.', photo: 'lunch', icon: 'food' },
  { id: 'call-carlos', time: '17:00', title: 'Llamada con Carlos', spokenTitle: 'Es hora de la llamada con Carlos', note: 'Carlos te llama esta tarde.', photo: '', icon: 'phone' },
];

export const appointments = [
  {
    id: 'doctor',
    title: 'Cita con la doctora',
    spokenTitle: 'Recuerda, cita con la doctora',
    dayOffset: 1,
    time: '10:30',
  },
] as const;

export const alertSettings = {
  volume: { routine: 0.65, appointment: 0.8, confirmation: 0.55 },
  minimumImportantVolume: 0.7,
  repeatEveryMinutes: 2,
  maximumRepeats: 3,
  vibration: {
    routine: [0, 220, 180, 220],
    appointment: [0, 650, 240, 650],
  },
} as const;

export const reassurance = 'Tranquila María, estás en casa. Si necesitas ayuda o no sabes qué hacer, pulsa el botón para llamar a tu hija Carmen.';
