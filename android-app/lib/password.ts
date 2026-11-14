export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_HINT = 'Ít nhất 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt';

export function validateNewPassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
  }
  const missing = [
    !/[a-z]/.test(password) && 'chữ thường',
    !/[A-Z]/.test(password) && 'chữ hoa',
    !/[0-9]/.test(password) && 'số',
    !/[^A-Za-z0-9\s]/.test(password) && 'ký tự đặc biệt',
  ].filter(Boolean);
  if (missing.length) {
    return `Mật khẩu còn thiếu: ${missing.join(', ')}.`;
  }
  return null;
}
