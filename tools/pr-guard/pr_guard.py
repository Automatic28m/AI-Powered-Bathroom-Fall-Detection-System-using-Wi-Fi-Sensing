"""Stops private data and unknown authors before they are merged. Standard library only.

  python pr_guard.py HEAD --not origin/develop   check the commits of a branch (git rev-list syntax)
  python pr_guard.py --install                   install the pre-push hook in this clone

Every commit is checked, not only the last state: a file that is added and deleted again stays in
the history. Findings name the place and the rule, never the value, because CI logs are public.
API keys and tokens are the job of Gitleaks, which runs next to this script.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path, PurePosixPath

HERE = Path(__file__).resolve().parent

# Any "<something>-by:" line. The team does not use such lines, so none is allowed.
TRAILER = re.compile(r"^\s*[\w-]+-by\s*:", re.IGNORECASE | re.MULTILINE)
TOOL_NOTE = re.compile(r"\bgenerated\s+with\b|\U0001f916", re.IGNORECASE)

CONTENT_RULES = {
    "Tailscale address": re.compile(
        r"(?<![\d.])100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}(?![\d.])"
    ),
    "LAN address": re.compile(r"(?<![\d.])192\.168\.\d{1,3}\.\d{1,3}(?![\d.])"),
    "phone number": re.compile(r"(?<![\w.+-])0[689]\d-?\d{3}-?\d{4}(?![\w.-])"),
    "student ID": re.compile(r"(?<![\w-])\d{12}-\d(?![\w-])"),
    "password in a URL": re.compile(
        r"\w+://[^\s/:@'\"]+:(?!\$\{?\w)[^\s/@'\"]+@(?!localhost\b|127\.0\.0\.1\b)", re.IGNORECASE
    ),
}


def git(*args):
    return subprocess.run(["git", *args], check=True, stdout=subprocess.PIPE).stdout


def text(data):
    return data.decode("utf-8", errors="replace")


def load_config():
    return json.loads((HERE / "config.json").read_text(encoding="utf-8"))


def local_terms():
    """Extra patterns of this computer, one per line. The file is inside .git, so it is never
    published."""
    path = Path(text(git("rev-parse", "--git-path", "info/blocked-terms")).strip())
    if not path.is_file():
        return []
    lines = [line.strip() for line in path.read_text(encoding="utf-8").splitlines()]
    return [re.compile(line, re.IGNORECASE) for line in lines if line and line[0] != "#"]


# ---------------------------------------------------------------------------- the rules
def check_text(value, terms):
    """Problems of a commit message or of the title and description of a PR."""
    found = []
    if TRAILER.search(value):
        found.append("has a '...-by:' line")
    if TOOL_NOTE.search(value):
        found.append("has a note of a generator tool")
    if any(t.search(value) for t in terms):
        found.append("has a blocked term")
    return found


def check_path(path, config, terms):
    """Problem of a file that was added or changed, or None."""
    if any(t.search(path) for t in terms):
        return "has a blocked term in its path"
    if path in config["approved_files"]:
        return None
    parts = PurePosixPath(path).parts
    if any(p.startswith(".") and p not in config["dot_names"] for p in parts):
        return "is a hidden file or in a hidden folder"
    if path.lower().endswith(tuple(config["forbidden_suffixes"])):
        return "is a data, key or archive file"
    if path.lower().endswith(tuple(config["approval_suffixes"])):
        return "needs approval: look inside, then add it to approved_files"
    if len(parts) == 1 and path not in config["root_files"]:
        return "is a new file in the top folder: move it or add it to root_files"
    return None


def check_line(line, config, terms):
    found = []
    for name, pattern in CONTENT_RULES.items():
        if any(m.group() not in config["example_values"] for m in pattern.finditer(line)):
            found.append(name)
    if any(t.search(line) for t in terms):
        found.append("blocked term")
    return found


# ------------------------------------------------------------------------- reading Git
def changed_files(commit):
    """Files that the commit adds or changes. For a merge: only what differs from every parent."""
    out = git(
        "diff-tree", "--root", "-r", "-c", "-z", "--no-commit-id", "--name-only", "--no-renames",
        "--diff-filter=d", commit,
    )  # fmt: skip
    return [text(p) for p in out.split(b"\0") if p]


def is_binary(commit, path):
    return b"\0" in git("cat-file", "blob", f"{commit}:{path}")[:8000]


def added_lines(commit, path):
    """(line number, text) of the lines that the commit adds to one file."""
    patch = text(
        git(
            "show",
            "--format=",
            "--unified=0",
            "--no-color",
            "--no-ext-diff",
            "--no-textconv",
            "--no-renames",
            "--diff-merges=combined",
            commit,
            "--",
            f":(literal){path}",
        )
    )
    number, columns = 0, 0
    for line in patch.split("\n"):
        header = re.match(r"(@@+) .*?\+(\d+)(?:,\d+)? @@", line)
        if header:
            columns, number = len(header.group(1)) - 1, int(header.group(2))
        elif columns and "-" not in line[:columns]:
            if "+" in line[:columns]:
                yield number, line[columns:]
            number += 1


def is_submodule(commit, path):
    return git("ls-tree", commit, "--", f":(literal){path}").startswith(b"160000")


def check_commit(commit, config, terms):
    fields = text(git("show", "-s", "--format=%an%x00%ae%x00%cn%x00%ce%x00%B", commit))
    author, author_email, committer, committer_email, message = fields.split("\0", 4)
    where = commit[:9]
    names = set(config["author_names"])
    emails = {e.lower() for e in config["author_emails"]}
    if author not in names or author_email.lower() not in emails:
        yield f"{where}: the author is not a team member of config.json"
    # GitHub itself is the committer of a merge made on the website.
    website = (committer, committer_email) == ("GitHub", "noreply@github.com")
    if not website and (committer not in names or committer_email.lower() not in emails):
        yield f"{where}: the committer is not a team member of config.json"
    for problem in check_text(f"{author}\n{committer}\n{message}", terms):
        yield f"{where}: the commit message {problem}"
    for path in changed_files(commit):
        problem = check_path(path, config, terms)
        if problem:
            yield f"{where}: {path!r} {problem}"
            continue
        if path in config["approved_files"]:
            continue
        if is_submodule(commit, path):
            yield f"{where}: {path!r} is a link to another repository"
            continue
        if path.lower().endswith(tuple(config["media_suffixes"])):
            continue
        if is_binary(commit, path):
            yield f"{where}: {path!r} is a binary file with an unknown ending"
            continue
        for number, line in added_lines(commit, path):
            for name in check_line(line, config, terms):
                yield f"{where}: {path!r} line {number}: {name}"


def check(revisions, title="", body=""):
    config, terms = load_config(), local_terms()
    commits = text(git("rev-list", "--reverse", *revisions)).split()
    problems = [f"the PR title or description {p}" for p in check_text(f"{title}\n{body}", terms)]
    for commit in commits:
        problems += check_commit(commit, config, terms)
    return commits, problems


# ------------------------------------------------------------------------ command line
def install():
    hooks = Path(text(git("rev-parse", "--git-path", "hooks")).strip())
    hooks.mkdir(parents=True, exist_ok=True)
    target, source = hooks / "pre-push", HERE / "hooks" / "pre-push"
    if target.exists() and "pr_guard.py" not in target.read_text(encoding="utf-8"):
        raise SystemExit(f"{target} exists and is not ours: add the check by hand")
    copy = hooks / "pr-guard"
    copy.mkdir(exist_ok=True)
    for name in ("pr_guard.py", "config.json"):
        shutil.copyfile(HERE / name, copy / name)
    shutil.copyfile(source, target)
    target.chmod(0o755)
    print(f"installed {target}")


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    if argv == ["--install"]:
        install()
        return 0
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("revisions", nargs=argparse.REMAINDER, help="as for git rev-list")
    revisions = parser.parse_args(argv).revisions
    if not revisions:
        parser.error("name the commits, for example: HEAD --not origin/develop")
    title, body = os.environ.get("PR_TITLE", ""), os.environ.get("PR_BODY", "")
    commits, problems = check(revisions, title, body)
    for problem in problems:
        print("BLOCKED", problem)
    print(f"{len(commits)} commits checked, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
