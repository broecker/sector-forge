// Open Game Content: data from the Cepheus Engine SRD, chapter 12 "Worlds". See OGL.txt.

export type Starport = 'A' | 'B' | 'C' | 'D' | 'E' | 'X'

export const STARPORTS: Record<Starport, string> = {
  A: 'Excellent. Refined fuel, builds starships',
  B: 'Good. Refined fuel, builds non-starships',
  C: 'Routine. Unrefined fuel, reasonable repairs',
  D: 'Poor. Unrefined fuel, no shipyard',
  E: 'Frontier. No fuel, no facilities',
  X: 'None',
}

export const DIAMETER_KM = [800, 1600, 3200, 4800, 6400, 8000, 9600, 11200, 12800, 14400, 16000]
export const GRAVITY = ['negligible', '0.05 g', '0.15 g', '0.25 g', '0.35 g', '0.45 g', '0.7 g', '0.9 g', '1.0 g', '1.25 g', '1.4 g']

export const ATMOSPHERES = [
  'None', 'Trace', 'Very thin, tainted', 'Very thin', 'Thin, tainted', 'Thin', 'Standard', 'Standard, tainted',
  'Dense', 'Dense, tainted', 'Exotic', 'Corrosive', 'Insidious', 'Dense, high', 'Thin, low', 'Unusual',
]
export const ATMOSPHERE_GEAR = [
  'vacc suit', 'vacc suit', 'respirator and filter', 'respirator', 'filter', '', '', 'filter',
  '', 'filter', 'air supply', 'vacc suit', 'vacc suit', '', '', 'varies',
]

export const GOVERNMENTS = [
  'None', 'Company/corporation', 'Participating democracy', 'Self-perpetuating oligarchy', 'Representative democracy',
  'Feudal technocracy', 'Captive government', 'Balkanization', 'Civil service bureaucracy', 'Impersonal bureaucracy',
  'Charismatic dictator', 'Non-charismatic leader', 'Charismatic oligarchy', 'Religious dictatorship',
  'Religious autocracy', 'Totalitarian oligarchy',
]

/** Law level: what each level adds to the banned list. 10 covers 10 and above. */
export const LAWS = [
  'No restrictions', 'Poison gas, explosives, undetectable weapons, WMD', 'Portable energy weapons', 'Heavy weapons',
  'Light assault weapons, submachine guns', 'Personal concealable weapons', 'All firearms but shotguns and stunners',
  'Shotguns', 'All bladed weapons, stunners', 'Any weapon outside the home', 'Any weapon at all',
]

/** Technology level DMs, indexed by UWP digit. */
export const TL_STARPORT: Record<Starport, number> = { A: 6, B: 4, C: 2, D: 0, E: 0, X: -4 }
export const TL_SIZE = [2, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0]
export const TL_ATMOSPHERE = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]
export const TL_HYDRO = [1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]
export const TL_POPULATION = [0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 2]
export const TL_GOVERNMENT = [1, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, -2, -2, 0]

type Digits = { size: number; atmosphere: number; hydro: number; population: number; government: number; law: number; tech: number }
const within = (n: number, lo: number, hi: number) => n >= lo && n <= hi

export const TRADE_CODES: { code: string; name: string; test: (u: Digits) => boolean }[] = [
  { code: 'Ag', name: 'Agricultural', test: u => within(u.atmosphere, 4, 9) && within(u.hydro, 4, 8) && within(u.population, 5, 7) },
  { code: 'As', name: 'Asteroid', test: u => u.size === 0 && u.atmosphere === 0 && u.hydro === 0 },
  { code: 'Ba', name: 'Barren', test: u => u.population === 0 && u.government === 0 && u.law === 0 },
  { code: 'De', name: 'Desert', test: u => u.atmosphere >= 2 && u.hydro === 0 },
  { code: 'Fl', name: 'Fluid oceans', test: u => u.atmosphere >= 10 && u.hydro >= 1 },
  { code: 'Ga', name: 'Garden', test: u => [5, 6, 8].includes(u.atmosphere) && within(u.hydro, 4, 9) && within(u.population, 4, 8) },
  { code: 'Hi', name: 'High population', test: u => u.population >= 9 },
  { code: 'Ht', name: 'High technology', test: u => u.tech >= 12 },
  { code: 'Ic', name: 'Ice-capped', test: u => u.atmosphere <= 1 && u.hydro >= 1 },
  { code: 'In', name: 'Industrial', test: u => [0, 1, 2, 4, 7, 9].includes(u.atmosphere) && u.population >= 9 },
  { code: 'Lo', name: 'Low population', test: u => within(u.population, 1, 3) },
  { code: 'Lt', name: 'Low technology', test: u => u.tech <= 5 },
  { code: 'Na', name: 'Non-agricultural', test: u => u.atmosphere <= 3 && u.hydro <= 3 && u.population >= 6 },
  { code: 'Ni', name: 'Non-industrial', test: u => within(u.population, 4, 6) },
  { code: 'Po', name: 'Poor', test: u => within(u.atmosphere, 2, 5) && u.hydro <= 3 },
  { code: 'Ri', name: 'Rich', test: u => [6, 8].includes(u.atmosphere) && within(u.population, 6, 8) },
  { code: 'Wa', name: 'Water world', test: u => u.hydro === 10 },
  { code: 'Va', name: 'Vacuum', test: u => u.atmosphere === 0 },
]

/** A trade route needs one world from each side of a row. */
export const TRADE_PAIRS: [string[], string[]][] = [
  [['In', 'Ht'], ['As', 'De', 'Ic', 'Ni']],
  [['Hi', 'Ri'], ['Ag', 'Ga', 'Wa']],
]
