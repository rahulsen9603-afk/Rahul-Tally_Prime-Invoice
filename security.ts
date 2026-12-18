export type AuthMode = 'locked' | 'demo' | 'owner';

export interface VaultConfig {
  userIdHash: string;
  passwordHash: string;
  autoLockMinutes: number;
}

const VAULT_STORAGE_KEY = 'rahul_tally_vault_v2';
const HASH_SALT = 'rtpi-v1::';

const DEFAULT_VAULT: VaultConfig = {
  userIdHash: '3e00f166f84c1b0f08dc9b078421e5155a5ad7d6f50e4e5ba33c8b5f2d918ba3',
  passwordHash: 'bf00651cdc0eb3346397ca2fe13eb8d7fc57b450f209236ccdeac64b0309ba41',
  autoLockMinutes: 15,
};

// Pure-JS SHA-256 fallback so verification works offline even without SecureContext crypto.subtle
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, number> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let padded = ascii + '\x80';
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    if (j >> 8) throw new Error('Non-ASCII input');
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export async function hashSecret(raw: string): Promise<string> {
  const input = HASH_SALT + raw;
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const buf = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to pure-JS implementation
    }
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return sha256Fallback(bin);
}

export function loadVaultConfig(): VaultConfig {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VaultConfig>;
      if (parsed.userIdHash && parsed.passwordHash) {
        return {
          userIdHash: parsed.userIdHash,
          passwordHash: parsed.passwordHash,
          autoLockMinutes:
            typeof parsed.autoLockMinutes === 'number' ? parsed.autoLockMinutes : 15,
        };
      }
    }
  } catch {
    // Ignore storage read error
  }
  return DEFAULT_VAULT;
}

export function getTodayDaySuffixes(): string[] {
  const d = new Date().getDate();
  const raw = String(d);
  const padded = raw.padStart(2, '0');
  return raw === padded ? [raw] : [padded, raw];
}

export function createEphemeralOwnerToken(): string {
  const arr = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface LoginVerificationResult {
  status: 'invalid' | 'demo' | 'owner';
  ownerToken?: string;
  autoLockMinutes?: number;
}

export async function verifyLogin(
  userIdInput: string,
  passwordInput: string,
  isShiftHeld: boolean
): Promise<LoginVerificationResult> {
  const vault = loadVaultConfig();
  const uidHash = await hashSecret(userIdInput.trim().toLowerCase());
  if (uidHash !== vault.userIdHash) {
    return { status: 'invalid' };
  }

  // Combined Owner Verification: Base Password + Today's Day Number + Shift Key Held
  if (isShiftHeld) {
    const suffixes = getTodayDaySuffixes();
    for (const suf of suffixes) {
      if (passwordInput.endsWith(suf) && passwordInput.length > suf.length) {
        const baseCandidate = passwordInput.slice(0, passwordInput.length - suf.length);
        const baseHash = await hashSecret(baseCandidate);
        if (baseHash === vault.passwordHash) {
          return {
            status: 'owner',
            ownerToken: createEphemeralOwnerToken(),
            autoLockMinutes: vault.autoLockMinutes,
          };
        }
      }
    }
  }

  // Standard Visible Login -> Demo-Only Mode
  const directHash = await hashSecret(passwordInput);
  if (directHash === vault.passwordHash) {
    return { status: 'demo' };
  }

  return { status: 'invalid' };
}

export async function updateSecurityVault(
  providedToken: string | null,
  expectedToken: string | null,
  newUserId: string,
  newBasePassword: string,
  autoLockMinutes: number
): Promise<{ ok: boolean; error?: string }> {
  if (!providedToken || !expectedToken || providedToken !== expectedToken) {
    return { ok: false, error: 'Owner verification required to modify security vault.' };
  }
  const cleanId = newUserId.trim().toLowerCase();
  if (cleanId.length < 3) {
    return { ok: false, error: 'User ID must be at least 3 characters.' };
  }
  if (newBasePassword.length < 6) {
    return { ok: false, error: 'Base Password must be at least 6 characters.' };
  }

  const userIdHash = await hashSecret(cleanId);
  const passwordHash = await hashSecret(newBasePassword);
  const nextVault: VaultConfig = {
    userIdHash,
    passwordHash,
    autoLockMinutes,
  };
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(nextVault));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to persist vault in local storage.' };
  }
}

export function updateAutoLockTimer(
  providedToken: string | null,
  expectedToken: string | null,
  autoLockMinutes: number
): boolean {
  if (!providedToken || !expectedToken || providedToken !== expectedToken) {
    return false;
  }
  const current = loadVaultConfig();
  try {
    localStorage.setItem(
      VAULT_STORAGE_KEY,
      JSON.stringify({ ...current, autoLockMinutes })
    );
    return true;
  } catch {
    return false;
  }
}

export function resetSecurityVault(
  providedToken: string | null,
  expectedToken: string | null
): boolean {
  if (!providedToken || !expectedToken || providedToken !== expectedToken) {
    return false;
  }
  try {
    localStorage.removeItem(VAULT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
