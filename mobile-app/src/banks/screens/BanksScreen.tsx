import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { BloodBanksState } from '../hooks/useBloodBanks';
import { BloodBank, BloodGroup, StockDisplayStatus } from '../types/banks';
import BloodBanksMap from '../maps/BloodBanksMap';
import { mappableBanks } from '../maps/mapModel';
import { bankDirectionsUrl } from '../../requests/utils/directions';
import { filterBanks, formatStockUpdated, getDistinctDistricts, getNewestStockDate, getSelectedBank, getStockStatusLabel } from '../utils/banksFormat';

interface Props { state: BloodBanksState; onBack?: () => void; onNavigateTab?: (tab: DonorTab) => void; onNavigateToProfile?: () => void }
const colors = { background: '#F6F7F8', card: '#FFFFFF', border: '#E3E6E8', text: '#20262D', textMuted: '#66717D', primary: '#651B32', primarySoft: '#F6EBEF', danger: '#B52C46' };
const GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const LEVELS: StockDisplayStatus[] = ['CRITICAL', 'LOW', 'GOOD'];
const levelName = (level: StockDisplayStatus) => ({ CRITICAL: 'Critical', LOW: 'Low', GOOD: 'Normal' })[level];
const levelColor = (level: StockDisplayStatus) => ({ CRITICAL: '#B52C46', LOW: '#865715', GOOD: '#206747' })[level];

export default function BanksScreen({ state, onNavigateTab, onNavigateToProfile }: Props) {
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
  const mapLink = (bank: BloodBank) => <Pressable style={s.mapAction} accessibilityRole="button" accessibilityLabel={`View ${bank.name} on map`} onPress={() => viewBank(bank, true)}><Ionicons name="map-outline" size={16} color={colors.textMuted} /><Text style={s.muted}>View on map</Text></Pressable>;

  return <SafeAreaView style={[s.page, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
    <View style={s.header}><View style={s.grow}><Text style={s.title} accessibilityRole="header">Blood Banks</Text><Text style={s.subtitle}>Find institutions and reported blood stock.</Text></View><Pressable style={s.avatar} accessibilityRole="button" accessibilityLabel="Open donor profile" onPress={onNavigateToProfile}><Text style={s.avatarText}>{donorInitials}</Text></Pressable></View>
    <View style={s.controls}>
      <View style={s.searchRow}><View style={s.searchBox}><Ionicons name="search-outline" size={18} color={colors.textMuted} /><TextInput style={s.searchInput} value={query} onChangeText={value => { setSelectedId(null); setQuery(value); setActionError(''); }} placeholder="Search bank, district, address..." accessibilityLabel="Search bank, district or address" placeholderTextColor={colors.textMuted} />{query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" style={s.clearSearch} onPress={() => setQuery('')}><Ionicons name="close-circle" size={18} color={colors.textMuted} /></Pressable> : null}</View><Pressable accessibilityRole="button" accessibilityLabel="Open filters" style={s.filterButton} onPress={openFilters}><Ionicons name="options-outline" size={18} color={colors.primary} /><Text style={s.secondaryText}>Filters{filterCount ? ` (${filterCount})` : ''}</Text></Pressable></View>
      <Pressable style={s.selector} accessibilityRole="button" accessibilityLabel="Choose blood bank" accessibilityState={{ expanded: pickerOpen }} onPress={() => setPickerOpen(true)}><View style={s.grow}><Text style={s.selectorName}>{selected?.name || (selectedId ? 'Selected bank unavailable' : 'All blood banks')}</Text><Text style={s.selectorNote}>{selected ? `${selected.district || 'District not provided'} district` : loading ? 'Loading institutions...' : `${banks.length} registered ${banks.length === 1 ? 'bank' : 'banks'}`}</Text></View><Ionicons name="business-outline" size={18} color={colors.primary} /><Ionicons name="chevron-down" size={18} color={colors.textMuted} /></Pressable>
      {filterCount ? <View style={s.filterSummary}><Text style={s.muted}>{[district ? `${district} district` : null, group, level ? levelName(level as StockDisplayStatus) + ' stock' : null].filter(Boolean).join(' / ')}</Text><Pressable accessibilityRole="button" style={s.textButton} onPress={clearFilters}><Text style={s.textAction}>Clear filters</Text></Pressable></View> : null}
    </View>
    <ScrollView ref={scroll} style={s.grow} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
      {loading ? <View style={s.empty}><ActivityIndicator color={colors.primary} /><Text style={s.muted}>Loading blood banks...</Text></View> : null}
      {!loading && error ? <View style={s.errorBox}><Ionicons name="cloud-offline-outline" size={26} color={colors.primary} /><Text style={s.sectionTitle}>Could not load blood banks</Text><Text accessibilityRole="alert" style={s.errorText}>{error}</Text><Pressable accessibilityRole="button" style={s.retryAction} onPress={reload}><Text style={s.textAction}>Retry</Text></Pressable></View> : null}
      {!loading && (!error || banks.length > 0) ? <>
        <View onLayout={event => { mapY.current = event.nativeEvent.layout.y; }}><View style={s.sectionHeading}><Text style={s.sectionTitle}>Blood bank map</Text><Text style={s.muted}>{mappableBanks(filtered).length} locations</Text></View><View style={s.mapCardContainer}><BloodBanksMap banks={filtered} selectedId={selected?.id || null} onSelect={setSelectedId} /></View></View>
        {actionError ? <Text accessibilityRole="alert" style={s.errorText}>{actionError}</Text> : null}
        <View onLayout={event => { detailsY.current = event.nativeEvent.layout.y; }}>
          {selected ? <View testID="selected-bank-details" style={s.details}>
            <View style={s.detailHeading}><Text style={s.fieldLabel}>Selected bank</Text><Pressable accessibilityRole="button" accessibilityLabel="Show all blood banks" style={s.textButton} onPress={clearFilters}><Text style={s.textAction}>All blood banks</Text></Pressable></View>
            <View style={s.institutionHeading}><View style={s.institutionIcon}><Ionicons name={selected.type === 'hospital' ? 'medical-outline' : 'business-outline'} size={21} color={colors.primary} /></View><View style={s.grow}><Text style={s.institutionType}>{selected.type === 'hospital' ? 'Hospital' : selected.type === 'bloodbank' ? 'Blood bank' : selected.type}</Text><Text testID="selected-bank-name" style={s.bankName}>{selected.name}</Text></View></View><Text style={s.detailLocation}>{selected.district || 'District not provided'}{selected.distanceKm != null ? ` / ${selected.distanceKm} km away` : ''}</Text>
            <Text style={s.address}>{selected.address || 'Address not provided'}</Text>{selected.department ? <Text style={s.muted}>{selected.department}</Text> : null}{selected.phone ? <Text style={s.contactNumber}>{selected.phone}</Text> : null}
            <View style={s.actions}><Pressable style={s.primaryAction} accessibilityRole="button" accessibilityLabel={`Get directions to ${selected.name}`} onPress={() => directions(selected)}><Ionicons name="navigate-outline" size={16} color="#FFFFFF" /><Text style={s.primaryText}>Directions</Text></Pressable>{selected.phone ? <Pressable style={s.secondaryAction} accessibilityRole="button" accessibilityLabel={`Call ${selected.name} at ${selected.phone}`} onPress={() => callBank(selected)}><Ionicons name="call-outline" size={16} color={colors.primary} /><Text style={s.secondaryText}>Call bank</Text></Pressable> : <Text style={s.muted}>Phone not provided</Text>}</View>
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
              return <View key={bank.id} testID={`bank-record-${bank.id}`} style={s.bankRow}><View style={s.rowMeta}><Text style={s.muted}>{bank.district || 'District not provided'} district</Text>{bank.distanceKm != null ? <Text style={s.muted}>{bank.distanceKm} km away</Text> : null}</View><View style={s.institutionHeading}><View style={s.institutionIcon}><Ionicons name={bank.type === 'hospital' ? 'medical-outline' : 'business-outline'} size={20} color={colors.primary} /></View><View style={s.grow}><Text style={s.institutionType}>{bank.type === 'hospital' ? 'Hospital' : bank.type === 'bloodbank' ? 'Blood bank' : bank.type}</Text><Text style={s.bankName}>{bank.name}</Text></View></View><Text style={s.address}>{bank.address || 'Address not provided'}</Text><View style={s.stockSummary}><Text style={s.muted}>{bank.stocks.length ? `${bank.stocks.length} blood ${bank.stocks.length === 1 ? 'group' : 'groups'} reported` : 'Stock not reported'}</Text>{critical ? <Text style={s.criticalText}>{critical} {critical === 1 ? 'group' : 'groups'} critical</Text> : null}</View><View style={s.rowActions}><Pressable style={s.outlineAction} accessibilityRole="button" accessibilityLabel={`View stock at ${bank.name}`} onPress={() => viewBank(bank)}><Text style={s.textAction}>View stock</Text><Ionicons name="chevron-forward" size={15} color={colors.primary} /></Pressable>{mapLink(bank)}</View></View>;
            })}
            {!filtered.length ? <View style={s.empty}><Ionicons name="search-outline" size={28} color={colors.textMuted} /><Text style={s.sectionTitle}>No blood banks found</Text><Text style={s.emptyText}>{banks.length ? 'Try another search or clear the filters.' : 'Institutions will appear here when they are available.'}</Text><Pressable style={s.outlineAction} accessibilityRole="button" onPress={clearFilters}><Text style={s.textAction}>Show all blood banks</Text></Pressable></View> : null}
          </>}
        </View>
      </> : null}
    </ScrollView>
    <DonorBottomNav colors={colors} activeTab="Banks" onSelect={tab => onNavigateTab?.(tab)} />
    <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}><Pressable style={s.backdrop} onPress={() => setPickerOpen(false)}><Pressable style={s.sheet} onPress={event => event.stopPropagation()}>
      <View style={s.sheetHeading}><Text style={s.sheetTitle}>Choose a blood bank</Text><Pressable accessibilityRole="button" accessibilityLabel="Close bank selector" style={s.close} onPress={() => setPickerOpen(false)}><Ionicons name="close" size={22} color={colors.primary} /></Pressable></View><TextInput style={s.pickerSearch} placeholder="Find a blood bank" accessibilityLabel="Find a blood bank" value={pickerQuery} onChangeText={setPickerQuery} />
      <ScrollView keyboardShouldPersistTaps="handled"><Pressable style={s.pickerOption} accessibilityRole="button" accessibilityLabel="Select all blood banks" onPress={() => chooseBank(null)}><View style={s.grow}><Text style={s.optionTitle}>All blood banks</Text><Text style={s.muted}>{banks.length} registered banks</Text></View>{!selectedId ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}</Pressable>
        {pickerBanks.map(bank => <Pressable key={bank.id} style={s.pickerOption} accessibilityRole="button" accessibilityLabel={`Select ${bank.name}`} accessibilityState={{ selected: selectedId === bank.id }} onPress={() => chooseBank(bank.id)}><View style={s.grow}><Text style={s.optionTitle}>{bank.name}</Text><Text style={s.muted}>{[bank.district, bank.address].filter(Boolean).join(' / ')}</Text></View>{selectedId === bank.id ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}</Pressable>)}{!pickerBanks.length ? <Text style={s.pickerEmpty}>No matching blood banks.</Text> : null}
      </ScrollView>
    </Pressable></Pressable></Modal>
    <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}><Pressable style={s.backdrop} onPress={() => setFiltersOpen(false)}><Pressable style={s.sheet} onPress={event => event.stopPropagation()}>
      <View style={s.sheetHeading}><Text style={s.sheetTitle}>Filter blood banks</Text><Pressable accessibilityRole="button" accessibilityLabel="Close filters" style={s.close} onPress={() => setFiltersOpen(false)}><Ionicons name="close" size={22} color={colors.primary} /></Pressable></View>
      <ScrollView><Text style={s.filterLabel}>District</Text><View style={s.chips}>{[null, ...districts].map(value => <Pressable key={value || 'all'} accessibilityRole="button" accessibilityLabel={value ? `District: ${value}` : 'All districts'} accessibilityState={{ selected: draftDistrict === value }} style={[s.chip, draftDistrict === value && s.chipActive]} onPress={() => setDraftDistrict(value)}><Text style={draftDistrict === value ? s.chipTextActive : s.chipText}>{value || 'All districts'}</Text></Pressable>)}</View>
        <Text style={s.filterLabel}>Blood group</Text><View style={s.chips}>{[null, ...GROUPS].map(value => <Pressable key={value || 'all'} accessibilityRole="button" style={[s.chip, draftGroup === value && s.chipActive]} onPress={() => setDraftGroup(value)}><Text style={draftGroup === value ? s.chipTextActive : s.chipText}>{value || 'All groups'}</Text></Pressable>)}</View>
        <Text style={s.filterLabel}>Stock level</Text><View style={s.chips}>{[null, ...LEVELS].map(value => <Pressable key={value || 'all'} accessibilityRole="button" style={[s.chip, draftLevel === value && s.chipActive]} onPress={() => setDraftLevel(value)}><Text style={draftLevel === value ? s.chipTextActive : s.chipText}>{value ? levelName(value) : 'Any level'}</Text></Pressable>)}</View>
      </ScrollView><View style={s.filterActions}><Pressable style={s.secondaryAction} accessibilityRole="button" onPress={() => { clearFilters(); setFiltersOpen(false); }}><Text style={s.secondaryText}>Reset</Text></Pressable><Pressable style={s.primaryAction} accessibilityRole="button" onPress={() => { setDistrict(draftDistrict); setGroup(draftGroup); setLevel(draftLevel); setSelectedId(null); setFiltersOpen(false); }}><Text style={s.primaryText}>Apply filters</Text></Pressable></View>
    </Pressable></Pressable></Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, grow: { flex: 1 },
  header: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 16 },
  title: { fontSize: 25, lineHeight: 33, fontWeight: '600', color: colors.text }, subtitle: { marginTop: 4, fontSize: 13, color: colors.textMuted, lineHeight: 20 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, avatarText: { fontSize: 14, fontWeight: '600', color: colors.card },
  controls: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 18, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border }, fieldLabel: { color: colors.textMuted, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, minHeight: 60 },
  selectorName: { color: colors.text, fontSize: 14, fontWeight: '600', lineHeight: 21 }, selectorNote: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, searchBox: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingLeft: 12, paddingRight: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.card },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, color: colors.text, paddingVertical: 12 }, clearSearch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filterButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  filterSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 20, paddingBottom: 32, flexGrow: 1 },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }, sectionTitle: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.text }, muted: { fontSize: 12, color: colors.textMuted, lineHeight: 19 },
  mapCardContainer: { height: 264, borderRadius: 16, overflow: 'hidden', marginBottom: 28, borderWidth: 1, borderColor: colors.border },
  details: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderTopWidth: 3, borderTopColor: colors.primary, borderRadius: 16, padding: 18 },
  detailHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' },
  institutionHeading: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' }, institutionIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: 12 },
  institutionType: { fontSize: 12, lineHeight: 18, color: colors.textMuted, marginBottom: 3 },
  bankName: { fontSize: 17, fontWeight: '600', color: colors.text, lineHeight: 25 }, detailLocation: { fontSize: 12, color: colors.textMuted, lineHeight: 19, marginTop: 14 }, address: { fontSize: 14, color: colors.textMuted, lineHeight: 22, marginTop: 10 }, contactNumber: { color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 18 }, primaryAction: { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, gap: 7, borderRadius: 10, backgroundColor: colors.primary }, primaryText: { color: colors.card, fontSize: 14, fontWeight: '600' },
  secondaryAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, gap: 7, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }, secondaryText: { color: colors.primary, fontSize: 13, fontWeight: '500' }, textAction: { color: colors.primary, fontSize: 13, lineHeight: 20, fontWeight: '600' }, mapAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  stockHeading: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 22, marginTop: 12, gap: 5 }, stockOwner: { color: colors.textMuted, fontSize: 12, lineHeight: 19, marginTop: 3, marginBottom: 14 },
  stockGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }, stockCell: { width: '48%', paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border }, stockNumbers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 5 }, bloodGroup: { fontSize: 20, lineHeight: 28, fontWeight: '600', color: colors.primary }, stockUnits: { fontSize: 12, color: colors.text }, stockStatus: { marginTop: 4, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  bankRow: { borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 22 }, rowMeta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }, stockSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 }, criticalText: { color: colors.danger, fontSize: 12, lineHeight: 19 }, rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, marginTop: 12 }, outlineAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, paddingHorizontal: 4 },
  empty: { flex: 1, justifyContent: 'center', paddingVertical: 32, alignItems: 'center', gap: 12 }, emptyText: { color: colors.textMuted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  errorBox: { padding: 20, marginBottom: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 12, gap: 12, alignItems: 'flex-start' }, errorText: { color: colors.danger, fontSize: 13, lineHeight: 21, marginBottom: 12 }, retryAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.primarySoft, borderRadius: 8 },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#10182866' }, sheet: { width: '100%', maxWidth: 640, maxHeight: '85%', backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 30 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }, sheetTitle: { color: colors.text, fontSize: 19, lineHeight: 27, fontWeight: '600', flexShrink: 1 }, close: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  pickerSearch: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, marginBottom: 12, fontSize: 14, color: colors.text }, pickerOption: { minHeight: 56, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 16 }, optionTitle: { color: colors.text, fontSize: 15, fontWeight: '500', lineHeight: 22, marginBottom: 3 }, pickerEmpty: { paddingVertical: 24, color: colors.textMuted },
  filterLabel: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 12, marginTop: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }, chip: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' }, chipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft }, chipText: { color: colors.textMuted, fontSize: 13 }, chipTextActive: { color: colors.primary, fontSize: 13, fontWeight: '600' }, filterActions: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border },
});
