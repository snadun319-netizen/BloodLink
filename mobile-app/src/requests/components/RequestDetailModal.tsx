// src/requests/components/RequestDetailModal.tsx
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { AlertRequestItem } from '../types/requests';

interface RequestDetailModalProps {
  visible: boolean;
  request: AlertRequestItem | null;
  onClose: () => void;
  onRespond: (request: AlertRequestItem) => void;
  error?: string | null;
  responding?: boolean;
}

export const RequestDetailModal: React.FC<RequestDetailModalProps> = ({
  visible,
  request,
  onClose,
  onRespond,
  error,
  responding,
}) => {
  if (!request) return null;

  const isUrgent = request.isUrgent || request.type === 'urgent';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Top Bar with Badge & Close */}
          <View style={styles.topRow}>
            <View style={[styles.badge, isUrgent ? styles.urgentBadge : styles.standardBadge]}>
              <Ionicons
                name={isUrgent ? 'alarm-outline' : 'navigate-outline'}
                size={13}
                color={isUrgent ? '#BA1328' : '#475569'}
                style={styles.badgeIcon}
              />
              <Text style={[styles.badgeText, isUrgent ? styles.urgentBadgeText : styles.standardBadgeText]}>
                {isUrgent ? `${request.priority === 'Emergency' ? 'Emergency' : 'Urgent'} · ${request.distance}` : request.distance}
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Title */}
            <Text style={styles.hospitalTitle}>{request.hospitalName}</Text>
            <Text style={styles.timePosted}>Posted {request.timeAgo}</Text>

            {/* Requirement Summary Card */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>YOUR MATCHING GROUP</Text>
                <View style={styles.bloodRow}>
                  <Ionicons name="water" size={16} color="#BA1328" />
                  <Text style={styles.bloodValue}>{request.bloodGroup}</Text>
                </View>
              </View>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>TOTAL UNITS NEEDED</Text>
                <Text style={styles.unitsValue}>
                  {request.unitsNeeded} {request.unitsNeeded === 1 ? 'Unit' : 'Units'}
                </Text>
              </View>
            </View>

            {/* Case Details */}
            {request.bloodGroups && request.bloodGroups.length > 1 ? <View style={styles.infoSection}><Text style={styles.infoSectionTitle}>Requested blood groups</Text><Text style={styles.infoSectionBody}>{request.bloodGroups.join(', ')}</Text></View> : null}
            <View style={styles.infoSection}>
              <Text style={styles.infoSectionTitle}>Clinical Case Information</Text>
              <Text style={styles.infoSectionBody}>
                {request.patientCase || 'Blood donation requested by this institution.'}
              </Text>
            </View>

            {/* Location & Contact Info */}
            <View style={styles.infoRow}>
              <Ionicons name="location-outline" size={18} color="#64748B" style={styles.infoIcon} />
              <Text style={styles.infoText}>{request.address || 'Address not provided'}</Text>
            </View>

            <View style={styles.infoRow}>
              <Ionicons name="call-outline" size={18} color="#64748B" style={styles.infoIcon} />
              <Text style={styles.infoText}>{request.contactNumber || 'Phone not provided'}</Text>
            </View>

            {/* Eligibility Note */}
            <View style={[styles.eligibilityCard,request.canAccept===false && {backgroundColor:'#FFFAEB'}]}>
              <Feather name={request.canAccept===false?'clock':'check-circle'} size={16} color={request.canAccept===false?'#92400E':'#059669'} />
              <Text style={[styles.eligibilityText,request.canAccept===false && {color:'#92400E'}]}>
                {request.canAccept===false ? request.acceptanceBlockedReason : 'Your profile matches this request. Blood bank staff confirm donation eligibility.'}
              </Text>
            </View>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.actionsContainer}>
            {error ? <Text accessibilityRole="alert" style={{ color: '#B42332', marginBottom: 12 }}>{error}</Text> : null}
            <TouchableOpacity
              disabled={responding || request.canAccept===false}
              accessibilityState={{disabled:responding || request.canAccept===false}}
              accessibilityLabel={request.canAccept===false?'Acceptance unavailable during recorded interval':'Accept request & go en route'}
              style={[styles.respondButton,(responding || request.canAccept===false) && {opacity:0.5}]}
              onPress={() => onRespond(request)}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Text style={styles.respondButtonText}>{responding ? 'Saving response...' : request.canAccept===false ? 'Recorded interval has not passed' : 'Accept request & go en route'}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" style={styles.arrowIcon} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onClose}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Text style={styles.cancelButtonText}>Dismiss for Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
    maxHeight: '85%',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  urgentBadge: {
    backgroundColor: '#FEECEF',
  },
  standardBadge: {
    backgroundColor: '#F1F5F9',
  },
  badgeIcon: {
    marginRight: 5,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  urgentBadgeText: {
    color: '#BA1328',
  },
  standardBadgeText: {
    color: '#475569',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hospitalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  timePosted: {
    fontSize: 13,
    color: '#94A3B8',
    fontWeight: '500',
    marginTop: 2,
    marginBottom: 16,
  },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  summaryItem: {
    flex: 1,
  },
  summaryDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 12,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  bloodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bloodValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  unitsValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  infoSection: {
    marginBottom: 14,
  },
  infoSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  infoSectionBody: {
    fontSize: 13.5,
    color: '#334155',
    lineHeight: 20,
    fontWeight: '400',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  infoIcon: {
    flexShrink: 0,
  },
  infoText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
    flex: 1,
  },
  eligibilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginTop: 6,
    marginBottom: 18,
  },
  eligibilityText: {
    fontSize: 12.5,
    color: '#065F46',
    fontWeight: '600',
    flex: 1,
  },
  actionsContainer: {
    gap: 8,
    paddingTop: 8,
  },
  respondButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#BA1328',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#BA1328',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  respondButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  arrowIcon: {
    marginLeft: 6,
  },
  cancelButton: {
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: '#64748B',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
