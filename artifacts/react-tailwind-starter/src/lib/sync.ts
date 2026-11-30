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

async function shrinkImage(dataUrl?: string, maxDim = 160, quality = 0.75): Promise<string | undefined> {
  if (!dataUrl || !dataUrl.startsWith("data:image")) return dataUrl;
  if (maxDim <= 160 && dataUrl.length < 40_000) return dataUrl;
  if (maxDim > 160 && dataUrl.length < 90_000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      if (maxDim <= 160) {
        canvas.width = maxDim;
        canvas.height = maxDim;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(undefined);
        const min = Math.min(img.width, img.height);
        const sx = (img.width - min) / 2;
        const sy = (img.height - min) / 2;
        ctx.drawImage(img, sx, sy, min, min, 0, 0, maxDim, maxDim);
      } else {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(undefined);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

export async function pushPersonalVault(
  syncCode: string,
  vault: Vault
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  const code = syncCode.trim().toUpperCase();
  if (!code) return { ok: false, error: "No sync code" };

  const smallAvatar = await shrinkImage(vault.profile.avatar, 160, 0.75);
  const compactItems = await Promise.all(
    vault.items.map(async (item) => ({
      ...item,
      photoDataUrl: await shrinkImage(item.photoDataUrl, 720, 0.72),
    }))
  );

  const lightVault: Vault = {
    ...vault,
    profile: { ...vault.profile, avatar: smallAvatar },
    items: compactItems,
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
    const rows = (await res.json()) as { updated_at?: string }[];
    return { ok: true, updatedAt: rows.at(0)?.updated_at };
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
      { headers: HEADERS, cache: "no-store" }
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
  const lightItem: SavedItem = {
    ...item,
    photoDataUrl: await shrinkImage(item.photoDataUrl, 720, 0.72),
  };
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
      { headers: HEADERS, cache: "no-store" }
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
