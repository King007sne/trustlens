/** Supabase backend: reports, the file-hash index and the free-tier quota. Schema: supabase/migrations/001_init.sql */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Report } from "../types";
import type { DataStore } from "./types";

export function supabaseData(url: string, serviceKey: string): DataStore {
  const db: SupabaseClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    kind: "supabase",
    async saveReport(r: Report) {
      const { error } = await db.from("reports").insert({
        id: r.id,
        created_at: r.createdAt,
        sha256: r.sha256,
        verdict: r.verdict,
        score: r.score,
        data: r,
      });
      if (error) throw new Error(`Supabase saveReport: ${error.message}`);
    },
    async loadReport(id) {
      const { data, error } = await db.from("reports").select("data").eq("id", id).maybeSingle();
      if (error) throw new Error(`Supabase loadReport: ${error.message}`);
      return (data?.data as Report | undefined) ?? null;
    },
    async recordHash(sha256) {
      const { data, error } = await db.rpc("record_hash", { p_sha256: sha256 });
      if (error) throw new Error(`Supabase recordHash: ${error.message}`);
      const row = Array.isArray(data) ? data[0] : data;
      const timesSeen = Number(row?.times_seen ?? 0);
      return { timesSeen, firstSeen: timesSeen > 0 ? row?.first_seen : undefined };
    },
    async takeQuota(ipHash, limit) {
      const { data, error } = await db.rpc("take_quota", { p_ip_hash: ipHash, p_limit: limit });
      if (error) {
        // Fail open: a database hiccup should not lock everyone out of a free check.
        console.error("Supabase takeQuota:", error.message);
        return { ok: true, remaining: 0 };
      }
      const remaining = Number(data);
      return remaining < 0 ? { ok: false, remaining: 0 } : { ok: true, remaining };
    },
  };
}
