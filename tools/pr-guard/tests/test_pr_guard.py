"""Real commits with made-up data in a temporary repository.

Made-up private values are joined from pieces, so this file does not trigger the guard itself.
"""

import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.dont_write_bytecode = True
import pr_guard

MEMBER = ("sakda1306", "sakda130646@gmail.com")
CO_AUTHOR = "Co-Authored" + "-By"
STRANGER = ("Some Helper", "helper@example.com")
PHONE = "08" + "2-765-4321"
TAILSCALE = "100." + "101.102.103"
LAN = "192.168." + "7.8"
STUDENT = "123456" + "789012-3"
DB_URL = "postgresql://admin:" + "hunter22@db.example.com/app"


class Repo(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name) / "repo"
        self.root.mkdir()
        old = os.getcwd()
        os.chdir(self.root)
        self.addCleanup(os.chdir, old)
        self.git("init", "-q", "-b", "develop")
        self.git("config", "core.autocrlf", "false")
        self.commit({"docs/start.md": "start\n"}, "docs: start")
        self.git("switch", "-q", "-c", "work")

    def git(self, *args, who=MEMBER, committer=None):
        name, email = committer or who
        env = {
            **os.environ,
            "GIT_AUTHOR_NAME": who[0],
            "GIT_AUTHOR_EMAIL": who[1],
            "GIT_COMMITTER_NAME": name,
            "GIT_COMMITTER_EMAIL": email,
            "GIT_CONFIG_GLOBAL": os.devnull,
        }
        done = subprocess.run(["git", *args], env=env, capture_output=True, check=True)
        return done.stdout.decode()

    def write(self, files):
        for name, data in files.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data if isinstance(data, bytes) else data.encode())
            self.git("add", "-f", "--", name)

    def commit(self, files, message="feat(ai): change", **who):
        self.write(files)
        self.git("commit", "-q", "--allow-empty", "-m", message, **who)

    def problems(self, title="", body=""):
        return pr_guard.check(["work", "--not", "develop"], title, body)[1]

    def assert_blocked(self, words, **pr):
        found = self.problems(**pr)
        self.assertTrue(any(words in p for p in found), found)
        return found


class Clean(Repo):
    def test_normal_work_passes(self):
        self.commit({"ai/a.py": "x = 1\n", "ai/.env.example": "HOST=192.168.1.100\n"})
        self.commit({"web/ชื่อไทย.md": "ข้อความ\n"}, "docs(web): เอกสาร")
        self.assertEqual(self.problems("feat(ai): change", "## What\n- a change"), [])

    def test_numbers_that_only_look_private_pass(self):
        lines = "0.8123456789\nsha 0812345678ab\n1.100.64.0.1.2\n1766563200000\npostgresql://u:p"
        self.commit({"a/b.txt": lines + "@localhost:5432/x\n"})
        self.assertEqual(self.problems(), [])

    def test_merge_on_the_website_passes(self):
        self.commit({}, "Merge pull request", committer=("GitHub", "noreply@github.com"))
        self.assertEqual(self.problems(), [])

    def test_approved_file_and_deletion_pass(self):
        self.commit({"docs/Gantt.xlsx": b"PK\0\0"})
        self.assertEqual(self.problems(), [])
        self.git("switch", "-q", "develop")
        self.commit({"docs/old.pdf": b"%PDF\0"})
        self.git("switch", "-q", "work")
        self.git("merge", "-q", "develop", "-m", "merge develop")
        self.git("rm", "-q", "docs/old.pdf")
        self.commit({}, "docs: remove the file")
        self.assertEqual(self.problems(), [])


class People(Repo):
    def test_unknown_author(self):
        self.commit({"a/b.txt": "x\n"}, who=STRANGER, committer=MEMBER)
        self.assertEqual(len(self.assert_blocked("the author is not")), 1)

    def test_unknown_committer(self):
        self.commit({"a/b.txt": "x\n"}, committer=STRANGER)
        self.assert_blocked("the committer is not")

    def test_other_name_with_the_email_of_a_member(self):
        self.commit({"a/b.txt": "x\n"}, who=(STRANGER[0], MEMBER[1]))
        self.assert_blocked("the author is not")

    def test_author_cannot_pose_as_the_website(self):
        self.commit({"a/b.txt": "x\n"}, who=("GitHub", "noreply@github.com"))
        self.assert_blocked("the author is not")

    def test_co_author_line(self):
        for key in (CO_AUTHOR, CO_AUTHOR.lower(), "Assisted-by"):
            with self.subTest(key):
                self.commit({}, f"feat: x\n\n{key}: {STRANGER[0]} <{STRANGER[1]}>")
                self.assert_blocked("'...-by:' line")
                self.git("reset", "-q", "--hard", "develop")

    def test_tool_note(self):
        self.commit({}, "feat: x\n\nGenerated " + "with Some Tool")
        self.assert_blocked("generator tool")

    def test_pr_title_and_description(self):
        self.assert_blocked("PR title", title="Generated " + "with Some Tool")
        self.assert_blocked("PR title", body=f"text\r\n\r\n{CO_AUTHOR}: X <x@example.com>\r\n")

    def test_local_terms(self):
        (self.root / ".git/info").mkdir(exist_ok=True)
        (self.root / ".git/info/blocked-terms").write_text("# words\nsometool\n")
        self.commit({"a/b.txt": "made by SomeTool\n", "SomeTool/x.md": "x\n"}, "feat: sometool")
        found = self.assert_blocked("blocked term in its path")
        self.assertEqual(len(found), 3, found)


class Files(Repo):
    def test_files_that_are_never_allowed(self):
        names = [".env", "ai/.env", "ai/prod.env", "web/.env.local", "a/key.pem", "ai/take_01.bin"]
        names += ["ai/scores.CSV", "ai/model.safetensors", "ai/best.pt", "data.zip", "a/run.log"]
        names += [".sometool/settings.json", "ai/.sometool/notes.md", "TOOL.md"]
        self.commit({n: "x\n" for n in names})
        found = self.problems()
        for name in names:
            with self.subTest(name):
                self.assertTrue(any(repr(name) in p for p in found))

    def test_images_pass(self):
        self.commit({"docs/plot.PNG": b"\x89PNG\0", "web/public/room.webp": b"RIFF\0"})
        self.assertEqual(self.problems(), [])

    def test_documents_need_approval(self):
        self.commit({"docs/signed.pdf": b"%PDF\0", "docs/ลายเซ็น.DOCX": b"PK\0"})
        self.assertEqual(sum("needs approval" in p for p in self.problems()), 2)

    def test_binary_with_another_ending(self):
        self.commit({"ai/notes.txt": b"PK\x03\x04\0\0"})
        self.assert_blocked("binary file")

    def test_file_deleted_in_a_later_commit(self):
        self.commit({"ai/.env": "x\n"})
        self.git("rm", "-q", "ai/.env")
        self.commit({}, "fix: remove it")
        self.assert_blocked("'ai/.env'")

    def test_renamed_into_place(self):
        self.commit({"ai/a.txt": "x\n"})
        self.git("mv", "ai/a.txt", "ai/a.csv")
        self.commit({}, "refactor: rename")
        self.assert_blocked("'ai/a.csv'")


class Content(Repo):
    def test_private_values(self):
        cases = {
            "phone number": PHONE,
            "Tailscale address": TAILSCALE,
            "LAN address": LAN,
            "student ID": STUDENT,
            "password in a URL": DB_URL,
        }
        for rule, value in cases.items():
            with self.subTest(rule):
                self.commit({"docs/ก ข.md": f"one\ntwo {value}\n"})
                found = self.assert_blocked(f"line 2: {rule}")
                self.assertNotIn(value, "".join(found))
                self.git("reset", "-q", "--hard", "develop")

    def test_value_removed_in_a_later_commit(self):
        self.commit({"a/b.md": f"{PHONE}\n"})
        self.commit({"a/b.md": "removed\n"})
        self.assert_blocked("phone number")

    def test_old_lines_are_not_reported_again(self):
        self.git("switch", "-q", "develop")
        self.commit({"a/b.md": f"{PHONE}\nsecond\n"})
        self.git("switch", "-q", "work")
        self.git("merge", "-q", "develop")
        self.commit({"a/b.md": f"{PHONE}\nchanged\n"})
        self.assertEqual(self.problems(), [])

    def test_value_added_while_merging(self):
        self.commit({"a/b.md": "work\n"})
        self.git("switch", "-q", "develop")
        self.commit({"a/b.md": "develop\n"})
        self.git("switch", "-q", "work")
        with self.assertRaises(subprocess.CalledProcessError):
            self.git("merge", "-q", "develop")
        self.commit({"a/b.md": f"both\n{PHONE}\n"}, "merge develop")
        self.assert_blocked("line 2: phone number")


class Hook(Repo):
    def setUp(self):
        super().setUp()
        self.remote = Path(self.tmp.name) / "remote.git"
        subprocess.run(["git", "init", "-q", "--bare", str(self.remote)], check=True)
        self.git("remote", "add", "origin", str(self.remote))
        self.git("push", "-q", "origin", "develop")
        with contextlib.redirect_stdout(io.StringIO()):
            pr_guard.install()

    def on_remote(self):
        done = subprocess.run(
            ["git", "-C", str(self.remote), "branch", "--list", "work"],
            check=True,
            capture_output=True,
        )
        return bool(done.stdout.strip())

    def test_clean_push_goes_through(self):
        self.commit({"a/b.txt": "x\n"})
        self.git("push", "-q", "origin", "work")
        self.assertTrue(self.on_remote())
        self.git("push", "-q", "origin", "--delete", "work")
        self.assertFalse(self.on_remote())

    def test_bad_push_sends_nothing(self):
        self.commit({"a/.env": "x\n"})
        with self.assertRaises(subprocess.CalledProcessError):
            self.git("push", "-q", "origin", "work")
        self.assertFalse(self.on_remote())

    def test_hook_of_another_tool_is_kept(self):
        hook = self.root / ".git/hooks/pre-push"
        hook.write_text("#!/bin/sh\necho other\n")
        with self.assertRaises(SystemExit):
            pr_guard.install()
        self.assertIn("echo other", hook.read_text())


if __name__ == "__main__":
    unittest.main()
