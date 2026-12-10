import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { useTheme } from '../../profile/theme';
import { BloodBanksState } from '../hooks/useBloodBanks';
import { BloodBank, BloodGroup, StockDisplayStatus } from '../types/banks';
import BloodBanksMap from '../maps/BloodBanksMap';
import { mappableBanks } from '../maps/mapModel';
import { bankDirectionsUrl } from '../../requests/utils/directions';
import { filterBanks, formatStockUpdated, getDistinctDistricts, getNewestStockDate, getSelectedBank, getStockStatusLabel } from '../utils/banksFormat';

interface Props { state: BloodBanksState; onBack?: () => void; onNavigateTab?: (tab: DonorTab) => void; onNavigateToProfile?: () => void }
const GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const LEVELS: StockDisplayStatus[] = ['CRITICAL', 'LOW', 'GOOD'];
const levelName = (level: StockDisplayStatus) => ({ CRITICAL: 'Critical', LOW: 'Low', GOOD: 'Normal' })[level];
const levelColor = (level: StockDisplayStatus) => ({ CRITICAL: '#B42332', LOW: '#946200', GOOD: '#23704D' })[level];

export default function BanksScreen({ state, onNavigateTab, onNavigateToProfile }: Props) {
  const { colors } = useTheme();
  const { banks, donorInitials, loading, refreshing, error, refresh, reload } = state;
  const [query, setQuery] = useState(''), [selectedId, setSelectedId] = useState<string | null>(null);
  const [district, setDistrict] = useState<string | null>(null), [group, setGroup] = useState<string | null>(null), [level, setLevel] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false), [pickerQuery, setPickerQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false), [actionError, setActionError] = useState('');
  const [draftDistrict, setDraftDistrict] = useState<string | null>(null), [draftGroup, setDraftGroup] = useState<string | null>(null), [draftLevel, setDraftLevel] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null), mapY = useRef(0), detailsY = useRef(0);
  const districts = useMemo(() => getDistinctDistricts(banks), [banks]);
  const filtered = useMemo(() => filterBanks(banks, { query, district, bloodGroup: group, stockStatus: level, bankId: selectedId }), [banks, query, district, group, level, selectedId]);
  const selected = getSelectedBank(filtered, selectedId);
  const pickerBanks = useMemo(() => filterBanks(banks, { query: pickerQuery }), [banks, pickerQuery]);
  const filterCount = [district, group, level].filter(Boolean).length;
  const newest = selected ? getNewestStockDate(selected.stocks) : null;
  const clearFilters = () => { setQuery(''); setDistrict(null); setGroup(null); setLevel(null); setSelectedId(null); setActionError(''); };
  const chooseBank = (id: string | null, focus: 'details' | 'map' = 'details') => {
    clearFilters(); setSelectedId(id); setPickerOpen(false); setPickerQuery('');
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, (focus === 'map' ? mapY.current : detailsY.current) - 12), animated: true }));
  };
  const viewBank = (bank: BloodBank, map = false) => {
    chooseBank(bank.id, map ? 'map' : 'details');
  };
  const directions = (bank: BloodBank) => {
    const url = bankDirectionsUrl(mappableBanks([bank])[0]);
    if (!url) { setActionError('This bank has not provided a map location. Please call the bank for directions.'); return; }
    setActionError('');
    Linking.openURL(url).catch(() => setActionError('We could not open directions. Please try again or call the bank.'));
  };
  const callBank = (bank: BloodBank) => {
    if (bank.phone) Linking.openURL(`tel:${bank.phone.replace(/[^\d+]/g, '')}`).catch(() => setActionError(`Please dial ${bank.phone} to contact this bank.`));
  };
  const openFilters = () => { setDraftDistrict(district); setDraftGroup(group); setDraftLevel(level); setFiltersOpen(true); };
  const mapLink = (bank: BloodBank) => <Pressable style={s.mapAction} accessibilityRole="button" accessibilityLabel={`View ${bank.name} on map`} onPress={() => viewBank(bank, true)}><Ionicons name="map-outline" size={16} color="#667085" /><Text style={s.muted}>View on map</Text></Pressable>;

  return <SafeAreaView style={[s.page, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
    <View style={s.header}><View style={s.grow}><Text style={s.title}>Blood Banks</Text><Text style={s.subtitle}>Locations and reported blood stock.</Text></View><Pressable style={s.avatar} accessibilityRole="button" accessibilityLabel="Open donor profile" onPress={onNavigateToProfile}><Text style={s.avatarText}>{donorInitials}</Text></Pressable></View>
    <View style={s.controls}>
      <Text style={s.fieldLabel}>Blood bank</Text>
      <Pressable style={s.selector} accessibilityRole="button" accessibilityLabel="Choose blood bank" accessibilityState={{ expanded: pickerOpen }} onPress={() => setPickerOpen(true)}><View style={s.grow}><Text style={s.selectorName}>{selected?.name || (selectedId ? 'Selected bank unavailable' : 'All blood banks')}</Text><Text style={s.selectorNote}>{selected ? `${selected.district || 'District not provided'} district` : `${banks.length} registered ${banks.length === 1 ? 'bank' : 'banks'}`}</Text></View><Ionicons name="chevron-down" size={18} color="#667085" /></Pressable>
      <View style={s.searchRow}><View style={s.searchBox}><Ionicons name="search-outline" size={18} color="#667085" /><TextInput style={s.searchInput} value={query} onChangeText={value => { setSelectedId(null); setQuery(value); setActionError(''); }} placeholder="Search bank, district, address..." accessibilityLabel="Search bank, district or address" placeholderTextColor="#98A2B3" />{query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')}><Ionicons name="close-circle" size={18} color="#667085" /></Pressable> : null}</View><Pressable accessibilityRole="button" accessibilityLabel="Open filters" style={s.filterButton} onPress={openFilters}><Ionicons name="options-outline" size={18} color="#344054" /><Text style={s.secondaryText}>Filters{filterCount ? ` (${filterCount})` : ''}</Text></Pressable></View>
      {filterCount ? <View style={s.filterSummary}><Text style={s.muted}>{[district ? `${district} district` : null, group, level ? levelName(level as StockDisplayStatus) + ' stock' : null].filter(Boolean).join(' / ')}</Text><Pressable accessibilityRole="button" onPress={clearFilters}><Text style={s.textAction}>Clear filters</Text></Pressable></View> : null}
    </View>
    <ScrollView ref={scroll} style={s.grow} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#C5162E" />}>
      {loading ? <View style={s.empty}><ActivityIndicator color="#C5162E" /><Text style={s.muted}>Loading blood banks...</Text></View> : null}
      {!loading && error ? <View style={s.errorBox}><Text accessibilityRole="alert" style={s.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={reload}><Text style={s.textAction}>Retry</Text></Pressable></View> : null}
      {!loading && (!error || banks.length > 0) ? <>
        <View onLayout={event => { mapY.current = event.nativeEvent.layout.y; }}><View style={s.sectionHeading}><Text style={s.sectionTitle}>Blood bank map</Text><Text style={s.muted}>{mappableBanks(filtered).length} locations</Text></View><View style={s.mapCardContainer}><BloodBanksMap banks={filtered} selectedId={selected?.id || null} onSelect={setSelectedId} /></View></View>
        {actionError ? <Text accessibilityRole="alert" style={s.errorText}>{actionError}</Text> : null}
        <View onLayout={event => { detailsY.current = event.nativeEvent.layout.y; }}>
          {selected ? <View testID="selected-bank-details" style={s.details}>
            <View style={s.detailHeading}><Text style={s.fieldLabel}>Selected bank</Text><Pressable accessibilityRole="button" accessibilityLabel="Show all blood banks" onPress={clearFilters}><Text style={s.textAction}>All blood banks</Text></Pressable></View>
            <Text testID="selected-bank-name" style={s.bankName}>{selected.name}</Text><Text style={s.detailLocation}>{selected.district || 'District not provided'}{selected.distanceKm != null ? ` / ${selected.distanceKm} km away` : ''}</Text>
            <Text style={s.address}>{selected.address || 'Address not provided'}</Text>{selected.department ? <Text style={s.muted}>{selected.department}</Text> : null}{selected.phone ? <Text style={s.contactNumber}>{selected.phone}</Text> : null}
            <View style={s.actions}><Pressable style={s.primaryAction} accessibilityRole="button" accessibilityLabel={`Get directions to ${selected.name}`} onPress={() => directions(selected)}><Ionicons name="navigate-outline" size={16} color="#FFFFFF" /><Text style={s.primaryText}>Directions</Text></Pressable>{selected.phone ? <Pressable style={s.secondaryAction} accessibilityRole="button" accessibilityLabel={`Call ${selected.name} at ${selected.phone}`} onPress={() => callBank(selected)}><Ionicons name="call-outline" size={16} color="#344054" /><Text style={s.secondaryText}>Call bank</Text></Pressable> : <Text style={s.muted}>Phone not provided</Text>}</View>
            {mapLink(selected)}
            <View style={s.stockHeading}><Text style={s.sectionTitle}>Reported blood stock</Text><Text style={s.muted}>{newest ? formatStockUpdated(newest) : 'No update recorded'}</Text></View><Text style={s.stockOwner}>At {selected.name}</Text>
            <View testID="selected-bank-stock" style={s.stockGrid}>{GROUPS.map(bloodGroup => {
              const stock = selected.stocks.find(item => item.bloodGroup === bloodGroup);
              const status = stock ? getStockStatusLabel(stock.status, stock.units) : null;
              return <View key={bloodGroup} testID={`stock-${bloodGroup}`} style={s.stockCell}><View style={s.stockNumbers}><Text style={s.bloodGroup}>{bloodGroup}</Text><Text style={s.stockUnits}>{stock ? `${stock.units} ${stock.units === 1 ? 'unit' : 'units'}` : '—'}</Text></View><Text style={[s.stockStatus, { color: status ? levelColor(status) : '#667085' }]}>{status ? levelName(status) : 'Not reported'}</Text></View>;
            })}</View>
          </View> : <>
            <View style={s.sectionHeading}><Text style={s.sectionTitle}>Blood banks</Text><Text style={s.muted}>{filtered.length} {filtered.length === 1 ? 'bank' : 'banks'}</Text></View>
            {filtered.map(bank => {
              const critical = bank.stocks.filter(stock => getStockStatusLabel(stock.status, stock.units) === 'CRITICAL').length;
              return <View key={bank.id} testID={`bank-record-${bank.id}`} style={s.bankRow}><View style={s.rowMeta}><Text style={s.muted}>{bank.district || 'District not provided'} district</Text>{bank.distanceKm != null ? <Text style={s.muted}>{bank.distanceKm} km away</Text> : null}</View><Text style={s.bankName}>{bank.name}</Text><Text style={s.address}>{bank.address || 'Address not provided'}</Text><View style={s.stockSummary}><Text style={s.muted}>{bank.stocks.length ? `${bank.stocks.length} blood ${bank.stocks.length === 1 ? 'group' : 'groups'} reported` : 'Stock not reported'}</Text>{critical ? <Text style={s.criticalText}>{critical} {critical === 1 ? 'group' : 'groups'} critical</Text> : null}</View><View style={s.rowActions}><Pressable style={s.outlineAction} accessibilityRole="button" accessibilityLabel={`View stock at ${bank.name}`} onPress={() => viewBank(bank)}><Text style={s.textAction}>View stock</Text><Ionicons name="chevron-forward" size={15} color="#C5162E" /></Pressable>{mapLink(bank)}</View></View>;
            })}
            {!filtered.length ? <View style={s.empty}><Ionicons name="search-outline" size={28} color="#98A2B3" /><Text style={s.sectionTitle}>No blood banks found</Text><Text style={s.muted}>Try another search or clear the filters.</Text><Pressable style={s.outlineAction} accessibilityRole="button" onPress={clearFilters}><Text style={s.textAction}>Show all blood banks</Text></Pressable></View> : null}
          </>}
        </View>
      </> : null}
    </ScrollView>
    <DonorBottomNav activeTab="Banks" onSelect={tab => onNavigateTab?.(tab)} />
    <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}><Pressable style={s.backdrop} onPress={() => setPickerOpen(false)}><Pressable style={s.sheet} onPress={event => event.stopPropagation()}>
      <View style={s.sheetHeading}><Text style={s.sheetTitle}>Choose a blood bank</Text><Pressable accessibilityRole="button" accessibilityLabel="Close bank selector" style={s.close} onPress={() => setPickerOpen(false)}><Ionicons name="close" size={22} color="#344054" /></Pressable></View><TextInput style={s.pickerSearch} placeholder="Find a blood bank" accessibilityLabel="Find a blood bank" value={pickerQuery} onChangeText={setPickerQuery} />
      <ScrollView keyboardShouldPersistTaps="handled"><Pressable style={s.pickerOption} accessibilityRole="button" accessibilityLabel="Select all blood banks" onPress={() => chooseBank(null)}><View style={s.grow}><Text style={s.optionTitle}>All blood banks</Text><Text style={s.muted}>{banks.length} registered banks</Text></View>{!selectedId ? <Ionicons name="checkmark" size={20} color="#C5162E" /> : null}</Pressable>
        {pickerBanks.map(bank => <Pressable key={bank.id} style={s.pickerOption} accessibilityRole="button" accessibilityLabel={`Select ${bank.name}`} accessibilityState={{ selected: selectedId === bank.id }} onPress={() => chooseBank(bank.id)}><View style={s.grow}><Text style={s.optionTitle}>{bank.name}</Text><Text style={s.muted}>{[bank.district, bank.address].filter(Boolean).join(' / ')}</Text></View>{selectedId === bank.id ? <Ionicons name="checkmark" size={20} color="#C5162E" /> : null}</Pressable>)}{!pickerBanks.length ? <Text style={s.pickerEmpty}>No matching blood banks.</Text> : null}
      </ScrollView>
    </Pressable></Pressable></Modal>
    <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}><Pressable style={s.backdrop} onPress={() => setFiltersOpen(false)}><Pressable style={s.sheet} onPress={event => event.stopPropagation()}>
      <View style={s.sheetHeading}><Text style={s.sheetTitle}>Filter blood banks</Text><Pressable accessibilityRole="button" accessibilityLabel="Close filters" style={s.close} onPress={() => setFiltersOpen(false)}><Ionicons name="close" size={22} color="#344054" /></Pressable></View>
      <ScrollView><Text style={s.filterLabel}>District</Text><View style={s.chips}>{[null, ...districts].map(value => <Pressable key={value || 'all'} accessibilityRole="button" accessibilityLabel={value ? `District: ${value}` : 'All districts'} accessibilityState={{ selected: draftDistrict === value }} style={[s.chip, draftDistrict === value && s.chipActive]} onPress={() => setDraftDistrict(value)}><Text style={draftDistrict === value ? s.chipTextActive : s.chipText}>{value || 'All districts'}</Text></Pressable>)}</View>
        <Text style={s.filterLabel}>Blood group</Text><View style={s.chips}>{[null, ...GROUPS].map(value => <Pressable key={value || 'all'} accessibilityRole="button" style={[s.chip, draftGroup === value && s.chipActive]} onPress={() => setDraftGroup(value)}><Text style={draftGroup === value ? s.chipTextActive : s.chipText}>{value || 'All groups'}</Text></Pressable>)}</View>
        <Text style={s.filterLabel}>Stock level</Text><View style={s.chips}>{[null, ...LEVELS].map(value => <Pressable key={value || 'all'} accessibilityRole="button" style={[s.chip, draftLevel === value && s.chipActive]} onPress={() => setDraftLevel(value)}><Text style={draftLevel === value ? s.chipTextActive : s.chipText}>{value ? levelName(value) : 'Any level'}</Text></Pressable>)}</View>
      </ScrollView><View style={s.filterActions}><Pressable style={s.secondaryAction} accessibilityRole="button" onPress={() => { clearFilters(); setFiltersOpen(false); }}><Text style={s.secondaryText}>Reset</Text></Pressable><Pressable style={s.primaryAction} accessibilityRole="button" onPress={() => { setDistrict(draftDistrict); setGroup(draftGroup); setLevel(draftLevel); setSelectedId(null); setFiltersOpen(false); }}><Text style={s.primaryText}>Apply filters</Text></Pressable></View>
    </Pressable></Pressable></Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F7F8FA' }, grow: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, flexDirection: 'row', alignItems: 'center', gap: 16 }, title: { fontSize: 24, fontWeight: '700', color: '#182230', letterSpacing: -0.5 }, subtitle: { marginTop: 5, fontSize: 13, color: '#667085', lineHeight: 19 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#C5162E', alignItems: 'center', justifyContent: 'center' }, avatarText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  controls: { paddingHorizontal: 20, paddingBottom: 16, gap: 8, borderBottomWidth: 1, borderBottomColor: '#E8EBEF' }, fieldLabel: { color: '#667085', fontSize: 11, fontWeight: '600', letterSpacing: 0.35 },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D8DEE6', borderRadius: 10, padding: 12, minHeight: 64 }, selectorName: { color: '#182230', fontSize: 14, fontWeight: '600', lineHeight: 20 }, selectorNote: { color: '#667085', fontSize: 12, marginTop: 3 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }, searchBox: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 10, borderWidth: 1, borderColor: '#D8DEE6', borderRadius: 10, backgroundColor: '#FFFFFF' }, searchInput: { flex: 1, minWidth: 0, fontSize: 13, color: '#182230', paddingVertical: 0 },
  filterButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: '#D8DEE6', backgroundColor: '#FFFFFF' }, filterSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  content: { padding: 20, paddingBottom: 28 }, sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }, sectionTitle: { fontSize: 15, fontWeight: '600', color: '#182230' }, muted: { fontSize: 12, color: '#667085', lineHeight: 18 },
  mapCardContainer: { height: 320, borderRadius: 20, overflow: 'hidden', marginBottom: 20, borderWidth: 1, borderColor: '#E2E8F0' },
  details: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E5EB', borderRadius: 12, padding: 16 }, detailHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }, bankName: { fontSize: 17, fontWeight: '600', color: '#182230', lineHeight: 24 }, detailLocation: { fontSize: 12, color: '#667085', lineHeight: 18, marginTop: 5 }, address: { fontSize: 13, color: '#475467', lineHeight: 20, marginTop: 6 }, contactNumber: { color: '#344054', fontSize: 13, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 16 }, primaryAction: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, gap: 7, borderRadius: 8, backgroundColor: '#C5162E' }, primaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' }, secondaryAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, gap: 7, borderRadius: 8, borderWidth: 1, borderColor: '#D8DEE6', backgroundColor: '#FFFFFF' }, secondaryText: { color: '#344054', fontSize: 13, fontWeight: '500' }, textAction: { color: '#C5162E', fontSize: 12, fontWeight: '600' }, mapAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  stockHeading: { borderTopWidth: 1, borderTopColor: '#E8EBEF', paddingTop: 18, marginTop: 6, gap: 5 }, stockOwner: { color: '#667085', fontSize: 12, lineHeight: 18, marginTop: 3, marginBottom: 12 }, stockGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }, stockCell: { width: '48%', paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#EDF0F3' }, stockNumbers: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5 }, bloodGroup: { fontSize: 18, fontWeight: '600', color: '#182230' }, stockUnits: { fontSize: 12, color: '#344054' }, stockStatus: { marginTop: 4, fontSize: 11, fontWeight: '500' },
  bankRow: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E5EB', borderRadius: 12, padding: 16, marginBottom: 12 }, rowMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 7 }, stockSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }, criticalText: { color: '#B42332', fontSize: 12, lineHeight: 18 }, rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 12 }, outlineAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: '#E7C3C9', borderRadius: 8, paddingHorizontal: 13 },
  empty: { paddingVertical: 28, alignItems: 'center', gap: 12 }, errorBox: { padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#F0CED3', borderRadius: 10, gap: 10 }, errorText: { color: '#B42332', fontSize: 13, lineHeight: 20, marginBottom: 12 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#10182866' }, sheet: { maxHeight: '85%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 30 }, sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }, sheetTitle: { color: '#182230', fontSize: 18, fontWeight: '600' }, close: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }, pickerSearch: { height: 44, borderWidth: 1, borderColor: '#D8DEE6', borderRadius: 8, paddingHorizontal: 12, marginBottom: 8, fontSize: 14, color: '#182230' }, pickerOption: { paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#EDF0F3', flexDirection: 'row', alignItems: 'center', gap: 16 }, optionTitle: { color: '#182230', fontSize: 14, fontWeight: '500', lineHeight: 21, marginBottom: 3 }, pickerEmpty: { paddingVertical: 20, color: '#667085' },
  filterLabel: { fontSize: 13, fontWeight: '600', color: '#344054', marginBottom: 10, marginTop: 10 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }, chip: { minHeight: 40, borderWidth: 1, borderColor: '#D8DEE6', borderRadius: 8, paddingHorizontal: 13, justifyContent: 'center' }, chipActive: { borderColor: '#C5162E', backgroundColor: '#FFF3F4' }, chipText: { color: '#475467', fontSize: 13 }, chipTextActive: { color: '#A61C30', fontSize: 13, fontWeight: '600' }, filterActions: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EDF0F3' },
});
