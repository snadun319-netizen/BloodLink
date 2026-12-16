/** Mirrors the server policy. Passwords are deliberately never trimmed. */
export function passwordRequirements(password: string, locale: 'en' | 'si' = 'en') {
  if (locale === 'si') {
    return [
      { label: 'අක්ෂර 8–128 ක් අතර වීම', met: password.length >= 8 && password.length <= 128 },
      { label: 'ඉංග්‍රීසි කැපිටල් අකුරක් (A–Z)', met: /[A-Z]/.test(password) },
      { label: 'ඉංග්‍රීසි සිම්පල් අකුරක් (a–z)', met: /[a-z]/.test(password) },
      { label: 'ඉලක්කමක් (0–9)', met: /[0-9]/.test(password) },
      { label: 'විශේෂ සංකේතයක් (හිස්තැනක් නොවන)', met: /[^a-zA-Z0-9\s]/.test(password) },
    ];
  }
  return [
    { label: '8–128 characters', met: password.length >= 8 && password.length <= 128 },
    { label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'A lowercase letter', met: /[a-z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
    { label: 'A special character (not a space)', met: /[^a-zA-Z0-9\s]/.test(password) },
  ];
}
export function getPasswordError(password: string, locale: 'en' | 'si' = 'en'): string | undefined {
  return passwordRequirements(password, locale).every(requirement => requirement.met)
    ? undefined
    : locale === 'si'
      ? 'පහත දැක්වෙන සියලුම මුරපද අවශ්‍යතා සපුරාලන්න.'
      : 'Meet all password requirements below.';
}
