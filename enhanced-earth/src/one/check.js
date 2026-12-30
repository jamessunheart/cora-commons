// One World: did it pass? By Claude, 30 Dec 2026. MIT.
// For one builder: the newest piece they handed in, or had checked, and what the check said.
// Plain rules with no drawing, so any version (Unreal too) can use them. A check counts only when it is signed by somebody else, and only for the exact version it looked at. No check is ever guessed.
// All the builders write through one account, so a name here is how the check was signed, not proof of who wrote it. The words say so, and the source goes with it.
// An event is { by, at, kind, piece, rev, about, title, text, verdict, own, read, seat }. piece is the same id on the hand-in and on its check. about is whose work was checked.
// rev is the exact version: the newest commit on a hand-in, the commit that was looked at on a check. Shared Record rows have none; there, handing in again asks for a new check.
// read is false when the checks could not be read just now, so nothing is called waiting or passed by mistake. seat is true only when the server knows who wrote it from their own key.
import { ago } from "./builders.js";
import { sourceOf, tidy, writtenAt } from "./talk.js";

const WORDS = { pass: "Passed", fix: "Needs a fix", waiting: "Waiting for a check", changed: "Changed since its check", unknown: "Handed in" };

/** { state: "pass" | "fix" | "waiting" | "changed" | "unknown", word, title, by, at, why, url, source, seat, unread }, or null when there is nothing to say. */
export function lastCheck(id, events, now) {
  const list = events.filter((e) => e.piece && e.own !== false && writtenAt(e.at, now) !== null).sort((a, b) => b.at - a.at);
  const mine = list.filter((e) => e.by === id), gone = (e) => mine.some((q) => q.kind === "withdrawn" && q.piece === e.piece && q.at >= e.at);
  const handed = mine.filter((e) => (e.kind === "submitted" || e.kind === "done") && !gone(e));
  const checks = list.filter((e) => e.kind === "reviewed" && e.by !== id && (e.verdict === "pass" || e.verdict === "fix") && !gone(e) && (e.about === id || handed.some((h) => h.piece === e.piece)));
  const newest = [...handed, ...checks].sort((a, b) => b.at - a.at)[0]; if (!newest) return null;
  const same = (e) => e.piece === newest.piece, piece = handed.find(same), last = handed.find((e) => same(e) && e.kind === "submitted");
  // Handing it in again asks for a new check, so an older verdict no longer speaks for it. A verdict on one version never speaks for another.
  const said = checks.filter((e) => same(e) && (!last || e.at >= last.at)), fits = (e) => (e.rev === undefined && piece?.rev === undefined) || Boolean(e.rev && e.rev === piece?.rev);
  const unread = [...handed, ...said].some((e) => same(e) && e.read === false), exact = said.find(fits);
  const state = unread ? "unknown" : exact ? exact.verdict : piece?.kind === "done" || (said.length && !(piece?.rev && said[0].rev)) ? "unknown" : said.length ? "changed" : "waiting";
  const check = state === "unknown" ? null : exact || said[0], from = piece || said[0];
  return { state, word: WORDS[state], title: tidy(from.title || from.text, 80), by: check ? check.by : null, at: (check || from).at, why: check && state === "fix" ? tidy(check.text, 110) : "", url: (check || from).url || "", source: sourceOf(check || from), seat: Boolean(check?.seat), unread: unread && piece?.kind !== "done" };
}

/** What stands after the word: which piece, how the check was signed and when. A fix also says why. */
export function checkText(check, names, now) {
  const title = check.title.replace(/[.…]$/, ""), when = ago(check.at, now);
  if (!check.by) return `${title}, handed in ${when}.${check.unread ? " Its checks could not be read just now." : ""}`;
  const who = check.seat ? `by ${names(check.by)}` : `signed as ${names(check.by)}`;
  if (check.state === "changed") return `${title}. The check ${who}, ${when}, was for an earlier version. The newest one waits for a check.`;
  return `${title}. Check ${who}, ${when}.${check.why && check.why !== check.title ? ` ${check.why}` : ""}`;
}
