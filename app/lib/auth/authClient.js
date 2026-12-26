export const OWNER_UID = 'myjsqwvDn5bugIr8W8oRiAtjpRJ3';

export function sanitizeRedirectPath(raw, fallback = '/') {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

export function formatFirebaseAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and retry.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked. Redirecting to sign in...';
    case 'auth/account-exists-with-different-credential':
      return 'This email is linked to another sign-in method. Use your original method.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Console.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export function getAccessStatusLabel(status) {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Revoked';
    case 'pending':
      return 'Pending Approval';
    default:
      return 'Guest';
  }
}

export function getPermissionSummary(access = {}) {
  if (access.isOwner) return 'Owner (Full Access)';
  if (access.isAdmin) return 'Administrator';
  if (!access.isApproved) {
    return access.status === 'rejected' ? 'Access Revoked' : 'Awaiting Approval';
  }
  const perms = [];
  if (access.canWatch) perms.push('Watch');
  if (access.canWrite) perms.push('Write');
  return perms.length ? perms.join(' & ') : 'View Only';
}

export function evaluatePasswordStrength(password = '') {
  const pwd = String(password || '');
  return [
    { key: 'length', label: 'At least 8 characters', ok: pwd.length >= 8 },
    { key: 'letter', label: 'Contains a letter (A-Z or a-z)', ok: /[a-zA-Z]/.test(pwd) },
    { key: 'number', label: 'Contains a number (0-9)', ok: /\d/.test(pwd) },
  ];
}

export function formatShortDate(isoOrMs) {
  if (!isoOrMs) return '—';
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
