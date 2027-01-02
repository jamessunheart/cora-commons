import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


CHECKER = Path(__file__).resolve().parents[1] / "check_links.py"


class CheckLinksTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def write(self, path, content=""):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content, encoding="utf-8")

    def assert_check(self, *expected):
        result = subprocess.run(
            [sys.executable, str(CHECKER)], cwd=self.root, capture_output=True, text=True
        )
        self.assertEqual(result.stderr, "")
        self.assertEqual(result.stdout, "".join(f"{line}\n" for line in expected))
        self.assertEqual(result.returncode, 1 if expected else 0)

    def test_relative_file_directory_and_anchor(self):
        self.write("guide/index.md", "[file](next.md) [folder](../guide/) [section](next.md#part)")
        self.write("guide/next.md")
        self.assert_check()

    def test_all_missing_targets_reported_with_source_lines(self):
        self.write("guide/a.md", "# Guide\n\n[first](lost.md) and [second](lost.md?x=1#top)\n"
                   "[wrapped\nlabel](other.md)\n")
        self.write("lost.md")  # The source directory matters.
        self.write("guide/b.md", "[third](last.md)")
        self.assert_check("guide/a.md:3 -> lost.md", "guide/a.md:3 -> lost.md?x=1#top",
                          "guide/a.md:4 -> other.md", "guide/b.md:1 -> last.md")

    def test_external_and_same_document_links(self):
        self.write("doc.md", "[a](https://example.org/x) [b](http://example.org/y) "
                   "[c](mailto:a@example.org) [d](#section) [e](?view=1#top)")
        self.assert_check()

    def test_encoded_paths_queries_and_images(self):
        self.write("assets/a #?(1).png")
        self.write("doc.md", '![valid](assets/a%20%23%3F(1).png?size=1#pic "caption")\n'
                   "![missing](assets/missing%20image.png#pic)")
        self.assert_check("doc.md:2 -> assets/missing%20image.png#pic")

    def test_code_examples_do_not_mask_subsequent_links(self):
        self.write("doc.md", "````md\n```\n> [example](absent)\n````\n"
                   "> ~~~\n> ![example](absent)\n> ~~~\n"
                   "- ```md\n  [example](absent)\n  ```\n"
                   "`[example](absent)` [real](missing)\n")
        self.assert_check("doc.md:11 -> missing")

    def test_backticks_in_sibling_items_do_not_hide_a_link(self):
        self.write(
            "doc.md",
            "- Opening delimiter: `\n"
            "- Read the [syntax guide](missing.md).\n"
            "- Closing delimiter: `\n",
        )
        self.assert_check("doc.md:2 -> missing.md")

    def test_multiline_code_span_stays_within_one_list_item(self):
        self.write(
            "doc.md",
            "- Opening delimiter: `\n"
            "  [syntax guide](inside.md)\n"
            "  closing delimiter: `\n"
            "- [Real link](outside.md)\n",
        )
        self.assert_check("doc.md:4 -> outside.md")

    def test_four_space_marker_is_literal_inside_top_level_fence(self):
        self.write(
            "doc.md",
            "~~~\n    ~~~\n[example](inside.md)\n~~~\n[real](outside.md)\n~~~\n",
        )
        self.assert_check("doc.md:5 -> outside.md")

    def test_unclosed_fence_ends_with_its_list_item(self):
        # The blank line remains inside the fence. The unindented paragraph
        # ends the list item, so its link is Markdown again.
        for opening, outside_line in (("- ~~~\n", 5), ("- example\n  ~~~\n", 6)):
            with self.subTest(opening=opening):
                self.write(
                    "doc.md",
                    opening + "  [example](inside.md)\n\n  ![image](inside.png)\n"
                    "[real](outside.md)\n",
                )
                self.assert_check(f"doc.md:{outside_line} -> outside.md")

    def test_blank_line_ends_an_empty_list_item_before_a_fence(self):
        self.write("inside.md")
        self.write(
            "doc.md",
            "-\n\n  ~~~\n[example](inside.md)\n  ~~~\n[real](outside.md)\n\n",
        )
        self.assert_check("doc.md:6 -> outside.md")

    def test_nonempty_list_item_keeps_its_fence_after_blank_lines(self):
        for start, outside_line in (("- text\n", 6), ("-\n  text\n", 7)):
            with self.subTest(start=start):
                self.write(
                    "doc.md",
                    start + "\n\n  ~~~\n  [example](inside.md)\n[real](outside.md)\n",
                )
                self.assert_check(f"doc.md:{outside_line} -> outside.md")

    def test_trailing_slash_requires_a_directory(self):
        (self.root / "folder").mkdir()
        self.write("existing.md")
        for slash in ("/", "%2F?view=1#top"):
            with self.subTest(slash=slash):
                self.write("doc.md", f"[good](folder{slash})\n[bad](existing.md{slash})\n")
                self.assert_check(f"doc.md:2 -> existing.md{slash}")

    def test_list_paragraph_continuation_before_unclosed_fence(self):
        self.write(
            "doc.md",
            "- first line\ncontinued text\n  ~~~\n"
            "  [example](inside.md)\n[real](outside.md)\n",
        )
        self.assert_check("doc.md:5 -> outside.md")

    def test_nested_list_paragraph_continuation_in_block_quote(self):
        self.write(
            "doc.md",
            "> - item\n>   - inner\n> continued paragraph\n"
            ">     ~~~\n>     [example](inside.md)\n> [real](outside.md)\n",
        )
        self.assert_check("doc.md:6 -> outside.md")

    def test_thematic_break_before_indented_fence(self):
        for rule in ("- - -", "  *  * *  ", "_\t_\t_"):
            with self.subTest(rule=rule):
                self.write(
                    "doc.md",
                    f"{rule}\n\n  ~~~\n[example](inside.md)\n  ~~~\n[real](outside.md)\n",
                )
                self.assert_check("doc.md:6 -> outside.md")

    def test_prunes_dependencies_and_virtual_environments_at_any_depth(self):
        for folder in [".git", "docs/node_modules", ".venv", "vendor/venv", "custom-env"]:
            self.write(f"{folder}/doc.md", "[broken](missing)")
        self.write("custom-env/pyvenv.cfg")
        self.write(".github/doc.md", "[real](missing)")
        self.assert_check(".github/doc.md:1 -> missing")

    def test_reference_definitions_and_angle_destinations(self):
        self.write("local file.md")
        self.write("doc.md", "[guide][here] and ![chart][image]\n\n"
                   "  [here]: <local file.md>\n[image]: <missing chart.png>\n")
        self.assert_check("doc.md:4 -> missing chart.png")


if __name__ == "__main__":
    unittest.main()
