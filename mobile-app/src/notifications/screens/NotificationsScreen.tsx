// src/notifications/screens/NotificationsScreen.tsx
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';
import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Modal,
    Pressable,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { ColorPalette } from '../../profile/theme';
import { notificationColors as colors } from '../components/notificationPresentation';
import { FilterChips, GuidelinesModal, LabReportModal, NotificationCard } from '../components';
import { NotificationsState } from '../hooks/useNotifications';
import { USE_MOCK, fetchPrivateHealthMessage, PrivateHealthMessage } from '../services/notificationsService';
import { AppNotification } from '../types/notifications';
import { FILTERS } from '../utils/kindConfig';

interface Props {
    state: NotificationsState;
    onBack?: () => void; // shows a back arrow when provided
    onViewRequest?: (requestId?: string) => void; // opens the Requests screen (owned by another module)
}

function resolveDoctorMessage(message: string, fullName?: string): string {
    const firstName = fullName?.trim().split(/\s+/)[0];
    if (firstName) {
        return message.replace(/\{firstName\}/g, firstName);
    }
    return message.replace(/ ?\{firstName\}/g, '');
}

async function openUrl(url: string | undefined, unavailableMessage: string) {
    if (!url) {
        Alert.alert('Not available yet', unavailableMessage);
        return;
    }
    try {
        await Linking.openURL(url);
    } catch {
        Alert.alert('Could not open the link', 'Please try again later.');
    }
}

export default function NotificationsScreen({ state, onBack, onViewRequest }: Props) {

    const { items, unreadCount, loading, refreshing, error } = state;
    const { user } = useAuth();
    const [markAllBusy, setMarkAllBusy] = useState(false);
    const [actionFeedback, setActionFeedback] = useState('');
    const [actionFailed, setActionFailed] = useState(false);
    const [filter, setFilter] = useState<string>('all');
    const [guidelinesVisible, setGuidelinesVisible] = useState(false);
    const [labReportItem, setLabReportItem] = useState<AppNotification | null>(null);
    const [privateMessage, setPrivateMessage] = useState<PrivateHealthMessage | null>(null);
    const [privateOpen, setPrivateOpen] = useState(false);
    const [privateError, setPrivateError] = useState('');
    const [clearTarget,setClearTarget]=useState<{id:string;title:string}|{throughId:number}|null>(null);
    const [clearError,setClearError]=useState('');
    const confirmClear=async()=>{
        if(!clearTarget || state.clearing)return;
        setClearError('');
        try {
            if('id' in clearTarget)await state.clearOne(clearTarget.id);
            else await state.clearAll(clearTarget.throughId);
            setClearTarget(null);
        } catch(failure) {setClearError(failure instanceof Error?failure.message:'Could not clear notifications. Please try again.');}
    };
    const openNotification = async (item: AppNotification) => {
        if (!item.hasPrivateMessage) { void state.markRead(item.id); return; }
        setPrivateOpen(true); setPrivateMessage(null); setPrivateError('');
        try { setPrivateMessage(await fetchPrivateHealthMessage(item.id)); await state.markRead(item.id); }
        catch (error) { setPrivateError(error instanceof Error ? error.message : 'Please try opening the message again.'); }
    };

    const chips = useMemo(
        () =>
            FILTERS.map((f) => {
                const categoryItems = f.key === 'all' ? items : items.filter((n) => n.category === f.key);
                const unreadInCategory = categoryItems.filter((n) => !n.isRead).length;
                return {
                    key: f.key,
                    label: f.label,
                    count: unreadInCategory > 0 ? unreadInCategory : undefined,
                };
            }),
        [items],
    );

    const visible = useMemo(() => {
        const list = filter === 'all' ? items : items.filter((n) => n.category === filter);
        return list.map((n) => {
            if (n.kind === 'lab_result' && n.labReport?.doctorMessage) {
                return {
                    ...n,
                    labReport: {
                        ...n.labReport,
                        doctorMessage: resolveDoctorMessage(n.labReport.doctorMessage, user?.fullName),
                    },
                };
            }
            return n;
        });
    }, [items, filter, user?.fullName]);

    const handleMarkAll = async () => {
        if (markAllBusy) return;
        setMarkAllBusy(true); setActionFailed(false); setActionFeedback('Updating read status...');
        try {
            await state.markAllRead();
            setActionFeedback('All notifications marked as read.');
        } catch {
            setActionFailed(true); setActionFeedback('Could not mark notifications as read. Please check your connection and try again.');
        } finally { setMarkAllBusy(false); }
    };

    const handleViewRequest = (n: AppNotification) => {
        state.markRead(n.id);
        if (onViewRequest) onViewRequest(n.requestId);
        else Alert.alert('Requests', 'The Requests screen is not connected here yet.');
    };

    const handleShare = async (n: AppNotification) => {
        if (!n.honor) return;
        try {
            await Share.share({
                message: `${n.honor.title} – verified by ${n.honor.verifiedBy}. I'm a BloodLink donor! 🩸`,
            });
        } catch {
            /* user closed the share sheet */
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <View style={styles.topRow}>
                {onBack && (
                    <Pressable onPress={onBack} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back">
                        <Ionicons name="arrow-back" size={22} color={colors.text} />
                    </Pressable>
                )}
                <View style={styles.titleWrap}>
                    <Text style={styles.title} accessibilityRole="header">
                        Notifications
                    </Text>
                    <Text accessibilityLiveRegion="polite" style={styles.inboxSummary}>{(loading || error) && !items.length ? 'Your BloodLink inbox' : unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : 'You are all caught up'}</Text>
                </View>
            </View>
            <View style={styles.inboxActions}>
                <Pressable
                    onPress={handleMarkAll}
                    disabled={unreadCount === 0 || state.clearing || markAllBusy}
                    style={[styles.markAll, (unreadCount === 0 || state.clearing || markAllBusy) && { opacity: 0.4 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Mark all notifications as read"
                >
                    {markAllBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="checkmark-done-outline" size={18} color={colors.primary} />}
                    <Text style={styles.markAllText} maxFontSizeMultiplier={1.2}>Mark all read</Text>
                </Pressable>
                <Pressable onPress={()=>{setClearError('');setClearTarget({throughId:Math.max(...items.map(item=>Number(item.id)))});}}
                    disabled={!items.length || state.clearing} style={[styles.markAll,(!items.length || state.clearing)&&{opacity:0.4}]}
                    accessibilityRole="button" accessibilityLabel="Clear all notifications">
                    <Ionicons name="trash-outline" size={16} color={colors.primary}/><Text style={styles.markAllText}>Clear all</Text>
                </Pressable>
            </View>

            {!!actionFeedback && <Text accessibilityLiveRegion="polite" accessibilityRole={actionFailed ? 'alert' : undefined} style={[styles.actionFeedback, actionFailed && { color: colors.danger }]}>{actionFeedback}</Text>}
            {loading && items.length === 0 ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading notifications" />
                    <Text style={styles.loadingText}>Loading your notifications...</Text>
                </View>
            ) : error && items.length === 0 ? (
                <View style={styles.center}>
                    <Ionicons name="cloud-offline-outline" size={32} color={colors.primary} style={{ marginBottom: 16 }} />
                    <Text style={styles.errorTitle} accessibilityRole="alert">Could not load notifications</Text>
                    <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>{error}</Text>
                    <Pressable style={styles.retry} onPress={state.reload} accessibilityRole="button">
                        <Text style={styles.retryText} maxFontSizeMultiplier={1.2}>Try again</Text>
                    </Pressable>
                </View>
            ) : (
                <>
                    <FilterChips filters={chips} selected={filter} onSelect={setFilter} />
                    <ScrollView
                        contentContainerStyle={styles.content}
                        showsVerticalScrollIndicator={false}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={state.refresh} tintColor={colors.primary} />
                        }
                    >
                        {!!error && <View style={styles.refreshError}><Text accessibilityRole="alert" style={styles.errorText}>{error}</Text><Pressable onPress={state.reload} style={styles.retry} accessibilityRole="button"><Text style={styles.retryText}>Try again</Text></Pressable></View>}
                        {visible.length === 0 ? (
                            <View style={styles.empty}>
                                <View style={styles.emptyIcon}><Ionicons name="notifications-outline" size={30} color={colors.primary} /></View>
                                <Text style={styles.emptyTitle} maxFontSizeMultiplier={1.2}>No notifications here</Text>
                                <Text style={styles.emptyText}>{filter === 'all' ? 'Your inbox is clear. New donation alerts, health messages and updates will appear here.' : 'No updates in this category. You can check your other notifications below.'}</Text>
                                {filter !== 'all' && <Pressable accessibilityRole="button" onPress={() => setFilter('all')} style={styles.emptyAction}><Text style={styles.markAllText}>View all notifications</Text></Pressable>}
                            </View>
                        ) : (
                            visible.map((n) => (
                                <NotificationCard
                                    key={n.id}
                                    notification={n}
                                    clearing={state.clearing}
                                    onClear={item=>{setClearError('');setClearTarget({id:item.id,title:item.title});}}
                                    onPress={openNotification}
                                    onViewRequest={handleViewRequest}
                                    onOpenLabPdf={(item) => {
                                        state.markRead(item.id);
                                        if (item.labReport?.labPdfUrl) {
                                            openUrl(item.labReport.labPdfUrl, '');
                                            return;
                                        }
                                        setLabReportItem(item);
                                    }}
                                    onOpenDoctorNote={(item) => {
                                        state.markRead(item.id);
                                        if (item.labReport?.doctorNoteUrl) {
                                            openUrl(item.labReport.doctorNoteUrl, '');
                                            return;
                                        }
                                        setLabReportItem(item);
                                    }}
                                    onViewGuidelines={(item) => {
                                        state.markRead(item.id);
                                        setGuidelinesVisible(true);
                                    }}
                                    onShareHonor={handleShare}
                                />
                            ))
                        )}
                    </ScrollView>
                </>
            )}

            <Modal visible={clearTarget!==null} transparent animationType="fade" onRequestClose={()=>{if(!state.clearing)setClearTarget(null);}}>
                <View style={styles.confirmOverlay}>
                    <View style={styles.confirmCard} accessibilityViewIsModal>
                        <Text style={styles.confirmTitle} accessibilityRole="header">{clearTarget&&'id' in clearTarget?'Clear this notification?':'Clear all notifications?'}</Text>
                        {clearTarget&&'id' in clearTarget?<Text style={styles.confirmSubject}>{clearTarget.title}</Text>:null}
                        <Text style={styles.confirmBody}>Remove {clearTarget&&'id' in clearTarget?'this notice':'all current notices'} from your inbox. Your active requests and donation history remain available.</Text>
                        {clearError?<Text accessibilityRole="alert" style={styles.clearError}>{clearError}</Text>:null}
                        <View style={styles.confirmActions}>
                            <Pressable accessibilityRole="button" disabled={state.clearing} style={styles.confirmCancel} onPress={()=>setClearTarget(null)}><Text style={{color:colors.text,fontWeight:'600'}}>Cancel</Text></Pressable>
                            <Pressable accessibilityRole="button" accessibilityLabel="Confirm clear notifications" disabled={state.clearing} style={styles.confirmClear} onPress={confirmClear}>
                                {state.clearing?<ActivityIndicator size="small" color={colors.onPrimary}/>:null}<Text style={{color:colors.onPrimary,fontWeight:'600'}}>{state.clearing?'Clearing…':'Clear notifications'}</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
            <Modal visible={privateOpen} transparent animationType="slide" onRequestClose={() => setPrivateOpen(false)}>
                <View style={styles.confirmOverlay}>
                    <View style={[styles.confirmCard, { maxHeight: '85%' }]}>
                        <ScrollView><Text style={{ fontSize: 18, fontWeight: '600', color: colors.text }}>{privateMessage?.subject || 'Private health message'}</Text>
                        {privateError ? <Text accessibilityRole="alert" style={{ color: colors.primary, marginVertical: 16 }}>{privateError}</Text> : privateMessage ? <><Text style={{ color: colors.textMuted, marginVertical: 12 }}>{privateMessage.institution}</Text><Text style={{ color: colors.text, lineHeight: 23 }}>{privateMessage.message}</Text></> : <ActivityIndicator style={{ margin: 20 }} color={colors.primary} />}</ScrollView>
                        <Pressable accessibilityRole="button" onPress={() => { setPrivateOpen(false); setPrivateMessage(null); }} style={{ paddingTop: 20, minHeight: 48 }}><Text style={{ color: colors.primary }}>Close message</Text></Pressable>
                    </View>
                </View>
            </Modal>
            <GuidelinesModal
                visible={guidelinesVisible}
                onClose={() => setGuidelinesVisible(false)}
            />

            <LabReportModal
                visible={labReportItem !== null}
                notification={labReportItem}
                donorName={user?.fullName}
                isMock={USE_MOCK}
                onClose={() => setLabReportItem(null)}
            />
        </SafeAreaView>
    );
}

const createStyles = (c: ColorPalette) =>
    StyleSheet.create({
        safe: { flex: 1, backgroundColor: c.background },
        inboxSummary: { fontSize: 13, lineHeight: 20, color: c.textMuted, marginTop: 4 },
        actionFeedback: { fontSize: 13, lineHeight: 20, color: c.primary, paddingHorizontal: 20, paddingBottom: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
        loadingText: { color: c.textMuted, fontSize: 14, marginTop: 16 },
        refreshError: { padding: 20, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border },
        emptyIcon: { backgroundColor: c.primarySoft, width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
        emptyAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
        inboxActions:{width:'100%',maxWidth:640,alignSelf:'center',flexDirection:'row',justifyContent:'space-between',flexWrap:'wrap',gap:10,paddingHorizontal:20,paddingBottom:14},
        confirmOverlay:{flex:1,justifyContent:'center',alignItems:'center',padding:20,backgroundColor:'#10182880'},
        confirmCard:{width:'100%',maxWidth:420,backgroundColor:c.card,borderRadius:16,padding:24,gap:14},
        confirmTitle:{fontSize:20,fontWeight:'700',color:c.text},
        confirmSubject:{fontSize:14,fontWeight:'600',color:c.text},
        confirmBody:{fontSize:14,lineHeight:21,color:c.textMuted},
        clearError:{fontSize:13,lineHeight:20,color:c.primary},
        confirmActions:{flexDirection:'row',flexWrap:'wrap',gap:12,justifyContent:'flex-end',marginTop:4},
        confirmCancel:{minHeight:44,paddingHorizontal:18,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:c.border,borderRadius:10},
        confirmClear:{minHeight:44,paddingHorizontal:18,flexDirection:'row',gap:8,justifyContent:'center',alignItems:'center',backgroundColor:c.primary,borderRadius:10},
        topRow: {
            flexDirection: 'row',
            alignItems: 'center',
            width: '100%', maxWidth: 640, alignSelf: 'center',
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: 12,
            gap: 8,
        },
        backButton: {
            width: 44,
            height: 44,
            borderRadius: 20,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
        },
        titleWrap: {
            flex: 1,
            justifyContent: 'center',
            minWidth: 0,
        },
        title: {
            ...typography.pageTitle,
            color: c.text,
            flexShrink: 1,
        },
        markAll: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            minHeight: 44,
            paddingVertical: 10,
            paddingHorizontal: 12,
            borderRadius: 10,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            flexShrink: 0,
        },
        markAllText: {
            color: c.primary,
            ...typography.badge,
            fontSize: 12,
            lineHeight: 16,
        },
        content: {
            width: '100%', maxWidth: 600, alignSelf: 'center', flexGrow: 1,
            paddingTop: 0,
            paddingBottom: 40,
        },
        center: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
        },
        errorTitle: {
            fontSize: 18,
            fontWeight: '700',
            color: c.text,
            marginBottom: 6,
        },
        errorText: {
            fontSize: 14,
            color: c.textMuted,
            textAlign: 'center',
            marginBottom: 16,
        },
        retry: {
            backgroundColor: c.primary,
            borderRadius: 12,
            paddingHorizontal: 24,
            paddingVertical: 12,
        },
        retryText: {
            color: c.onPrimary,
            fontWeight: '700',
        },
        empty: {
            alignItems: 'center',
            flex: 1,
            justifyContent: 'center',
            paddingHorizontal: 28,
            paddingVertical: 48,
            gap: 8,
        },
        emptyTitle: {
            fontSize: 16,
            fontWeight: '700',
            color: c.text,
        },
        emptyText: {
            fontSize: 14,
            color: c.textMuted,
            textAlign: 'center',
        },
    });

const styles = createStyles(colors);
