// src/notifications/components/FilterChips.tsx
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ColorPalette } from '../../profile/theme';
import { notificationColors as colors } from './notificationPresentation';

export interface FilterChip {
    key: string;
    label: string;
    count?: number;
}

interface Props {
    filters: FilterChip[];
    selected: string;
    onSelect: (key: string) => void;
}

export default function FilterChips({ filters, selected, onSelect }: Props) {


    return (
        <View style={styles.section}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                style={styles.scroll}
            >
                {filters.map((f) => {
                    const active = f.key === selected;
                    return (
                        <Pressable
                            key={f.key}
                            onPress={() => onSelect(f.key)}
                            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.7 }]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            accessibilityLabel={`${f.label}${f.count ? `, ${f.count} unread` : ''}`}
                        >
                            <Text numberOfLines={1} style={[styles.text, active && styles.textActive]} maxFontSizeMultiplier={1.2}>
                                {f.label}
                            </Text>
                            {f.count !== undefined && (
                                <View style={[styles.count, active && styles.countActive]}>
                                    <Text style={[styles.countText, active && styles.countTextActive]} maxFontSizeMultiplier={1.2}>{f.count}</Text>
                                </View>
                            )}
                        </Pressable>
                    );
                })}
            </ScrollView>
        </View>
    );
}

const createStyles = (c: ColorPalette) =>
    StyleSheet.create({
        section: { paddingTop: 4, paddingBottom: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
        scroll: { flexGrow: 0 },
        row: {
            flexDirection: 'row',
            paddingHorizontal: 20,
            paddingBottom: 2,
            gap: 8,
        },
        chip: {
            flexShrink: 0,
            minHeight: 44,
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 12,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 7,
        },
        chipActive: { backgroundColor: c.primary, borderColor: c.primary },
        text: {
            flexShrink: 1,
            fontSize: 13,
            lineHeight: 18,
            fontWeight: '600',
            color: c.text,
            includeFontPadding: false,
        },
        textActive: { color: c.onPrimary },
        count: {
            minWidth: 21,
            height: 21,
            paddingHorizontal: 6,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.primarySoft,
        },
        countActive: { backgroundColor: c.primary },
        countText: { fontSize: 11, lineHeight: 14, fontWeight: '600', color: c.primary },
        countTextActive: { color: c.onPrimary },
    });

const styles = createStyles(colors);
