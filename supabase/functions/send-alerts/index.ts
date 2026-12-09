// send-alerts: emails a short summary of new updates to parents who turned on email alerts.
// It does nothing until two secrets are set in Supabase (Edge Functions > Secrets):
//   RESEND_API_KEY  - from resend.com
//   ALERT_FROM      - a sender on a domain verified in Resend, e.g. "StudyPath <alerts@yourdomain.ca>"
// Optional: SITE_URL (link in the email). Calling it early is harmless: each update is emailed once.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

Deno.serve(async () => {
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("ALERT_FROM");
  if (!key || !from) return json({ status: "not_configured" });
  const site = Deno.env.get("SITE_URL") ?? "https://studypath-app.tristancaulfield8.workers.dev";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: rows, error } = await db
    .from("email_outbox")
    .select("id,parent_id,attempts,updates(kind,text,created_at,students(first_name))")
    .is("sent_at", null)
    .lt("attempts", 5)
    .order("created_at")
    .limit(500);
  if (error) return json({ error: error.message }, 500);

  const byParent = new Map<string, any[]>();
  for (const r of rows ?? []) {
    if (!r.updates) continue;
    if (!byParent.has(r.parent_id)) byParent.set(r.parent_id, []);
    byParent.get(r.parent_id)!.push(r);
  }

  let sent = 0, failed = 0, skipped = 0;
  for (const [pid, items] of [...byParent].slice(0, 50)) {
    const ids = items.map((i) => i.id);
    const now = new Date().toISOString();
    const { data: prof } = await db.from("profiles").select("email_alerts,display_name").eq("id", pid).maybeSingle();
    if (!prof?.email_alerts) {
      await db.from("email_outbox").update({ sent_at: now, last_error: "alerts turned off" }).in("id", ids);
      skipped++;
      continue;
    }
    const { data: u } = await db.auth.admin.getUserById(pid);
    const to = u?.user?.email;
    if (!to) {
      await db.from("email_outbox").update({ sent_at: now, last_error: "no email address" }).in("id", ids);
      skipped++;
      continue;
    }
    const lines = items.map((i) => {
      const who = i.updates.students?.first_name ? i.updates.students.first_name + ": " : "";
      const what = i.updates.kind === "announcement" ? "New announcement: " + i.updates.text : i.updates.text;
      return who + what;
    });
    const n = lines.length;
    const subject = n === 1 ? "StudyPath: " + lines[0].slice(0, 80) : `StudyPath: ${n} new updates`;
    const text = `Hello ${prof.display_name},\n\n${lines.map((l) => "- " + l).join("\n")}\n\nSee the details: ${site}\n\nYou get these emails because you turned on email alerts. You can turn them off in Settings.`;
    const html = `<p>Hello ${esc(prof.display_name)},</p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p><a href="${esc(site)}">Open StudyPath Classroom</a> to see the details.</p><p style="color:#666;font-size:13px">You get these emails because you turned on email alerts. You can turn them off in Settings.</p>`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (res.ok) {
      await db.from("email_outbox").update({ sent_at: now, last_error: null }).in("id", ids);
      sent++;
    } else {
      const msg = (await res.text()).slice(0, 300);
      const attempts = Math.max(...items.map((i) => i.attempts)) + 1;
      await db.from("email_outbox").update({ attempts, last_error: msg }).in("id", ids);
      failed++;
    }
  }
  return json({ sent, failed, skipped });
});
