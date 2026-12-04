import type { BodyKind } from './body';

/** Real Solar System bodies the Add tool can place (mass in Earth masses). */
export interface RealBodySpec {
  name: string;
  kind: BodyKind;
  earthMasses: number;
  color: number;
  /** Years, for stars (the Sun is 4.6 billion years old). */
  age?: number;
}

export const REAL_SPAWN_BODIES: RealBodySpec[] = [
  { name: 'Sun', kind: 'star', earthMasses: 332946, color: 0xfff1d8, age: 4.6e9 },
  { name: 'Mercury', kind: 'rocky', earthMasses: 0.055, color: 0x9a8f86 },
  { name: 'Venus', kind: 'rocky', earthMasses: 0.815, color: 0xe3c58a },
  { name: 'Earth', kind: 'rocky', earthMasses: 1, color: 0x3f78c8 },
  { name: 'Moon', kind: 'rocky', earthMasses: 0.0123, color: 0xa8a39b },
  { name: 'Mars', kind: 'rocky', earthMasses: 0.107, color: 0xc1440e },
  { name: 'Jupiter', kind: 'gas', earthMasses: 317.8, color: 0xd8b48a },
  { name: 'Saturn', kind: 'gas', earthMasses: 95.2, color: 0xe3d2a8 },
  { name: 'Uranus', kind: 'gas', earthMasses: 14.5, color: 0x9fd6e0 },
  { name: 'Neptune', kind: 'gas', earthMasses: 17.1, color: 0x4b70dd },
  { name: 'Pluto', kind: 'rocky', earthMasses: 0.0022, color: 0xd8b48f },
];

/** A free name for another copy of a real body: "Earth" first, then "Earth 2", "Earth 3"… */
export function freeRealName(name: string, taken: (name: string) => boolean): string {
  let out = name;
  for (let n = 2; taken(out); n++) out = `${name} ${n}`;
  return out;
}
