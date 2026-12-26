const API_BASE = "https://api.cricapi.com/v1";
let cached = null;
let cachedAt = 0;
export async function getCurrentMatches() {
  const key = process.env.CRICKETDATA_API_KEY;
  if (!key) {
    const error = new Error("CricketData API key is not configured. Add CRICKETDATA_API_KEY to backend/.env.");
    error.status = 503;
    throw error;
  }
  const ttl = Math.max(15000, Number(process.env.CRICKETDATA_CACHE_TTL_MS) || 60000);
  if (cached && Date.now() - cachedAt < ttl) return cached;
  const url = new URL(`${API_BASE}/currentMatches`);
  url.searchParams.set("apikey", key);
  url.searchParams.set("offset", "0");
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`CricketData request failed (${response.status})`);
  const payload = await response.json();
  if (payload.status !== "success" || !Array.isArray(payload.data)) {
    throw new Error(payload.reason || "CricketData returned an unexpected response.");
  }
  cached = payload.data.map(m => ({
    id: String(m.id), name: m.name || (m.teams || []).join(" vs "),
    teams: m.teams || [], matchType: m.matchType || "",
    status: m.status || "Status unavailable", venue: m.venue || "",
    date: m.date || "", dateTimeGMT: m.dateTimeGMT || "",
    score: (m.score || []).map(s => ({ inning: s.inning || "", runs: Number(s.r ?? 0), wickets: Number(s.w ?? 0), overs: s.o ?? "0" }))
  }));
  cachedAt = Date.now();
  return cached;
}
