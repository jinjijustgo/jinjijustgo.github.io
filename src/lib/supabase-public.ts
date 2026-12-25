export interface PublicGuestbookEntry {
  id: number;
  name: string;
  message: string;
  createdAt: string;
}

const DEFAULT_SUPABASE_URL = 'https://mriuvrgoqmdaljgxjkpw.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_gKZMsZ0TQ7zbrFBTiP7WYg_p2Acp5XO';

const SUPABASE_URL = (import.meta.env.PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL)
  .trim()
  .replace(/\/rest\/v1\/?$/i, '')
  .replace(/\/+$/, '');
const SUPABASE_KEY = (import.meta.env.PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY).trim();

const LOCAL_COUNTER_KEY = 'bruce_local_visits_v1';
const LOCAL_GUESTBOOK_KEY = 'bruce_local_guestbook_v1';

export function isSupabaseConfigured(): boolean {
  return SUPABASE_URL.length > 0 && SUPABASE_KEY.length > 0;
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = {
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json',
    ...extra,
  };
  // Only legacy JWT anon keys use Authorization: Bearer; sb_publishable_ keys authenticate via apikey
  if (SUPABASE_KEY.startsWith('eyJ')) {
    h.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  return h;
}

// Kiriban (special milestone numbers) matching MORIMICHI's logic
function isArithmeticDigits(str: string): boolean {
  if (str.length < 3) return false;
  const diff = Number(str[1]) - Number(str[0]);
  for (let i = 1; i < str.length; i++) {
    if (Number(str[i]) - Number(str[i - 1]) !== diff) return false;
  }
  return true;
}

function isPow16(n: number): boolean {
  let x = 256;
  while (x < n) x *= 16;
  return x === n;
}

export function isKiriban(n: number): boolean {
  if (!Number.isInteger(n) || n <= 0) return false;
  return n % 100 === 0 || isArithmeticDigits(String(n)) || isPow16(n) || [255, 65535].includes(n);
}

export async function fetchVisitorCount(shouldIncrement: boolean): Promise<{
  count: number;
  kiriban: boolean;
}> {
  if (isSupabaseConfigured()) {
    try {
      const res = shouldIncrement
        ? await fetch(`${SUPABASE_URL}/rest/v1/rpc/increment_counter`, {
            method: 'POST',
            headers: headers(),
            body: '{}',
          })
        : await fetch(`${SUPABASE_URL}/rest/v1/site_stats?id=eq.1&select=visits`, {
            method: 'GET',
            headers: headers(),
          });

      if (res.ok) {
        const data = await res.json();
        const rawCount = shouldIncrement
          ? Number(data)
          : Number(Array.isArray(data) ? data[0]?.visits : 0);
        const count = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 1;
        return { count, kiriban: isKiriban(count) };
      }
    } catch {
      // fall through to local fallback
    }
  }

  let count = 1;
  try {
    const saved = Number(localStorage.getItem(LOCAL_COUNTER_KEY) ?? '0');
    count = Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
    if (shouldIncrement || count === 0) {
      count += 1;
      localStorage.setItem(LOCAL_COUNTER_KEY, String(count));
    }
  } catch {
    count = 1;
  }
  return { count, kiriban: isKiriban(count) };
}

export async function fetchGuestbookEntries(): Promise<{
  entries: PublicGuestbookEntry[];
  remote: boolean;
}> {
  if (isSupabaseConfigured()) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/guestbook?select=id,name,message,created_at&order=id.desc&limit=200`,
        { method: 'GET', headers: headers() },
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          id: number;
          name: string;
          message: string;
          created_at: string;
        }>;
        return {
          entries: rows.map((r) => ({
            id: r.id,
            name: r.name,
            message: r.message,
            createdAt: r.created_at,
          })),
          remote: true,
        };
      }
    } catch {
      // fall through
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_GUESTBOOK_KEY);
    const parsed = raw ? (JSON.parse(raw) as PublicGuestbookEntry[]) : [];
    return { entries: Array.isArray(parsed) ? parsed : [], remote: false };
  } catch {
    return { entries: [], remote: false };
  }
}

export async function postGuestbookEntry(name: string, message: string): Promise<{
  entry: PublicGuestbookEntry;
  remote: boolean;
}> {
  const cleanName = (name || '').trim().slice(0, 24) || '无名旅人';
  const cleanMsg = message.trim().slice(0, 300);

  if (isSupabaseConfigured()) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/guestbook`, {
      method: 'POST',
      headers: headers({ Prefer: 'return=representation' }),
      body: JSON.stringify({ name: cleanName, message: cleanMsg }),
    });
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        id: number;
        name: string;
        message: string;
        created_at: string;
      }>;
      const row = rows[0];
      return {
        entry: {
          id: row.id,
          name: row.name,
          message: row.message,
          createdAt: row.created_at,
        },
        remote: true,
      };
    }
  }

  // Fallback until GRANT SQL is executed
  const { entries } = await fetchGuestbookEntries();
  const maxId = entries.reduce((m, e) => Math.max(m, e.id), 0);
  const entry: PublicGuestbookEntry = {
    id: maxId + 1,
    name: cleanName,
    message: cleanMsg,
    createdAt: new Date().toISOString(),
  };
  const next = [entry, ...entries].slice(0, 200);
  try {
    localStorage.setItem(LOCAL_GUESTBOOK_KEY, JSON.stringify(next));
  } catch {}
  return { entry, remote: false };
}
