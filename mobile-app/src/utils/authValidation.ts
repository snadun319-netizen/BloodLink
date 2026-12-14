export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export function isSupportedBloodGroup(value: unknown): value is typeof BLOOD_GROUPS[number] {
  return typeof value === 'string' && BLOOD_GROUPS.some(group => group === value);
}
export const isValidEmail = (value: string) => value.trim().length <= 255 && /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(value.trim());
export const isValidNic = (value: string) => /^(\d{9}[VX]|\d{12})$/.test(value.trim().toUpperCase());
