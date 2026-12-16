
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_SI = ['ජන', 'පෙබ', 'මාර්තු', 'අප්‍රේල්', 'මැයි', 'ජූනි', 'ජූලි', 'අගෝ', 'සැප්', 'ඔක්', 'නොවැ', 'දෙසැ'];
export const COLOMBO_TIMEZONE = 'Asia/Colombo';

function colomboParts(d: Date): { y: number; m: number; d: number } {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: COLOMBO_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(d).split('-').map(Number);
    return { y: parts[0], m: parts[1], d: parts[2] };
}

function calendarParts(input: string | Date): { y: number; m: number; d: number } | null {
    if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
        const [y, m, d] = input.split('-').map(Number);
        const checked = new Date(Date.UTC(y, m - 1, d));
        if (checked.getUTCFullYear() !== y || checked.getUTCMonth() !== m - 1 || checked.getUTCDate() !== d) return null;
        return { y, m, d };
    }
    const dt = typeof input === 'string' ? new Date(input) : input;
    if (Number.isNaN(dt.getTime())) return null;
    return colomboParts(dt);
}

export function colomboTodayString(now: Date = new Date()): string {
    const { y, m, d } = colomboParts(now);
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysUntilCalendarDate(targetDate: string, now: Date = new Date()): number | null {
    const target = calendarParts(targetDate);
    if (!target) return null;
    const { y: ty, m: tm, d: td } = target;
    const [cy, cm, cd] = colomboTodayString(now).split('-').map(Number);
    const targetUtc = Date.UTC(ty, tm - 1, td);
    const todayUtc = Date.UTC(cy, cm - 1, cd);
    if (!Number.isFinite(targetUtc) || !Number.isFinite(todayUtc)) return null;
    return Math.max(0, Math.round((targetUtc - todayUtc) / 86400000));
}

export function formatDate(input: string | Date, locale: 'en' | 'si' = 'en'): string {
    const p = calendarParts(input);
    if (!p) return String(input);
    if (locale === 'si') return `${p.y} ${MONTHS_SI[p.m - 1]} ${p.d}`;
    return `${p.d} ${MONTHS[p.m - 1]} ${p.y}`;
}

export function formatMonthYear(input: string | Date, locale: 'en' | 'si' = 'en'): string {
    const p = calendarParts(input);
    if (!p) return String(input);
    if (locale === 'si') return `${p.y} ${MONTHS_SI[p.m - 1]}`;
    return `${MONTHS[p.m - 1]} ${p.y}`;
}

export function getInitials(fullName: string): string {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export function formatFileSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Data minimisation: show only the start and end of the NIC (e.g. 199812*****V)
export function maskNic(nic: string): string {
    if (nic.length <= 6) return nic;
    return `${nic.slice(0, 6)}${'*'.repeat(nic.length - 7)}${nic.slice(-1)}`;
}

// Accepts +94771234567, 0771234567, "077 123 4567"
export function isValidSriLankanMobile(phone: string): boolean {
    return /^(?:\+94|0)7\d{8}$/.test(phone.replace(/\s|-/g, ''));
}