export const colors = {
  white: { name: 'Pure White', hex: '#FFFFFF' },
  warmWhite: { name: 'Warm White', hex: '#FFF8F3' },
  warmLightGray: { name: 'Warm Light Gray', hex: '#E8E6DF' },
  midGray: { name: 'Mid Gray', hex: '#D7D2CB' },
  coolGray: { name: 'Cool Gray', hex: '#B1B3B3' },
  darkGray: { name: 'Dark Gray', hex: '#454142' },
  warmGray: { name: 'Warm Gray', hex: '#8C8279' },
  lightBrown: { name: 'Light Brown', hex: '#E1D3C7' },
  brown: { name: 'Brown', hex: '#BF9474' },
  darkBrown: { name: 'Dark Brown', hex: '#5C4738' },
  lightYellow: { name: 'Light Yellow', hex: '#FFE399' },
  yellow: { name: 'Yellow', hex: '#FFB900' },
  darkYellow: { name: 'Dark Yellow', hex: '#7F5A1A' },
  lightOrange: { name: 'Light Orange', hex: '#FFA38B' },
  orange: { name: 'Orange', hex: '#FF5C39' },
  darkOrange: { name: 'Dark Orange', hex: '#73391D' },
  lightRed: { name: 'Light Red', hex: '#FFB3BB' },
  red: { name: 'Red', hex: '#F4364C' },
  darkRed: { name: 'Dark Red', hex: '#73262F' },
  lightMagenta: { name: 'Light Magenta', hex: '#D59ED7' },
  magenta: { name: 'Magenta', hex: '#C03BC4' },
  darkMagenta: { name: 'Dark Magenta', hex: '#702573' },
  lightPurple: { name: 'Light Purple', hex: '#C5B4E3' },
  purple: { name: 'Purple', hex: '#8661C5' },
  darkPurple: { name: 'Dark Purple', hex: '#463668' },
  lightBlue: { name: 'Light Blue', hex: '#8DC8E8' },
  blue: { name: 'Blue', hex: '#0078D4' },
  darkBlue: { name: 'Dark Blue', hex: '#2A446F' },
  lightTeal: { name: 'Light Teal', hex: '#B9DCD2' },
  teal: { name: 'Teal', hex: '#49C5B1' },
  darkTeal: { name: 'Deep Teal', hex: '#225B62' },
  lightGreen: { name: 'Light Green', hex: '#D4EC8E' },
  green: { name: 'Green', hex: '#8DE971' },
  darkGreen: { name: 'Dark Green', hex: '#07641D' },
  blueBlack: { name: 'Blue Black', hex: '#091F2C' },
  brownBlack: { name: 'Brown Black', hex: '#291817' },
} as const;

export type Color = keyof typeof colors;
export type Family = 'Human' | 'Vibrant' | 'Dimensional';
export const families: Family[] = ['Human', 'Vibrant', 'Dimensional'];
export const palettes: Record<Family, readonly Color[]> = {
  Human: [
    'warmWhite', 'warmLightGray', 'midGray', 'warmGray', 'darkGray', 'lightBrown',
    'brown', 'darkBrown', 'lightYellow', 'yellow', 'darkYellow', 'orange',
    'darkOrange', 'darkRed', 'lightBlue', 'darkBlue', 'brownBlack',
  ],
  Vibrant: [
    'white', 'warmLightGray', 'coolGray', 'lightYellow', 'lightOrange', 'orange',
    'lightRed', 'red', 'lightMagenta', 'lightPurple', 'purple', 'lightBlue', 'blue', 'green',
  ],
  Dimensional: [
    'warmWhite', 'warmLightGray', 'warmGray', 'midGray', 'darkGray', 'brownBlack',
    'blueBlack', 'lightPurple', 'purple', 'darkPurple', 'lightBlue', 'blue',
    'darkBlue', 'lightTeal', 'teal', 'darkTeal', 'lightGreen', 'darkGreen',
    'lightMagenta', 'magenta', 'darkMagenta',
  ],
};

export const roleLabels = {
  background: 'Outer background',
  surface: 'Body background',
  text: 'Body text',
  header: 'Header background',
  headerText: 'Header text',
  accent: 'Accent / table header',
  accentText: 'Accent text',
  card: 'Card background',
  cardText: 'Card text',
  link: 'Body links',
  footer: 'Footer background',
  footerText: 'Footer text',
} as const;
export type Role = keyof typeof roleLabels;
export type Theme = { family: Family; roles: Record<Role, Color> };
export const roleNames = Object.keys(roleLabels) as Role[];
export const presets: Record<Family, Theme> = {
  Human: { family: 'Human', roles: {
    background: 'warmLightGray', surface: 'warmWhite', text: 'darkBrown',
    header: 'darkBrown', headerText: 'warmWhite', accent: 'darkOrange',
    accentText: 'warmWhite', card: 'lightBrown', cardText: 'brownBlack',
    link: 'darkRed', footer: 'warmLightGray', footerText: 'darkBrown',
  } },
  Vibrant: { family: 'Vibrant', roles: {
    background: 'warmLightGray', surface: 'white', text: 'blue',
    header: 'blue', headerText: 'white', accent: 'purple', accentText: 'white',
    card: 'white', cardText: 'blue', link: 'blue',
    footer: 'white', footerText: 'blue',
  } },
  Dimensional: { family: 'Dimensional', roles: {
    background: 'midGray', surface: 'warmWhite', text: 'blueBlack',
    header: 'darkPurple', headerText: 'warmWhite', accent: 'darkTeal',
    accentText: 'warmWhite', card: 'lightPurple', cardText: 'darkPurple',
    link: 'darkBlue', footer: 'blueBlack', footerText: 'warmWhite',
  } },
};

// Each pair is validated together when either role changes or a draft is imported.
export const textPairs: readonly (readonly [Role, Role])[] = [
  ['text', 'surface'], ['headerText', 'header'], ['accentText', 'accent'],
  ['cardText', 'card'], ['link', 'surface'], ['footerText', 'footer'],
];

export function contrast(a: Color, b: Color): number {
  const luminance = (key: Color) => {
    const hex = colors[key].hex;
    const channels = [1, 3, 5].map(offset => {
      const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function themeErrors(theme: Theme): string[] {
  return textPairs
    .filter(([fg, bg]) => contrast(theme.roles[fg], theme.roles[bg]) < 4.5)
    .map(([fg, bg]) => `${roleLabels[fg]} on ${roleLabels[bg].toLowerCase()} needs 4.5:1 contrast.`);
}

export function availableColors(theme: Theme, role: Role): readonly Color[] {
  return palettes[theme.family].filter(color =>
    themeErrors({ ...theme, roles: { ...theme.roles, [role]: color } }).length === 0);
}
