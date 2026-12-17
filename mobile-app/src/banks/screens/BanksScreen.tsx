import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { AppBottomSheet } from '../../components/ui/AppBottomSheet';
import { typography } from '../../theme/tokens';
import { BloodBanksState } from '../hooks/useBloodBanks';
import { BloodBank, BloodGroup, StockDisplayStatus } from '../types/banks';
import BloodBanksMap from '../maps/BloodBanksMap';
import { mappableBanks } from '../maps/mapModel';
import { useDirections } from '../../requests/hooks/useDirections';
import { useLanguage } from '../../i18n';
import { filterBanks, formatStockUpdated, getDistinctDistricts, getNewestStockDate, getSelectedBank, getStockStatusLabel } from '../utils/banksFormat';

interface Props { state: BloodBanksState; onBack?: () => void; onNavigateTab?: (tab: DonorTab) => void; onNavigateToProfile?: () => void }
const colors = { background: '#F6F7F8', card: '#FFFFFF', border: '#E3E6E8', text: '#20262D', textMuted: '#66717D', primary: '#961426', primarySoft: '#FDF2F4', danger: '#961426' };
const GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const LEVELS: StockDisplayStatus[] = ['CRITICAL', 'LOW', 'GOOD'];
const levelColor = (level: StockDisplayStatus) => ({ CRITICAL: '#961426', LOW: '#865715', GOOD: '#206747' })[level];

export default function BanksScreen({ state, onNavigateTab, onNavigateToProfile }: Props) {
  const { language, t, td, tDistrict } = useLanguage();
  const levelName = (level: StockDisplayStatus) =>
    level === 'CRITICAL' ? t('banks.levelCritical') : level === 'LOW' ? t('banks.levelLow') : t('banks.levelNormal');
  const { banks, donorInitials, loading, refreshing, error, refresh, reload } = state;
  const [query, setQuery] = useState(''), [selectedId, setSelectedId] = useState<string | null>(null);
  const [district, setDistrict] = useState<string | null>(null), [group, setGroup] = useState<string | null>(null), [level, setLevel] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false), [pickerQuery, setPickerQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false), [actionError, setActionError] = useState('');
  const [draftDistrict, setDraftDistrict] = useState<string | null>(null), [draftGroup, setDraftGroup] = useState<string | null>(null), [draftLevel, setDraftLevel] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null), mapY = useRef(0), detailsY = useRef(0);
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
  const { locating, directionsError, handleOpenDirections } = useDirections(selected ? mappableBanks([selected])[0] : null);
  const callBank = (bank: BloodBank) => {
    if (bank.phone) Linking.openURL(`tel:${bank.phone.replace(/[^\d+]/g, '')}`).catch(() => setActionError(t('banks.dialError', { phone: bank.phone! })));
  };
  const openFilters = () => { setDraftDistrict(district); setDraftGroup(group); setDraftLevel(level); setFiltersOpen(true); };
  const mapLink = (bank: BloodBank) => <Pressable style={s.mapAction} accessibilityRole="button" accessibilityLabel={t('banks.viewOnMapA11y', { name: bank.name })} onPress={() => viewBank(bank, true)}><Ionicons name="map-outline" size={16} color={colors.textMuted} /><Text style={s.muted}>{t('banks.viewOnMap')}</Text></Pressable>;

  return <SafeAreaView style={[s.page, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
    <View style={s.header}><View style={s.grow}><Text style={s.title} accessibilityRole="header">{t('banks.title')}</Text><Text style={s.subtitle}>{t('banks.subtitle')}</Text></View><Pressable style={s.avatar} accessibilityRole="button" accessibilityLabel={t('banks.openProfileA11y')} onPress={onNavigateToProfile}><Text style={s.avatarText}>{donorInitials}</Text></Pressable></View>
    <View style={s.controls}>
      <View style={s.searchRow}><View style={s.searchBox}><Ionicons name="search-outline" size={18} color={colors.textMuted} /><TextInput style={s.searchInput} value={query} onChangeText={value => { setSelectedId(null); setQuery(value); setActionError(''); }} placeholder={t('banks.searchPlaceholder')} accessibilityLabel={t('banks.searchA11y')} placeholderTextColor={colors.textMuted} />{query ? <Pressable accessibilityRole="button" accessibilityLabel={t('banks.clearSearchA11y')} style={s.clearSearch} onPress={() => setQuery('')}><Ionicons name="close-circle" size={18} color={colors.textMuted} /></Pressable> : null}</View><Pressable accessibilityRole="button" accessibilityLabel={t('banks.openFiltersA11y')} style={s.filterButton} onPress={openFilters}><Ionicons name="options-outline" size={18} color={colors.primary} /><Text style={s.secondaryText}>{t('banks.filtersBtn')}{filterCount ? ` (${filterCount})` : ''}</Text></Pressable></View>
      <Pressable style={s.selector} accessibilityRole="button" accessibilityLabel={t('banks.chooseBankA11y')} accessibilityState={{ expanded: pickerOpen }} onPress={() => setPickerOpen(true)}><View style={s.grow}><Text style={s.selectorName}>{selected?.name || (selectedId ? t('banks.selectedBankUnavailable') : t('banks.allBloodBanks'))}</Text><Text style={s.selectorNote}>{selected ? t('banks.districtSuffix', { district: selected.district ? tDistrict(selected.district) : t('banks.districtNotProvided') }) : loading ? t('banks.loadingInstitutions') : t(banks.length === 1 ? 'banks.registeredBanksOne' : 'banks.registeredBanksOther', { count: banks.length })}</Text></View><Ionicons name="business-outline" size={18} color={colors.primary} /><Ionicons name="chevron-down" size={18} color={colors.textMuted} /></Pressable>
      {filterCount ? <View style={s.filterSummary}><Text style={s.muted}>{[district ? t('banks.districtSuffix', { district: tDistrict(district) }) : null, group, level ? t('banks.stockSuffix', { level: levelName(level as StockDisplayStatus) }) : null].filter(Boolean).join(' / ')}</Text><Pressable accessibilityRole="button" style={s.textButton} onPress={clearFilters}><Text style={s.textAction}>{t('banks.clearFilters')}</Text></Pressable></View> : null}
    </View>
    <ScrollView ref={scroll} style={s.grow} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
      {loading ? <View style={s.empty}><ActivityIndicator color={colors.primary} /><Text style={s.muted}>{t('banks.loadingBanks')}</Text></View> : null}
      {!loading && error ? <View style={s.errorBox}><Ionicons name="cloud-offline-outline" size={26} color={colors.primary} /><Text style={s.sectionTitle}>{t('banks.couldNotLoadTitle')}</Text><Text accessibilityRole="alert" style={s.errorText}>{td(error)}</Text><Pressable accessibilityRole="button" style={s.retryAction} onPress={reload}><Text style={s.textAction}>{t('common.retry')}</Text></Pressable></View> : null}
      {!loading && (!error || banks.length > 0) ? <>
        <View onLayout={event => { mapY.current = event.nativeEvent.layout.y; }}><View style={s.sectionHeading}><Text style={s.sectionTitle}>{t('banks.mapTitle')}</Text><Text style={s.muted}>{t('banks.locationsCount', { count: mappableBanks(filtered).length })}</Text></View><View style={s.mapCardContainer}><BloodBanksMap banks={filtered} selectedId={selected?.id || null} onSelect={setSelectedId} /></View></View>
        {actionError ? <Text accessibilityRole="alert" style={s.errorText}>{actionError}</Text> : null}
        <View onLayout={event => { detailsY.current = event.nativeEvent.layout.y; }}>
          {selected ? <View testID="selected-bank-details" style={s.details}>
            <View style={s.detailHeading}><Text style={s.fieldLabel}>{t('banks.selectedBankLabel')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('banks.showAllBanksA11y')} style={s.textButton} onPress={clearFilters}><Text style={s.textAction}>{t('banks.allBloodBanks')}</Text></Pressable></View>
            <View style={s.institutionHeading}><View style={s.institutionIcon}><Ionicons name={selected.type === 'hospital' ? 'medical-outline' : 'business-outline'} size={21} color={colors.primary} /></View><View style={s.grow}><Text style={s.institutionType}>{selected.type === 'hospital' ? t('banks.typeHospital') : selected.type === 'bloodbank' ? t('banks.typeBloodBank') : selected.type}</Text><Text testID="selected-bank-name" style={s.bankName}>{selected.name}</Text></View></View><Text style={s.detailLocation}>{selected.district ? tDistrict(selected.district) : t('banks.districtNotProvided')}{selected.distanceKm != null ? ` / ${t('banks.kmAway', { km: selected.distanceKm })}` : ''}</Text>
            <Text style={s.address}>{selected.address || t('banks.addressNotProvided')}</Text>{selected.department ? <Text style={s.muted}>{selected.department}</Text> : null}{selected.phone ? <Text style={s.contactNumber}>{selected.phone}</Text> : null}
            <View style={s.actions}><Pressable style={s.primaryAction} accessibilityRole="button" accessibilityLabel={t('banks.getDirectionsA11y', { name: selected.name })} disabled={locating} onPress={handleOpenDirections}><Ionicons name="navigate-outline" size={16} color="#FFFFFF" /><Text style={s.primaryText}>{locating ? t('mission.locating') : t('mission.directions')}</Text></Pressable>{selected.phone ? <Pressable style={s.secondaryAction} accessibilityRole="button" accessibilityLabel={t('banks.callBankA11y', { name: selected.name, phone: selected.phone })} onPress={() => callBank(selected)}><Ionicons name="call-outline" size={16} color={colors.primary} /><Text style={s.secondaryText}>{t('banks.callBank')}</Text></Pressable> : <Text style={s.muted}>{t('banks.phoneNotProvided')}</Text>}</View>
            {directionsError ? <Text accessibilityRole="alert" style={s.errorText}>{directionsError}</Text> : null}
            {mapLink(selected)}
            <View style={s.stockHeading}><Text style={s.sectionTitle}>{t('banks.reportedStockTitle')}</Text><Text style={s.muted}>{newest ? formatStockUpdated(newest, new Date(), language) : t('banks.noUpdateRecorded')}</Text></View><Text style={s.stockOwner}>{t('banks.atInstitution', { name: selected.name })}</Text>
            <View testID="selected-bank-stock" style={s.stockGrid}>{GROUPS.map(bloodGroup => {
              const stock = selected.stocks.find(item => item.bloodGroup === bloodGroup);
              const status = stock ? getStockStatusLabel(stock.status, stock.units) : null;
              return <View key={bloodGroup} testID={`stock-${bloodGroup}`} style={s.stockCell}><View style={s.stockNumbers}><Text style={s.bloodGroup}>{bloodGroup}</Text><Text style={s.stockUnits}>{stock ? t(stock.units === 1 ? 'banks.unitsOne' : 'banks.unitsOther', { count: stock.units }) : '—'}</Text></View><Text style={[s.stockStatus, { color: status ? levelColor(status) : '#667085' }]}>{status ? levelName(status) : t('banks.notReported')}</Text></View>;
            })}</View>
          </View> : <>
            <View style={s.sectionHeading}><Text style={s.sectionTitle}>{t('banks.listHeading')}</Text><Text style={s.muted}>{t(filtered.length === 1 ? 'banks.banksCountOne' : 'banks.banksCountOther', { count: filtered.length })}</Text></View>
            {filtered.map(bank => {
              const critical = bank.stocks.filter(stock => getStockStatusLabel(stock.status, stock.units) === 'CRITICAL').length;
              return <View key={bank.id} testID={`bank-record-${bank.id}`} style={s.bankRow}><View style={s.rowMeta}><Text style={s.muted}>{t('banks.districtSuffix', { district: bank.district ? tDistrict(bank.district) : t('banks.districtNotProvided') })}</Text>{bank.distanceKm != null ? <Text style={s.muted}>{t('banks.kmAway', { km: bank.distanceKm })}</Text> : null}</View><View style={s.institutionHeading}><View style={s.institutionIcon}><Ionicons name={bank.type === 'hospital' ? 'medical-outline' : 'business-outline'} size={20} color={colors.primary} /></View><View style={s.grow}><Text style={s.institutionType}>{bank.type === 'hospital' ? t('banks.typeHospital') : bank.type === 'bloodbank' ? t('banks.typeBloodBank') : bank.type}</Text><Text style={s.bankName}>{bank.name}</Text></View></View><Text style={s.address}>{bank.address || t('banks.addressNotProvided')}</Text><View style={s.stockSummary}><Text style={s.muted}>{bank.stocks.length ? t(bank.stocks.length === 1 ? 'banks.groupsReportedOne' : 'banks.groupsReportedOther', { count: bank.stocks.length }) : t('banks.stockNotReported')}</Text>{critical ? <Text style={s.criticalText}>{t(critical === 1 ? 'banks.groupsCriticalOne' : 'banks.groupsCriticalOther', { count: critical })}</Text> : null}</View><View style={s.rowActions}><Pressable style={s.outlineAction} accessibilityRole="button" accessibilityLabel={t('banks.viewStockA11y', { name: bank.name })} onPress={() => viewBank(bank)}><Text style={s.textAction}>{t('banks.viewStock')}</Text><Ionicons name="chevron-forward" size={15} color={colors.primary} /></Pressable>{mapLink(bank)}</View></View>;
            })}
            {!filtered.length ? <View style={s.empty}><Ionicons name="search-outline" size={28} color={colors.textMuted} /><Text style={s.sectionTitle}>{t('banks.noneFoundTitle')}</Text><Text style={s.emptyText}>{banks.length ? t('banks.noneFoundFiltered') : t('banks.noneFoundEmpty')}</Text><Pressable style={s.outlineAction} accessibilityRole="button" onPress={clearFilters}><Text style={s.textAction}>{t('banks.showAllBtn')}</Text></Pressable></View> : null}
          </>}
        </View>
      </> : null}
    </ScrollView>
    <DonorBottomNav colors={colors} activeTab="Banks" onSelect={tab => onNavigateTab?.(tab)} />
    <AppBottomSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} accessibilityLabel={t('banks.pickerTitle')} maxHeight="82%" sheetStyle={s.sheet}>
      <View style={s.sheetHeading}><Text style={s.sheetTitle} accessibilityRole="header">{t('banks.pickerTitle')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('banks.closePickerA11y')} style={s.close} onPress={() => setPickerOpen(false)}><Ionicons name="close" size={22} color={colors.primary} /></Pressable></View><TextInput style={s.pickerSearch} placeholder={t('banks.findBankPlaceholder')} accessibilityLabel={t('banks.findBankPlaceholder')} value={pickerQuery} onChangeText={setPickerQuery} />
      <ScrollView keyboardShouldPersistTaps="handled"><Pressable style={s.pickerOption} accessibilityRole="button" accessibilityLabel={t('banks.selectAllA11y')} onPress={() => chooseBank(null)}><View style={s.grow}><Text style={s.optionTitle}>{t('banks.allBloodBanks')}</Text><Text style={s.muted}>{t(banks.length === 1 ? 'banks.registeredBanksOne' : 'banks.registeredBanksOther', { count: banks.length })}</Text></View>{!selectedId ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}</Pressable>
        {pickerBanks.map(bank => <Pressable key={bank.id} style={s.pickerOption} accessibilityRole="button" accessibilityLabel={t('banks.selectBankA11y', { name: bank.name })} accessibilityState={{ selected: selectedId === bank.id }} onPress={() => chooseBank(bank.id)}><View style={s.grow}><Text style={s.optionTitle}>{bank.name}</Text><Text style={s.muted}>{[bank.district ? tDistrict(bank.district) : '', bank.address].filter(Boolean).join(' / ')}</Text></View>{selectedId === bank.id ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}</Pressable>)}{!pickerBanks.length ? <Text style={s.pickerEmpty}>{t('banks.noMatchingBanks')}</Text> : null}
      </ScrollView>
    </AppBottomSheet>
    <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} accessibilityLabel={t('banks.filterSheetTitle')} maxHeight="85%" sheetStyle={s.sheet}>
      <View style={s.sheetHeading}><Text style={s.sheetTitle} accessibilityRole="header">{t('banks.filterSheetTitle')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('banks.closeFiltersA11y')} style={s.close} onPress={() => setFiltersOpen(false)}><Ionicons name="close" size={22} color={colors.primary} /></Pressable></View>
      <ScrollView><Text style={s.filterLabel}>{t('banks.filterDistrict')}</Text><View style={s.chips}>{[null, ...districts].map(value => <Pressable key={value || 'all'} accessibilityRole="button" accessibilityLabel={value ? t('banks.districtChipA11y', { district: tDistrict(value) }) : t('banks.allDistricts')} accessibilityState={{ selected: draftDistrict === value }} style={[s.chip, draftDistrict === value && s.chipActive]} onPress={() => setDraftDistrict(value)}><Text style={draftDistrict === value ? s.chipTextActive : s.chipText}>{value ? tDistrict(value) : t('banks.allDistricts')}</Text></Pressable>)}</View>
        <Text style={s.filterLabel}>{t('banks.filterBloodGroup')}</Text><View style={s.chips}>{[null, ...GROUPS].map(value => <Pressable key={value || 'all'} accessibilityRole="button" style={[s.chip, draftGroup === value && s.chipActive]} onPress={() => setDraftGroup(value)}><Text style={draftGroup === value ? s.chipTextActive : s.chipText}>{value || t('banks.allGroups')}</Text></Pressable>)}</View>
        <Text style={s.filterLabel}>{t('banks.filterStockLevel')}</Text><View style={s.chips}>{[null, ...LEVELS].map(value => <Pressable key={value || 'all'} accessibilityRole="button" style={[s.chip, draftLevel === value && s.chipActive]} onPress={() => setDraftLevel(value)}><Text style={draftLevel === value ? s.chipTextActive : s.chipText}>{value ? levelName(value) : t('banks.anyLevel')}</Text></Pressable>)}</View>
      </ScrollView><View style={s.filterActions}><Pressable style={s.secondaryAction} accessibilityRole="button" onPress={() => { clearFilters(); setFiltersOpen(false); }}><Text style={s.secondaryText}>{t('common.reset')}</Text></Pressable><Pressable style={s.primaryAction} accessibilityRole="button" onPress={() => { setDistrict(draftDistrict); setGroup(draftGroup); setLevel(draftLevel); setSelectedId(null); setFiltersOpen(false); }}><Text style={s.primaryText}>{t('banks.applyFilters')}</Text></Pressable></View>
    </AppBottomSheet>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, grow: { flex: 1 },
  header: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 16 },
  title: { ...typography.pageTitle, color: colors.text }, subtitle: { marginTop: 4, ...typography.supporting, color: colors.textMuted },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, avatarText: { ...typography.label, color: colors.card },
  controls: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 18, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border }, fieldLabel: { color: colors.textMuted, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, minHeight: 60 },
  selectorName: { color: colors.text, fontSize: 14, fontWeight: '600', lineHeight: 21 }, selectorNote: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, searchBox: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingLeft: 12, paddingRight: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.card },
  searchInput: { flex: 1, minWidth: 0, ...typography.inputText, color: colors.text, paddingVertical: 12 }, clearSearch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filterButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  filterSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 20, paddingBottom: 32, flexGrow: 1 },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }, sectionTitle: { ...typography.sectionHeading, color: colors.text }, muted: { ...typography.timestamp, color: colors.textMuted },
  mapCardContainer: { height: 264, borderRadius: 16, overflow: 'hidden', marginBottom: 28, borderWidth: 1, borderColor: colors.border },
  details: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderTopWidth: 3, borderTopColor: colors.primary, borderRadius: 16, padding: 18 },
  detailHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' },
  institutionHeading: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' }, institutionIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderRadius: 12 },
  institutionType: { fontSize: 12, lineHeight: 18, color: colors.textMuted, marginBottom: 3 },
  bankName: { fontSize: 17, fontWeight: '600', color: colors.text, lineHeight: 25 }, detailLocation: { fontSize: 12, color: colors.textMuted, lineHeight: 19, marginTop: 14 }, address: { fontSize: 14, color: colors.textMuted, lineHeight: 22, marginTop: 10 }, contactNumber: { color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 18 }, primaryAction: { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, gap: 7, borderRadius: 10, backgroundColor: colors.primary }, primaryText: { color: colors.card, ...typography.button, fontSize: 14 },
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
