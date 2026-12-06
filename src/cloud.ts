import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cleanName, normalize, save, type SaveData } from './save';

/**
 * Google sign-in + online save + room signalling (Supabase).
 * The URL and publishable key are public by design; data is protected by row level security
 * (see supabase/setup.sql). Environment variables override them for a different project.
 */
const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://ifkotvvhauqqgsfiutyy.supabase.co';
const KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) || 'sb_publishable_pAKWgoKWvWD_ohhY5I6Eyw_orhCbjV-';

export const cloudEnabled = Boolean(URL && KEY);

export interface CloudUser {
  name: string;
  email: string;
  /** When the Google account first signed in to the game (ms). */
  joined: number;
}

let client: SupabaseClient | null = null;
let uid: string | null = null;
let user: CloudUser | null = null;
let pushTimer: number | undefined;
let applyingRemote = false;
const listeners: ((u: CloudUser | null) => void)[] = [];

export function supabase(): SupabaseClient {
  client ??= createClient(URL, KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
  return client;
}

export function currentUser() {
  return user;
}

/** Supabase user id while signed in with Google (friends use it). */
export function currentUid() {
  return uid;
}

export function onUserChange(l: (u: CloudUser | null) => void) {
  listeners.push(l);
}

/** Merge the device save with the online save so nothing bought is lost. */
function merge(local: SaveData, remote: SaveData): SaveData {
  const newer = remote.updatedAt >= local.updatedAt ? remote : local;
  const maps = new Map<string, SaveData['customMaps'][number]>();
  for (const m of [...local.customMaps, ...remote.customMaps]) maps.set(m.id, m);
  return {
    ...newer,
    owned: Array.from(new Set([...local.owned, ...remote.owned])),
    hats: Array.from(new Set([...local.hats, ...remote.hats])),
    achievements: Array.from(new Set([...local.achievements, ...remote.achievements])),
    secrets: Array.from(new Set([...local.secrets, ...remote.secrets])),
    stats: {
      catSnowWins: Math.max(local.stats.catSnowWins, remote.stats.catSnowWins),
      mapsWon: Array.from(new Set([...local.stats.mapsWon, ...remote.stats.mapsWon])),
      usedWeapons: Array.from(new Set([...local.stats.usedWeapons, ...remote.stats.usedWeapons])),
      matches: Math.max(local.stats.matches, remote.stats.matches),
    },
    clothes: Array.from(new Set([...local.clothes, ...remote.clothes])),
    joined: Math.min(local.joined, remote.joined),
    // PHYLISHIEUS: whichever device got further.
    phyl: { ...(local.phyl.beat > remote.phyl.beat ? local.phyl : remote.phyl.beat > local.phyl.beat ? remote.phyl : newer.phyl), key: local.phyl.key || remote.phyl.key },
    meBeat: local.meBeat || remote.meBeat,
    diwerty: local.diwerty || remote.diwerty,
    survival: { best: Math.max(local.survival.best, remote.survival.best) },
    obby: { stage: Math.max(local.obby.stage, remote.obby.stage), done: local.obby.done || remote.obby.done },
    adventure: { tutorial: local.adventure.tutorial || remote.adventure.tutorial, xp: Math.max(local.adventure.xp, remote.adventure.xp) },
    oneD: { ...newer.oneD, owned: Array.from(new Set([...local.oneD.owned, ...remote.oneD.owned])), wins: Math.max(local.oneD.wins, remote.oneD.wins) },
    threeD: { ...newer.threeD, owned: Array.from(new Set([...local.threeD.owned, ...remote.threeD.owned])), wins: Math.max(local.threeD.wins, remote.threeD.wins) },
    // Volume settings belong to this device.
    settings: { ...newer.settings, musicVol: local.settings.musicVol, sfxVol: local.settings.sfxVol, musicMute: local.settings.musicMute, sfxMute: local.settings.sfxMute, killFeed: local.settings.killFeed, hideBossBars: local.settings.hideBossBars },
    customMaps: [...maps.values()],
    name: newer.name || local.name || remote.name,
    zombieAlly: local.zombieAlly || remote.zombieAlly,
    pendingZombie: (local.pendingZombie || remote.pendingZombie) && !(local.zombieAlly || remote.zombieAlly),
    // Tower Defense units: the bigger count of each, so a hatch on either device is kept.
    td: {
      units: Object.fromEntries([...new Set([...Object.keys(local.td.units), ...Object.keys(remote.td.units)])].map((k) => [k, Math.max(local.td.units[k] ?? 0, remote.td.units[k] ?? 0)])),
      equip: newer.td.equip,
      cleared: Array.from(new Set([...local.td.cleared, ...remote.td.cleared])),
    },
    updatedAt: Date.now(),
  };
}

async function pull() {
  if (!uid) return;
  const { data, error } = await supabase().from('saves').select('data').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  applyingRemote = true;
  if (data?.data) save.replace(merge(save.data, normalize(data.data)));
  applyingRemote = false;
  await push();
}

async function push() {
  if (!uid) return;
  const { error } = await supabase()
    .from('saves')
    .upsert({ user_id: uid, data: JSON.parse(JSON.stringify(save.data)), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function initCloud() {
  if (!cloudEnabled) return;
  try {
    const sb = supabase();
    let lastUid: string | null = null;
    sb.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      uid = u?.id ?? null;
      const meta = (u?.user_metadata ?? {}) as Record<string, string>;
      const made = u?.created_at ? Date.parse(u.created_at) : NaN;
      user = u ? { name: meta.full_name || meta.name || u.email || 'Player', email: u.email ?? '', joined: Number.isFinite(made) ? made : 0 } : null;
      for (const l of listeners) l(user);
      if (u && uid !== lastUid) {
        // First sign-in: use the Google first name until the player picks one.
        if (!save.data.name && user) save.update((d) => (d.name = cleanName(user!.name.split(' ')[0])));
        // Run outside the auth callback (Supabase recommends not awaiting inside it).
        setTimeout(() => void pull().catch((e) => console.warn('cloud pull failed', e)), 0);
      }
      lastUid = uid;
    });
    save.onChange(() => {
      if (!uid || applyingRemote) return;
      clearTimeout(pushTimer);
      pushTimer = window.setTimeout(() => void push().catch((e) => console.warn('cloud save failed', e)), 1500);
    });
  } catch (e) {
    console.warn('cloud init failed', e);
  }
}

export async function signIn(): Promise<boolean> {
  if (!cloudEnabled) return false;
  const { error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
  return true;
}

export async function signOut() {
  await supabase().auth.signOut();
}
