"""Checks for the synthetic dry-run sample pack in operators/_template/samples/."""

from __future__ import annotations

import json
import re
import unittest
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / "operators" / "_template" / "samples"
TRIAGE_FIXTURE = ROOT / "tests" / "fixtures" / "inbox_triage" / "messages.jsonl"

EMAIL = re.compile(r"[\w.+-]+@([\w-]+(?:\.[\w-]+)+)")
PHONE = re.compile(r"\+?\d[\d\s().-]{5,}\d")
TIME_KEYS = {"ts", "due", "start", "end"}


def read_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def parse_ts(value: str) -> datetime:
    if not value.endswith("Z"):
        raise ValueError(f"timestamp must end in Z: {value}")
    return datetime.fromisoformat(value[:-1] + "+00:00")


def real_contacts(value, key: str = "") -> list[str]:
    """Return every string that looks like a real email address or phone number."""
    found = []
    if isinstance(value, dict):
        for k, v in value.items():
            found += real_contacts(v, k)
    elif isinstance(value, list):
        for item in value:
            found += real_contacts(item, key)
    elif isinstance(value, str) and key not in TIME_KEYS:
        for match in EMAIL.finditer(value):
            if not match.group(1).lower().endswith(".invalid"):
                found.append(match.group(0))
        for match in PHONE.finditer(value):
            if sum(ch.isdigit() for ch in match.group(0)) >= 7:
                found.append(match.group(0))
    return found


class InboxSampleTests(unittest.TestCase):
    def setUp(self):
        self.rows = read_jsonl(SAMPLES / "inbox.jsonl")

    def test_has_twenty_messages(self):
        self.assertEqual(len(self.rows), 20)

    def test_shape_matches_inbox_triage_fixture(self):
        reference = read_jsonl(TRIAGE_FIXTURE)[0]
        for row in self.rows:
            with self.subTest(id=row.get("id")):
                self.assertEqual(set(row), set(reference))
                for field, ref_value in reference.items():
                    self.assertIsInstance(row[field], type(ref_value), field)
                parse_ts(row["ts"])

    def test_ids_are_unique(self):
        ids = [row["id"] for row in self.rows]
        self.assertEqual(len(ids), len(set(ids)))


class FollowupSampleTests(unittest.TestCase):
    def setUp(self):
        self.items = read_json(SAMPLES / "followups.json")

    def test_has_eight_followups_with_owner_and_due_date(self):
        self.assertEqual(len(self.items), 8)
        for item in self.items:
            with self.subTest(id=item.get("id")):
                self.assertEqual(set(item), {"id", "owner", "task", "due", "status"})
                self.assertTrue(item["owner"].strip())
                date.fromisoformat(item["due"])
                self.assertIn(item["status"], {"open", "done"})

    def test_ids_are_unique(self):
        ids = [item["id"] for item in self.items]
        self.assertEqual(len(ids), len(set(ids)))


class CalendarSampleTests(unittest.TestCase):
    def setUp(self):
        self.events = read_json(SAMPLES / "calendar.json")

    def test_has_six_valid_events(self):
        self.assertEqual(len(self.events), 6)
        for event in self.events:
            with self.subTest(id=event.get("id")):
                self.assertEqual(set(event), {"id", "title", "start", "end"})
                self.assertLess(parse_ts(event["start"]), parse_ts(event["end"]))

    def test_exactly_two_events_overlap(self):
        spans = [(e["id"], parse_ts(e["start"]), parse_ts(e["end"])) for e in self.events]
        overlapping = set()
        for i, (id_a, start_a, end_a) in enumerate(spans):
            for id_b, start_b, end_b in spans[i + 1:]:
                if start_a < end_b and start_b < end_a:
                    overlapping |= {id_a, id_b}
        self.assertEqual(len(overlapping), 2)

    def test_ids_are_unique(self):
        ids = [event["id"] for event in self.events]
        self.assertEqual(len(ids), len(set(ids)))


class NoRealContactsTests(unittest.TestCase):
    def test_sample_files_have_no_real_looking_contacts(self):
        data = {
            "inbox.jsonl": read_jsonl(SAMPLES / "inbox.jsonl"),
            "followups.json": read_json(SAMPLES / "followups.json"),
            "calendar.json": read_json(SAMPLES / "calendar.json"),
        }
        for name, content in data.items():
            with self.subTest(file=name):
                self.assertEqual(real_contacts(content), [])

    def test_check_flags_real_looking_contacts(self):
        for text in ("mail me at jane.doe@gmail.com", "call +1 415 555 0134", "ring 0912 345 678"):
            with self.subTest(text=text):
                self.assertNotEqual(real_contacts({"body": text}), [])

    def test_check_allows_invented_contacts_and_times(self):
        allowed = {
            "sender_id": "ben@example.invalid",
            "body": "Send it by Friday 5pm, room 12, 24 hours left.",
            "ts": "2026-12-01T08:12:00Z",
        }
        self.assertEqual(real_contacts(allowed), [])


if __name__ == "__main__":
    unittest.main()
