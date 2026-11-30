import { SavedItem, Vault } from "./recall";

const PROJECT_ID = "hzqthchhjonsvicqrvqm";
const SUPABASE_URL = `https://${PROJECT_ID}.supabase.co`;
const SUPABASE_KEY = "sb_publishable_yejZsEudNv8NKfBaagXLyQ_2Se-euPV";

const HEADERS = {
  apikey: SUPABASE_KEY,
  Accept: "application/json",
  "Content-Type": "application/json",
};

export function generateSyncCode(prefix = "RCL"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${code}`;
}

export async function pushPersonalVault(
  syncCode: string,
  vault: Vault
): Promise<{ ok: boolean; error?: string }> {
  const code = syncCode.trim().toUpperCase();
  if (!code) return { ok: false, error: "No sync code" };

  // Strip large base64 photo strings so iOS Safari never throws "Load failed" on huge POST bodies
  const lightVault: Vault = {
    ...vault,
    profile: { ...vault.profile, avatar: undefined },
    items: vault.items.map((item) => ({
      ...item,
      photoDataUrl: undefined,
    })),
  };

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/personal_vaults?on_conflict=sync_code`, {
      method: "POST",
      headers: { ...HEADERS, Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        sync_code: code,
        vault_json: lightVault,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Push ${res.status}: ${text.slice(0, 80)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

export async function pullPersonalVault(
  syncCode: string
): Promise<{ vault: Vault | null; updatedAt?: string; error?: string }> {
  const code = syncCode.trim().toUpperCase();
  if (!code) return { vault: null };
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/personal_vaults?sync_code=eq.${encodeURIComponent(code)}&select=vault_json,updated_at`,
      { headers: HEADERS }
    );
    if (!res.ok) {
      const text = await res.text();
      return { vault: null, error: `Pull ${res.status}: ${text.slice(0, 80)}` };
    }
    const rows = (await res.json()) as { vault_json?: Vault; updated_at?: string }[];
    return {
      vault: rows.at(0)?.vault_json ?? null,
      updatedAt: rows.at(0)?.updated_at,
    };
  } catch (err) {
    return { vault: null, error: err instanceof Error ? err.message : "Network error" };
  }
}

export async function pushSharedTagItem(boardCode: string, item: SavedItem): Promise<boolean> {
  const code = boardCode.trim().toUpperCase();
  if (!code) return false;
  const lightItem: SavedItem = { ...item, photoDataUrl: undefined };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/shared_tag_items?on_conflict=id`, {
      method: "POST",
      headers: { ...HEADERS, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        id: `${code}_${item.id}`,
        board_code: code,
        item_json: lightItem,
        updated_at: new Date().toISOString(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteSharedTagItem(boardCode: string, itemId: string): Promise<void> {
  const code = boardCode.trim().toUpperCase();
  if (!code) return;
  try {
    await fetch(
      `${SUPABASE_URL}/rest/v1/shared_tag_items?id=eq.${encodeURIComponent(`${code}_${itemId}`)}`,
      { method: "DELETE", headers: HEADERS }
    );
  } catch {
    // Ignore network errors
  }
}

export async function pullSharedTagItems(boardCode: string): Promise<SavedItem[]> {
  const code = boardCode.trim().toUpperCase();
  if (!code) return [];
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/shared_tag_items?board_code=eq.${encodeURIComponent(code)}&select=item_json`,
      { headers: HEADERS }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as { item_json?: SavedItem }[];
    return rows
      .map((r) => r.item_json)
      .filter((item): item is SavedItem => Boolean(item && item.id));
  } catch {
    return [];
  }
}
