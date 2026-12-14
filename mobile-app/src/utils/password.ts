/** Mirrors the server policy. Passwords are deliberately never trimmed. */
export function passwordRequirements(password: string) {
  return [
    { label: '8–128 characters', met: password.length >= 8 && password.length <= 128 },
    { label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'A lowercase letter', met: /[a-z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
    { label: 'A special character (not a space)', met: /[^a-zA-Z0-9\s]/.test(password) },
  ];
}
export function getPasswordError(password: string): string | undefined {
  return passwordRequirements(password).every(requirement => requirement.met)
    ? undefined : 'Meet all password requirements below.';
}
