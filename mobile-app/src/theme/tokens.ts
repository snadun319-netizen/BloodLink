/** Opt-in UI foundations. Unified around Homepage primary red (#961426). */
export const uiColors = {
  crimson: '#961426', burgundy: '#961426', surface: '#FFFFFF',
  background: '#F6F7F8', text: '#20262D', textSecondary: '#66717D',
  border: '#87929C', divider: '#E3E6E8', soft: '#FDF2F4',
  pressed: '#7A101F', destructivePressed: '#7A101F', transparent: 'transparent',
  overlay: 'rgba(32,38,45,0.48)', shadow: '#20262D',
  success: '#206747', successSoft: '#EDF6F0', warning: '#865715', warningSoft: '#FBF3E6',
  error: '#961426', errorSoft: '#FDF2F4', info: '#4E6174', infoSoft: '#EFF3F6',
} as const;

// Deliberately use the platform system typeface (SF Pro on iOS, Roboto on Android, system sans on Web).
export const typography = {
  // Core aliases (preserved for Phase 2/3 components)
  title: { fontSize: 28, lineHeight: 36, fontWeight: '600', letterSpacing: -0.3 },
  section: { fontSize: 20, lineHeight: 28, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 20, fontWeight: '400' },

  // Complete BloodLink typography hierarchy
  display: { fontSize: 32, lineHeight: 40, fontWeight: '700', letterSpacing: -0.4 },
  pageTitle: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.2 },
  sectionHeading: { fontSize: 17, lineHeight: 24, fontWeight: '600', letterSpacing: -0.1 },
  cardTitle: { fontSize: 17, lineHeight: 24, fontWeight: '600', letterSpacing: -0.1 },
  description: { fontSize: 14, lineHeight: 21, fontWeight: '400' },
  inputLabel: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  inputText: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  button: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  navLabel: { fontSize: 11, lineHeight: 14, fontWeight: '500' },
  supporting: { fontSize: 13, lineHeight: 19, fontWeight: '400' },
  timestamp: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  badge: { fontSize: 11, lineHeight: 14, fontWeight: '600', letterSpacing: 0.3 },
  eyebrow: { fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 0.6 },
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
