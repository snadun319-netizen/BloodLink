/** Opt-in UI foundations. Existing theme exports and feature palettes are unchanged. */
export const uiColors = {
  crimson: '#C5162E', burgundy: '#651B32', surface: '#FFFFFF',
  background: '#F6F7F8', text: '#20262D', textSecondary: '#66717D',
  border: '#87929C', divider: '#E3E6E8', soft: '#F6EBEF',
  pressed: '#4D1426', destructivePressed: '#9F1223', transparent: 'transparent',
  overlay: 'rgba(32,38,45,0.48)', shadow: '#20262D',
  success: '#206747', successSoft: '#EDF6F0', warning: '#865715', warningSoft: '#FBF3E6',
  error: '#B52C46', errorSoft: '#FBEFF1', info: '#4E6174', infoSoft: '#EFF3F6',
} as const;

// Deliberately use the platform system typeface; no font download or new dependency.
export const typography = {
  title: { fontSize: 28, lineHeight: 36, fontWeight: '600' },
  section: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 20, fontWeight: '400' },
} as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 } as const;
export const radii = { small: 8, control: 12, panel: 16, sheet: 24, pill: 999 } as const;
export const borders = { regular: 1, focus: 2 } as const;
export const dimensions = { touch: 44, control: 48, multiline: 96, icon: 20, content: 640, dialog: 440 } as const;
export const shadows = {
  none: { elevation: 0, shadowOpacity: 0 },
  dialog: { shadowColor: uiColors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 16, elevation: 4 },
} as const;
export const statusColors = {
  neutral: { foreground: uiColors.textSecondary, background: uiColors.background },
  info: { foreground: uiColors.info, background: uiColors.infoSoft },
  success: { foreground: uiColors.success, background: uiColors.successSoft },
  warning: { foreground: uiColors.warning, background: uiColors.warningSoft },
  error: { foreground: uiColors.error, background: uiColors.errorSoft },
} as const;
export type StatusTone = keyof typeof statusColors;
