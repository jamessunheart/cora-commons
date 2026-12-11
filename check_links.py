"""Check relative Markdown link and image destinations below the working directory."""

import os
import re
from bisect import bisect_right
from pathlib import Path
from urllib.parse import unquote


SKIP_DIRS = {
    ".git", ".venv", "venv", ".tox", ".nox", ".pytest_cache",
    "node_modules", "site-packages", "__pypackages__",
}
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
QUOTE = re.compile(r"^(?: {0,3}>[ \t]?)+")
QUOTE_MARKER = re.compile(r"^ {0,3}> ?")
LIST_MARKER = re.compile(r"^ {0,3}(?:[-+*]|[0-9]{1,9}[.)])( +|$)")
THEMATIC_BREAK = re.compile(r"^ {0,3}([-*_])(?: *\1){2,} *$")
ATX_HEADING = re.compile(r"^ {0,3}#{1,6}(?: |$)")
SETEXT_UNDERLINE = re.compile(r"^ {0,3}(?:=+|-+) *$")
TOKEN = re.compile(r"\\[^\w\s]|`+|\[|\]")
REFERENCE = re.compile(r"^ {0,3}\[(?:\\.|[^\]\\\n])+\]:[ \t]*(?:\n[ \t]*)?", re.MULTILINE)
ANGLE_TARGET = re.compile(r"<((?:\\.|[^<>\\\n])*)>")
TITLE = re.compile(r'''\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\))''')


def continue_containers(line, containers, *, awaiting_item_content):
    """Strip each continuing block quote or list indent, from outermost to innermost."""
    for index, prefix in enumerate(containers):
        if prefix == ">":
            quote = QUOTE_MARKER.match(line)
            if not quote:
                return line, index
            line = line[quote.end():]
        elif awaiting_item_content and index == len(containers) - 1 and not line.strip(" \t\r\n"):
            # A marker-only line used the item's one allowed initial blank line.
            return line, index
        elif line.startswith(prefix):
            line = line[len(prefix):]
        elif line.strip():  # A blank line can remain inside a list item.
            return line, index
    return line, len(containers)


def open_containers(line, *, interrupting_paragraph):
    """Return the remaining text and the list/quote prefixes opened on this line."""
    opened = []
    while True:
        quote = QUOTE_MARKER.match(line)
        if quote:
            opened.append(">")
            line = line[quote.end():]
            continue
        if THEMATIC_BREAK.match(line):
            break
        item = LIST_MARKER.match(line)
        if not item:
            break
        if interrupting_paragraph and not opened:
            # A list interrupting a paragraph needs content and, if ordered,
            # must start at one.
            marker = item.group().strip()
            if not line[item.end():].strip() or (marker[0].isdigit() and int(marker[:-1]) != 1):
                break
        # Five or more spaces after a list marker leave indented code in the item.
        padding = len(item[1])
        if padding > 4 or not line[item.end():].strip():
            padding = 1
        width = item.start(1) + padding
        opened.append(" " * width)
        line = line[width:]
    return line, opened


def inline_lines(source):
    """Yield each source line and whether it continues the preceding paragraph.

    Fenced examples yield blank lines so diagnostics keep their source line numbers.
    """
    fence = ""
    containers = []
    awaiting_item_content = False
    in_paragraph = False
    for line in source:
        # Measure indentation in columns while preserving tabs in link destinations.
        content, kept = continue_containers(
            line.expandtabs(4), containers, awaiting_item_content=awaiting_item_content
        )
        same_container = kept == len(containers)
        if fence and same_container:
            marker = FENCE.match(content)
            if marker and marker[1].startswith(fence) and not marker[2].strip(" \t"):
                fence = ""
            yield "\n", False
            continue

        content, opened = open_containers(
            content, interrupting_paragraph=in_paragraph and same_container
        )
        # Enclosing items already contain the nested list or quote.
        awaiting_item_content = bool(opened and opened[-1] != ">" and not content.strip(" \t\r\n"))
        marker = FENCE.match(content)
        if marker and (marker[1][0] == "~" or "`" not in marker[2]):
            containers[kept:] = opened
            fence = marker[1]
            in_paragraph = False
            yield "\n", False
        else:
            fence = ""
            continuing = in_paragraph and not opened
            paragraph_text = (
                bool(content.strip())
                and not THEMATIC_BREAK.match(content)
                and not ATX_HEADING.match(content)
                and not (continuing and same_container and SETEXT_UNDERLINE.match(content))
                and (continuing or not content.startswith("    "))
            )
            # A paragraph continuation can omit some or all list indentation
            # and quote markers. Keep them for the next line's indentation check.
            continues_paragraph = continuing and paragraph_text
            if not continues_paragraph:
                containers[kept:] = opened
            in_paragraph = paragraph_text
            yield line, continues_paragraph


def paragraphs(source):
    """Yield the starting line and text of each paragraph outside fences."""
    lines = []
    for number, (line, continues_paragraph) in enumerate(inline_lines(source), 1):
        if lines and not continues_paragraph:
            yield number - len(lines), "".join(lines)
            lines = []
        line = QUOTE.sub("", line, count=1)
        if line.strip():
            lines.append(line)
    if lines:
        yield number - len(lines) + 1, "".join(lines)


def destination(text, start):
    """Read an angle-bracketed or bare destination, allowing balanced parentheses."""
    if text.startswith("<", start):
        match = ANGLE_TARGET.match(text, start)
        if match:
            return match[1], match.end()
        return "", start

    end = start
    depth = 0
    while end < len(text) and not text[end].isspace():
        char = text[end]
        if char == "\\" and end + 1 < len(text):
            end += 2
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            if depth == 0:
                break
            depth -= 1
        end += 1
    return text[start:end], end


def links(text):
    """Yield source offsets and original targets for inline links and definitions."""
    brackets = []
    pos = 0
    while token := TOKEN.search(text, pos):
        pos = token.end()
        char = token.group()
        if char.startswith("`"):
            closer = re.search(r"(?<!`)" + char + r"(?!`)", text[pos:])
            if closer:
                pos += closer.end()
        elif char == "[":
            line_start = text.rfind("\n", 0, token.start()) + 1
            if token.start() - line_start <= 3 and (definition := REFERENCE.match(text, line_start)):
                target, pos = destination(text, definition.end())
                if target:
                    yield token.start(), target
            else:
                brackets.append(token.start())
        elif char == "]" and brackets:
            opening = brackets.pop()
            if not text.startswith("(", pos):
                continue
            start = pos + 1
            while start < len(text) and text[start].isspace():
                start += 1
            target, end = destination(text, start)
            title = TITLE.match(text, end)
            if title:
                end = title.end()
            while end < len(text) and text[end].isspace():
                end += 1
            if text.startswith(")", end):
                yield opening, target
                pos = end + 1


def markdown_files(root):
    for directory, dirs, files in os.walk(root):
        folder = Path(directory)
        if "pyvenv.cfg" in files:
            dirs.clear()
            continue
        dirs[:] = sorted(name for name in dirs if name not in SKIP_DIRS)
        for name in sorted(files):
            if name.endswith(".md"):
                yield folder / name


def check_links(root):
    for source in markdown_files(root):
        with source.open(encoding="utf-8") as stream:
            for first, paragraph in paragraphs(stream):
                newlines = [m.start() for m in re.finditer("\n", paragraph)]
                for offset, target in links(paragraph):
                    # Split before decoding so %23 and %3F can name actual files.
                    url = re.sub(r"\\([^\w\s])", r"\1", target)
                    path = re.split(r"[?#]", url, maxsplit=1)[0]
                    if not path or re.match(r"^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|/)", path):
                        continue
                    decoded_path = unquote(path)
                    resolved = source.parent / decoded_path
                    exists = resolved.is_dir() if decoded_path.endswith("/") else resolved.exists()
                    if not exists:
                        line = first + bisect_right(newlines, offset)
                        yield f"{source.relative_to(root).as_posix()}:{line} -> {target}"


def main():
    status = 0
    for broken in check_links(Path.cwd()):
        print(broken)
        status = 1
    return status


if __name__ == "__main__":
    raise SystemExit(main())
