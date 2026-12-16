import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { typography as t, uiColors as c } from '../../theme/tokens';
import { AppNotification } from '../types/notifications';
import { AlertRequestItem } from '../../requests/types/requests';
import { unavailableReason } from '../../requests/utils/requestProgress';

interface Props {
  notification: AppNotification;
  time: string;
  request?: AlertRequestItem;
  active: boolean;
  feedReady: boolean;
  onPress: () => void;
  onClear: () => void;
  clearing: boolean;
}

export default function NotificationCard({
  notification: n,
  time,
  request,
  active,
  feedReady,
  onPress,
  onClear,
  clearing,
}: Props) {
  const health = n.hasPrivateMessage || n.kind === 'lab_result';
  const linked = !!n.requestId && !health;
  const live = linked && request && !unavailableReason(request) && feedReady ? request : undefined;
  const urgent =
    live && (live.priority === 'Emergency' || live.priority === 'Urgent' || live.isUrgent);
  const advisory = n.kind === 'health_advisory';
  const profile = n.kind === 'profile_synced';
  const donation = n.kind === 'community_impact' && n.title === 'Donation recorded';
  const category = health
    ? 'Private message'
    : linked
      ? active
        ? 'Active mission'
        : urgent
          ? live.priority === 'Emergency'
            ? 'Emergency request'
            : 'Urgent request'
          : 'Blood request'
      : advisory
        ? 'Health advisory'
        : profile
          ? 'Profile'
          : donation
            ? 'Donation'
            : n.honor
              ? 'Achievement'
              : 'Update';
  const icon = health
    ? 'lock-closed-outline'
    : linked
      ? 'water-outline'
      : advisory
        ? 'heart-outline'
        : profile
          ? 'person-outline'
          : donation
            ? 'checkmark-circle-outline'
            : n.honor
              ? 'ribbon-outline'
              : 'notifications-outline';
  const title = health
    ? n.kind === 'lab_result'
      ? 'Screening update'
      : 'Health alert'
    : live
      ? live.unitsNeeded + ' ' + (live.unitsNeeded === 1 ? 'unit' : 'units') + ' requested'
      : n.title;
  const body = health
    ? n.hasPrivateMessage || n.labReport
      ? 'Open to read your confidential update.'
      : 'Details are unavailable.'
    : live
      ? [live.hospitalName, live.department].filter(Boolean).join(' \u00b7 ')
      : linked
        ? active
          ? 'You accepted this request.'
          : feedReady
            ? 'This request is no longer in your available matches.'
            : 'Open the request to check its status.'
        : n.body;
  const action = health
    ? n.hasPrivateMessage
      ? 'View health alert'
      : n.labReport
        ? 'View screening summary'
        : null
    : linked
      ? active
        ? 'View active mission'
        : 'View request'
      : profile
        ? 'View profile'
        : donation
          ? 'View history'
          : n.honor
            ? 'Share achievement'
            : advisory && n.eligibleInDays != null
              ? 'View guidelines'
              : null;
  const tone = urgent ? c.surface : donation ? c.success : linked ? c.crimson : c.info;
  const group = live?.bloodGroup.split(' ')[0];
  return (
    <View style={[s.card, urgent && s.urgent]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={action || (n.isRead ? '' : 'Unread. ') + title}
        accessibilityHint={(n.isRead ? '' : 'Unread. ') + title + '. ' + (body ?? '') + ' ' + time}
        style={({ pressed }) => [s.content, pressed && { opacity: 0.72 }]}
      >
        <View style={s.metadata}>
          {!n.isRead && <View style={[s.dot, urgent && s.white]} />}
          <Text style={[s.category, { color: tone }]}>{category}</Text>
          <Text style={[s.time, urgent && s.light]}>{time}</Text>
        </View>
        <View style={s.main}>
          <View
            style={[
              s.icon,
              donation && s.green,
              linked && s.pink,
              urgent && s.group,
              !!group && !urgent && { width: 56 },
            ]}
          >
            {group ? (
              <Text style={s.blood}>{group}</Text>
            ) : (
              <Ionicons name={icon} size={22} color={tone} />
            )}
          </View>
          <View style={s.copy}>
            <Text style={[s.title, !n.isRead && s.bold, urgent && s.heroTitle]}>{title}</Text>
            {!health && !live && !!n.subtitle && <Text style={s.body}>{n.subtitle}</Text>}
            {!!body && <Text style={[s.body, urgent && s.light]}>{body}</Text>}
            {!health && !!n.honor && (
              <Text style={s.body}>
                {n.honor.title} {'\u00b7'} {n.honor.verifiedBy}
              </Text>
            )}
            {!health && advisory && n.eligibleInDays != null && (
              <Text style={s.body}>Eligible in {n.eligibleInDays} days</Text>
            )}
          </View>
        </View>
        {live && (live.distance || n.location) && (
          <View style={s.distance}>
            <Ionicons name="location-outline" size={16} color={tone} />
            <Text style={[s.place, urgent && s.light]}>
              {[live.distance, n.location].filter(Boolean).join(' \u00b7 ')}
            </Text>
          </View>
        )}
        {!!action && (
          <View style={[s.action, urgent && s.primary, health && s.privateAction]}>
            <Text style={[s.actionText, health && { color: c.info }]}>{action}</Text>
            <Ionicons
              name={urgent ? 'arrow-forward' : 'chevron-forward'}
              size={17}
              color={health ? c.info : c.crimson}
            />
          </View>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          'Clear notification: ' + (health ? 'Confidential health message' : n.title)
        }
        disabled={clearing}
        onPress={onClear}
        style={({ pressed }) => [s.clear, pressed && { opacity: 0.5 }]}
      >
        <Ionicons name="close" size={19} color={urgent ? c.surface : c.textSecondary} />
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.divider },
  urgent: { backgroundColor: c.crimson, borderColor: c.crimson },
  content: { paddingHorizontal: 16, paddingVertical: 14 },
  metadata: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
    paddingRight: 28,
    minHeight: 19,
  },
  dot: { height: 8, width: 8, borderRadius: 4, backgroundColor: c.crimson },
  white: { backgroundColor: c.surface },
  category: { ...t.inputLabel, flexShrink: 1 },
  time: { ...t.caption, color: c.textSecondary, marginLeft: 'auto' },
  clear: {
    width: 44,
    height: 44,
    position: 'absolute',
    right: 0,
    top: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 11 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.infoSoft,
  },
  green: { backgroundColor: c.successSoft },
  pink: { backgroundColor: c.soft },
  group: { minWidth: 64, minHeight: 64, borderRadius: 32, backgroundColor: c.surface },
  blood: { ...t.pageTitle, color: c.crimson, fontWeight: '700' },
  title: { ...t.sectionHeading, color: c.text },
  bold: { fontWeight: '700' },
  heroTitle: { ...t.section, color: c.surface, fontWeight: '700' },
  body: { ...t.description, color: c.textSecondary },
  light: { color: c.surface },
  distance: { flexDirection: 'row', gap: 5, alignItems: 'center', marginTop: 12 },
  place: { ...t.description, color: c.text, flexShrink: 1 },
  action: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
    marginBottom: -7,
    marginLeft: 52,
  },
  primary: {
    backgroundColor: c.surface,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 0,
    marginLeft: 0,
    minHeight: 48,
  },
  privateAction: {
    borderTopWidth: 1,
    borderColor: c.divider,
    marginTop: 12,
    marginLeft: 0,
    justifyContent: 'space-between',
  },
  actionText: { ...t.button, color: c.crimson, flexShrink: 1 },
});
