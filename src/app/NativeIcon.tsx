import Svg, { Path } from 'react-native-svg';

const paths = {
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',
  home: 'm2 11 10-8 10 8M5 10v11h14V10m-9 11v-7h4v7',
  people: 'M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  shield: 'm12 2 8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6zM9 11h6m-3-3v6',
  volume: 'M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  heart: 'M12 21 4 13C-2 7 6 1 12 7c6-6 14 0 8 6z',
  phone: 'M4 3h4l2 5-3 2a15 15 0 0 0 7 7l2-3 5 2v4c0 1-1 2-2 2C9 21 3 15 2 5c0-1 1-2 2-2Z',
  coffee: 'M3 8h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zm14 1h2a3 3 0 0 1 0 6h-2M2 22h20M8 2v3m4-3v3',
  walk: 'M5 4c-3 0-4 6-2 9 3 3 6-1 6-4 0-3-2-5-4-5Zm14 4c3 0 4 6 2 9-3 3-6-1-6-4 0-3 2-5 4-5Z',
  food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v19m12 0V3c-3 2-4 6-4 10h4',
  check: 'm4 12 5 5L20 6',
  arrowRight: 'M3 12h17m-7-7 7 7-7 7',
  arrowLeft: 'M21 12H4m7-7-7 7 7 7',
  location: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-8-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 24, color = '#1F3B57', strokeWidth = 2 }: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={paths[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
