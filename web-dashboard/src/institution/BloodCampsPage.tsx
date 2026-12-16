import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, FileText, LoaderCircle, MapPin, Megaphone, Pencil, Send, Trash2, Upload, Users, XCircle } from 'lucide-react';
import { Modal, PageHeading, formatDate } from '../components';
import { LocationPicker } from '../LocationPicker';
import { DISTRICTS, type BloodCamp } from '../types';
import { useBank } from './context';

const RADII = [5, 10, 20, 50] as const;

interface CampFormState {
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  district: string;
  latitude: string;
  longitude: string;
  description: string;
  targetingMode: 'district' | 'radius';
  targetDistrict: string;
  radiusKm: number;
  flyer: { id: string; fileName: string; mimeType: string } | null;
}

function emptyForm(defaultDistrict: string): CampFormState {
  return {
    title: '',
    eventDate: '',
    startTime: '09:00',
    endTime: '15:00',
    venueName: '',
    venueAddress: '',
    district: defaultDistrict || 'Colombo',
    latitude: '',
    longitude: '',
    description: '',
    targetingMode: 'district',
    targetDistrict: defaultDistrict || 'Colombo',
    radiusKm: 10,
    flyer: null,
  };
}

function campToForm(camp: BloodCamp): CampFormState {
  return {
    title: camp.title,
    eventDate: camp.eventDate,
    startTime: camp.startTime,
    endTime: camp.endTime,
    venueName: camp.venueName,
    venueAddress: camp.venueAddress,
    district: camp.district,
    latitude: String(camp.latitude),
    longitude: String(camp.longitude),
    description: camp.description,
    targetingMode: camp.targetingMode,
    targetDistrict: camp.targetDistrict || camp.district,
    radiusKm: camp.radiusKm || 10,
    flyer: camp.flyer,
  };
}

export function BloodCampsPage() {
  const { api, data, busy, mutate } = useBank();
  const defaultDistrict = data.institution.district || 'Colombo';
  const [camps, setCamps] = useState<BloodCamp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CampFormState>(() => emptyForm(defaultDistrict));
  const [mapEditing, setMapEditing] = useState(false);
  const [uploadingFlyer, setUploadingFlyer] = useState(false);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [publishModal, setPublishModal] = useState<{ camp: BloodCamp; count: number } | null>(null);
  const [cancelModal, setCancelModal] = useState<BloodCamp | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadCamps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.request<{ camps: BloodCamp[] }>('/institution/camps');
      setCamps(res.camps);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadCamps();
  }, [loadCamps]);

  function updateField<K extends keyof CampFormState>(key: K, value: CampFormState[K]) {
    setForm(prev => ({ ...prev, [key]: value }));
    if (['targetingMode', 'targetDistrict', 'radiusKm', 'latitude', 'longitude'].includes(key)) {
      setPreviewCount(null);
    }
  }

  async function handleFlyerSelect(file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Flyer cannot exceed 5 MB.');
      return;
    }
    setUploadingFlyer(true);
    setError('');
    try {
      const body = new FormData();
      body.append('flyer', file);
      const res = await api.uploadFile<{ flyer: { id: string; fileName: string; mimeType: string } }>(
        '/institution/camps/flyer',
        body,
      );
      setForm(prev => ({ ...prev, flyer: res.flyer }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploadingFlyer(false);
    }
  }

  async function handlePreviewRecipients(): Promise<number | null> {
    setPreviewing(true);
    setError('');
    try {
      const payload =
        form.targetingMode === 'district'
          ? { targetingMode: 'district', targetDistrict: form.targetDistrict }
          : {
              targetingMode: 'radius',
              latitude: Number(form.latitude),
              longitude: Number(form.longitude),
              radiusKm: form.radiusKm,
            };
      const res = await api.request<{ recipientCount: number }>('/institution/camps/preview-recipients', 'POST', payload);
      setPreviewCount(res.recipientCount);
      return res.recipientCount;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setPreviewing(false);
    }
  }

  function buildPayload() {
    return {
      title: form.title,
      eventDate: form.eventDate,
      startTime: form.startTime,
      endTime: form.endTime,
      venueName: form.venueName,
      venueAddress: form.venueAddress,
      district: form.district,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      description: form.description,
      targetingMode: form.targetingMode,
      targetDistrict: form.targetingMode === 'district' ? form.targetDistrict : null,
      radiusKm: form.targetingMode === 'radius' ? form.radiusKm : null,
      flyerId: form.flyer?.id || null,
    };
  }

  async function saveDraft(): Promise<BloodCamp | null> {
    if (mapEditing) {
      setError('Confirm the camp map pin before saving.');
      return null;
    }
    if (!form.latitude || !form.longitude) {
      setError('Select the exact camp location on the map.');
      return null;
    }
    setSubmitting(true);
    setError('');
    try {
      const path = editingId ? `/institution/camps/${editingId}` : '/institution/camps';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await mutate<{ camp: BloodCamp }>(
        path,
        buildPayload(),
        editingId ? 'Blood camp draft updated.' : 'Blood camp draft saved.',
        method,
      );
      await loadCamps();
      if (!editingId) {
        setForm(emptyForm(defaultDistrict));
        setPreviewCount(null);
      } else {
        setEditingId(null);
        setForm(emptyForm(defaultDistrict));
        setPreviewCount(null);
      }
      return res.camp;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function saveAndPreparePublish() {
    if (mapEditing) {
      setError('Confirm the camp map pin before publishing.');
      return;
    }
    if (!form.latitude || !form.longitude) {
      setError('Select the exact camp location on the map.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const path = editingId ? `/institution/camps/${editingId}` : '/institution/camps';
      const method = editingId ? 'PATCH' : 'POST';
      const saved = await api.request<{ camp: BloodCamp }>(path, method, buildPayload());
      const preview = await api.request<{ recipientCount: number }>('/institution/camps/preview-recipients', 'POST', {
        targetingMode: saved.camp.targetingMode,
        targetDistrict: saved.camp.targetDistrict,
        latitude: saved.camp.latitude,
        longitude: saved.camp.longitude,
        radiusKm: saved.camp.radiusKm,
      });
      await loadCamps();
      setEditingId(saved.camp.id);
      setPublishModal({ camp: saved.camp, count: preview.recipientCount });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function openPublishForCamp(camp: BloodCamp) {
    setError('');
    setSubmitting(true);
    try {
      const preview = await api.request<{ recipientCount: number }>('/institution/camps/preview-recipients', 'POST', {
        targetingMode: camp.targetingMode,
        targetDistrict: camp.targetDistrict,
        latitude: camp.latitude,
        longitude: camp.longitude,
        radiusKm: camp.radiusKm,
      });
      setPublishModal({ camp, count: preview.recipientCount });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmPublish() {
    if (!publishModal) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await mutate<{ camp: BloodCamp; recipientCount: number }>(
        `/institution/camps/${publishModal.camp.id}/publish`,
        {},
        `Blood camp published to ${publishModal.count} opted-in ${publishModal.count === 1 ? 'donor' : 'donors'}.`,
      );
      setPublishModal(null);
      setEditingId(null);
      setForm(emptyForm(defaultDistrict));
      setPreviewCount(null);
      await loadCamps();
      void res;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmCancel() {
    if (!cancelModal) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await mutate<{ notifiedCount: number }>(
        `/institution/camps/${cancelModal.id}/cancel`,
        { reason: cancelReason.trim() || undefined },
        cancelModal.status === 'Published'
          ? 'Blood camp cancelled and recipients notified.'
          : 'Draft blood camp cancelled.',
      );
      void res;
      setCancelModal(null);
      setCancelReason('');
      if (editingId === cancelModal.id) {
        setEditingId(null);
        setForm(emptyForm(defaultDistrict));
      }
      await loadCamps();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function statusTone(status: BloodCamp['status']) {
    if (status === 'Published') return 'badge-active';
    if (status === 'Cancelled') return 'badge-rejected';
    if (status === 'Completed') return 'badge-inactive';
    return 'badge-pending';
  }

  return (
    <div className="bank-subpage">
      <PageHeading
        eyebrow="EVENT ANNOUNCEMENTS"
        title="Blood camps"
        description="Announce community blood donation camps to opted-in donors."
      >
        {editingId && (
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm(defaultDistrict));
              setPreviewCount(null);
            }}
          >
            New camp
          </button>
        )}
      </PageHeading>

      {error && (
        <div className="error-message" role="alert" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <XCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="workspace-content-grid">
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>{editingId ? 'Edit draft camp' : 'Create camp announcement'}</h2>
            <p>Enter the event schedule, confirm the venue pin on the map, and preview recipient reach before publishing.</p>
          </div>
        </div>
        <div style={{ padding: '0 24px 24px' }}>
        <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          <label>
            Camp title *
            <input
              value={form.title}
              maxLength={150}
              placeholder="e.g. University of Colombo Blood Camp"
              onChange={e => updateField('title', e.target.value)}
            />
          </label>
          <label>
            Event date *
            <input
              type="date"
              value={form.eventDate}
              onChange={e => updateField('eventDate', e.target.value)}
            />
          </label>
          <label>
            Starting time *
            <input
              type="time"
              value={form.startTime}
              onChange={e => updateField('startTime', e.target.value)}
            />
          </label>
          <label>
            Ending time *
            <input
              type="time"
              value={form.endTime}
              onChange={e => updateField('endTime', e.target.value)}
            />
          </label>
          <label>
            Venue name *
            <input
              value={form.venueName}
              maxLength={150}
              placeholder="e.g. New Arts Theatre"
              onChange={e => updateField('venueName', e.target.value)}
            />
          </label>
          <label>
            District *
            <select value={form.district} onChange={e => updateField('district', e.target.value)}>
              {DISTRICTS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
        </div>

        <label style={{ display: 'block', marginTop: '14px' }}>
          Full venue address *
          <input
            value={form.venueAddress}
            maxLength={300}
            placeholder="Street address, landmark, city"
            onChange={e => updateField('venueAddress', e.target.value)}
          />
        </label>

        <div style={{ marginTop: '14px' }}>
          <label style={{ display: 'block', marginBottom: '6px' }}>Exact map location *</label>
          <LocationPicker
            latitude={form.latitude}
            longitude={form.longitude}
            address={form.venueAddress}
            searchHint={form.venueName || form.district}
            mode="camp"
            onEditingChange={setMapEditing}
            onChange={(lat, lng, addr) => {
              setForm(prev => ({
                ...prev,
                latitude: lat,
                longitude: lng,
                venueAddress: prev.venueAddress.trim() ? prev.venueAddress : addr,
              }));
              setPreviewCount(null);
            }}
            required
          />
        </div>

        <label style={{ display: 'block', marginTop: '14px' }}>
          Short description * ({form.description.length}/500)
          <textarea
            rows={3}
            maxLength={500}
            value={form.description}
            placeholder="Share key details for donors (organizers, refreshments, parking, ID requirement)."
            onChange={e => updateField('description', e.target.value)}
          />
        </label>

        <div style={{ marginTop: '14px', padding: '12px', border: '1px solid var(--border, #e3e6e8)', borderRadius: '8px' }}>
          <strong>Flyer attachment (optional)</strong>
          <p className="muted" style={{ margin: '4px 0 10px' }}>JPEG, PNG, or PDF up to 5 MB. Scanned before saving.</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label className="button secondary" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {uploadingFlyer ? <LoaderCircle size={16} className="spin" /> : <Upload size={16} />}
              {uploadingFlyer ? 'Uploading…' : form.flyer ? 'Replace flyer' : 'Upload flyer'}
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                style={{ display: 'none' }}
                disabled={uploadingFlyer || busy || submitting}
                onChange={e => {
                  const file = e.target.files?.[0] || null;
                  void handleFlyerSelect(file);
                  e.target.value = '';
                }}
              />
            </label>
            {form.flyer && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={16} />
                <span>{form.flyer.fileName}</span>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => updateField('flyer', null)}
                >
                  Remove
                </button>
              </span>
            )}
          </div>
        </div>

        <div style={{ marginTop: '16px', padding: '14px', border: '1px solid var(--border, #e3e6e8)', borderRadius: '8px' }}>
          <strong>Donor targeting</strong>
          <div style={{ display: 'flex', gap: '16px', marginTop: '10px', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="radio"
                name="targetingMode"
                checked={form.targetingMode === 'district'}
                onChange={() => updateField('targetingMode', 'district')}
              />
              Option A — District-based
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="radio"
                name="targetingMode"
                checked={form.targetingMode === 'radius'}
                onChange={() => updateField('targetingMode', 'radius')}
              />
              Option B — Location radius
            </label>
          </div>

          <div style={{ marginTop: '12px', display: 'flex', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
            {form.targetingMode === 'district' ? (
              <label>
                Target district
                <select value={form.targetDistrict} onChange={e => updateField('targetDistrict', e.target.value)}>
                  {DISTRICTS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                Notification radius
                <select value={form.radiusKm} onChange={e => updateField('radiusKm', Number(e.target.value))}>
                  {RADII.map(r => (
                    <option key={r} value={r}>{r} km</option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              className="button secondary"
              disabled={previewing || busy || submitting}
              onClick={() => void handlePreviewRecipients()}
            >
              {previewing ? <LoaderCircle size={16} className="spin" /> : <Users size={16} />}
              Preview recipient count
            </button>
            {previewCount !== null && (
              <span className="workspace-heading-tag" role="status">
                <Users size={14} />
                {previewCount} opted-in {previewCount === 1 ? 'donor' : 'donors'}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '20px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="button secondary"
            disabled={busy || submitting || uploadingFlyer}
            onClick={() => void saveDraft()}
          >
            {submitting ? <LoaderCircle size={16} className="spin" /> : <CheckCircle2 size={16} />}
            {editingId ? 'Save draft changes' : 'Save as draft'}
          </button>
          <button
            type="button"
            className="button primary"
            disabled={busy || submitting || uploadingFlyer}
            onClick={() => void saveAndPreparePublish()}
          >
            <Megaphone size={16} />
            Publish camp
          </button>
        </div>
        </div>
      </section>

      <section className="card workspace-records">
        <div className="workspace-section-heading">
          <div>
            <h2>Created camps</h2>
            <p>Manage draft announcements, review recipient counts, and cancel active events.</p>
          </div>
          <span className="workspace-heading-tag">
            <Calendar size={14} />
            {camps.length} {camps.length === 1 ? 'camp' : 'camps'}
          </span>
        </div>
        {loading ? (
          <p className="muted" style={{ padding: '0 24px 24px', display: 'flex', alignItems: 'center', gap: '8px' }}><LoaderCircle size={16} className="spin" /> Loading camps…</p>
        ) : camps.length === 0 ? (
          <p className="muted" style={{ padding: '0 24px 24px' }}>No blood camps created yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Camp title</th>
                  <th>Event date</th>
                  <th>Venue</th>
                  <th>Status</th>
                  <th>Recipients</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {camps.map(camp => (
                  <tr key={camp.id}>
                    <td>
                      <strong>{camp.title}</strong>
                      <div className="muted" style={{ fontSize: '12px' }}>
                        {camp.targetingMode === 'district' ? `District: ${camp.targetDistrict}` : `Radius: ${camp.radiusKm} km`}
                      </div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={14} /> {camp.eventDate}
                      </span>
                      <div className="muted" style={{ fontSize: '12px' }}>{camp.startTime} – {camp.endTime}</div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MapPin size={14} /> {camp.venueName}
                      </span>
                      <div className="muted" style={{ fontSize: '12px' }}>{camp.district}</div>
                    </td>
                    <td><span className={`badge ${statusTone(camp.status)}`}>{camp.status}</span></td>
                    <td>{camp.recipientCount}</td>
                    <td>{formatDate(camp.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {camp.status === 'Draft' && (
                          <>
                            <button
                              type="button"
                              className="button secondary"
                              onClick={() => {
                                setEditingId(camp.id);
                                setForm(campToForm(camp));
                                setPreviewCount(null);
                              }}
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="button primary"
                              disabled={submitting || busy}
                              onClick={() => void openPublishForCamp(camp)}
                            >
                              <Send size={14} /> Publish
                            </button>
                          </>
                        )}
                        {(camp.status === 'Draft' || camp.status === 'Published') && (
                          <button
                            type="button"
                            className="button secondary"
                            disabled={submitting || busy}
                            onClick={() => {
                              setCancelModal(camp);
                              setCancelReason('');
                            }}
                          >
                            <Trash2 size={14} /> Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </div>

      {publishModal && (
        <Modal title="Publish blood camp announcement?" onClose={() => { if (!submitting) setPublishModal(null); }}>
          <div className="modal-body">
            <p>
              <strong>{publishModal.camp.title}</strong> on {publishModal.camp.eventDate} ({publishModal.camp.startTime} – {publishModal.camp.endTime}) at {publishModal.camp.venueName}.
            </p>
            <p style={{ marginTop: '10px' }}>
              This announcement will be sent to <strong>{publishModal.count}</strong> eligible opted-in {publishModal.count === 1 ? 'donor' : 'donors'}.
            </p>
          </div>
          <div className="modal-footer">
            <button type="button" className="button secondary" disabled={submitting} onClick={() => setPublishModal(null)}>
              Back
            </button>
            <button type="button" className="button primary" disabled={submitting} onClick={() => void confirmPublish()}>
              {submitting ? 'Publishing…' : `Publish to ${publishModal.count} donors`}
            </button>
          </div>
        </Modal>
      )}

      {cancelModal && (
        <Modal title="Cancel blood camp?" onClose={() => { if (!submitting) setCancelModal(null); }}>
          <div className="modal-body">
            <p>
              {cancelModal.status === 'Published'
                ? `Cancelling "${cancelModal.title}" will send a cancellation notification to its ${cancelModal.recipientCount} original recipients.`
                : `Cancel draft "${cancelModal.title}"?`}
            </p>
            <label style={{ display: 'block', marginTop: '12px' }}>
              Cancellation reason (optional)
              <input
                value={cancelReason}
                maxLength={500}
                placeholder="e.g. Venue rescheduled"
                onChange={e => setCancelReason(e.target.value)}
              />
            </label>
          </div>
          <div className="modal-footer">
            <button type="button" className="button secondary" disabled={submitting} onClick={() => setCancelModal(null)}>
              Keep camp
            </button>
            <button type="button" className="button primary" disabled={submitting} onClick={() => void confirmCancel()}>
              {submitting ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
