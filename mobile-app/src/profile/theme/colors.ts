// src/profile/theme/colors.ts
export interface ColorPalette {
    background: string;
    card: string;
    border: string;
    text: string;
    textMuted: string;
    primary: string;
    primarySoft: string;
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    info: string;
    infoSoft: string;
    dark: string; // dark action button
    onDark: string;
    onPrimary: string;
}

export const lightColors: ColorPalette = {
    background: '#F7F8FC',
    card: '#FFFFFF',
    border: '#EEF0F6',
    text: '#0F172A',
    textMuted: '#64748B',
    primary: '#961426',
    primarySoft: '#FDF2F4',
    success: '#087B52',
    successSoft: '#E6F7F0',
    warning: '#D97706',
    warningSoft: '#FEF3E2',
    danger: '#961426',
    dangerSoft: '#FDF2F4',
    info: '#2563EB',
    infoSoft: '#EAF1FF',
    dark: '#0F172A',
    onDark: '#FFFFFF',
    onPrimary: '#FFFFFF',
};

export const darkColors: ColorPalette = {
    background: '#0B1020',
    card: '#151B2E',
    border: '#232B42',
    text: '#F1F5F9',
    textMuted: '#8B97B0',
    primary: '#961426',
    primarySoft: '#351219',
    success: '#34D399',
    successSoft: '#12332A',
    warning: '#FBBF24',
    warningSoft: '#3A2D12',
    danger: '#961426',
    dangerSoft: '#351219',
    info: '#60A5FA',
    infoSoft: '#17284A',
    dark: '#F1F5F9',
    onDark: '#0F172A',
    onPrimary: '#FFFFFF',
};
