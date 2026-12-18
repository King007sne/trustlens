/** Plain Postgres backend over Neon's HTTP driver (works from serverless functions). Schema: db/schema.sql */
import { neon } from "@neondatabase/serverless";
import type { Report } from "../types";
import type { DataStore } from "./types";

export function postgresData(connectionString: string): DataStore {
  const sql = neon(connectionString);

  return {
    kind: "postgres",
    async saveReport(r: Report) {
      await sql`
        insert into reports (id, created_at, sha256, verdict, score, data)
        values (${r.id}, ${r.createdAt}, ${r.sha256}, ${r.verdict}, ${r.score}, ${JSON.stringify(r)}::jsonb)`;
    },
    async loadReport(id) {
      const rows = await sql`select data from reports where id = ${id}`;
      return (rows[0]?.data as Report | undefined) ?? null;
    },
    async recordHash(sha256) {
      // Atomic upsert; returns the count from BEFORE this check.
      const rows = await sql`
        insert into file_hashes as f (sha256, count) values (${sha256}, 1)
        on conflict (sha256) do update set count = f.count + 1
        returning f.count - 1 as times_seen, f.first_seen`;
      const timesSeen = Number(rows[0]?.times_seen ?? 0);
      const firstSeen = rows[0]?.first_seen ? new Date(rows[0].first_seen as string).toISOString() : undefined;
      return { timesSeen, firstSeen: timesSeen > 0 ? firstSeen : undefined };
    },
    async takeQuota(ipHash, limit) {
      try {
        // Increments only while under the limit; no row back means the quota is used up.
        const rows = await sql`
          insert into daily_usage as u (ip_hash, day, count)
          values (${ipHash}, (now() at time zone 'utc')::date, 1)
          on conflict (ip_hash, day) do update set count = u.count + 1
          where u.count < ${limit}
          returning u.count`;
        if (!rows.length) return { ok: false, remaining: 0 };
        return { ok: true, remaining: limit - Number(rows[0].count) };
      } catch (e) {
        // Fail open: a database hiccup should not lock everyone out of a free check.
        console.error("takeQuota:", e instanceof Error ? e.message : e);
        return { ok: true, remaining: 0 };
      }
    },
  };
}
