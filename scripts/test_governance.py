"""Exercise the public gates against disposable repositories."""
from pathlib import Path
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SQL = Path("src/main/resources/db/migration")
JAVA = Path("src/main/java/db/migration")


class GovernanceTest(unittest.TestCase):
    def run_cmd(self, *cmd, check=True):
        return subprocess.run(cmd, cwd=self.root, check=check, capture_output=True, text=True)

    def git(self, *args):
        return self.run_cmd("git", *args).stdout.strip()

    def commit(self):
        self.git("add", ".")
        self.git("commit", "-qm", "fixture")
        return self.git("rev-parse", "HEAD")

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        self.git("config", "user.name", "fixture")
        self.git("config", "user.email", "test@example.invalid")
        self.sql = self.root / SQL
        self.sql.mkdir(parents=True)
        (self.root / JAVA).mkdir(parents=True)
        self.java = self.root / JAVA / "V7__legacy.java"
        self.java.write_text("legacy")
        self.old = self.sql / "V1__old.sql"
        self.old.write_text("SELECT 1;")
        self.base = self.commit()

    def test_migration_policy(self):
        def validate(ok):
            result = self.run_cmd("python3", HERE / "check-migrations.py", self.base, check=False)
            self.assertEqual(result.returncode == 0, ok, result.stderr)

        (self.sql / "V202612311201__first.sql").write_text("SELECT 1;")
        validate(True)
        for name in ("V10__new.sql", "V202602301200__bad.sql", "V202612311201__collision.sql",
                     "V2026123112010__long.sql", "R__repeat.sql"):
            with self.subTest(name=name):
                path = self.sql / name
                path.write_text("SELECT 2;")
                validate(False)
                path.unlink()
        self.old.write_text("SELECT 2;")
        validate(False)
        self.old.unlink()
        validate(False)
        self.git("restore", ".")
        self.java.unlink()
        validate(False)

    def test_merge_states(self):
        def probe(expected):
            result = self.run_cmd("bash", HERE / "check-merge-safety.sh", check=False)
            if expected is None:
                self.assertNotEqual(0, result.returncode)
                self.assertNotIn("MERGE_CHECK=", result.stdout)
            else:
                self.assertEqual(0, result.returncode, result.stderr)
                self.assertIn("MERGE_CHECK=" + expected, result.stdout)
            return result.stdout

        probe(None)
        ref = "refs/remotes/origin/main"
        self.git("update-ref", ref, self.base)
        probe("CLEAN")
        (self.sql / "V202701010101__main.sql").write_text("""
          --
          CREATE TABLE IF NOT EXISTS `db`.`Orders` (id int);
          DROP TEMPORARY TABLE IF EXISTS t1, `t2`;
          UPDATE low_priority items SET id=1;
          DELETE FROM log_table;
        """)
        (self.root / "shared").write_text("main")
        self.git("update-ref", ref, self.commit())
        self.git("checkout", "-q", "--detach", self.base)
        other = self.sql / "V202701010102__other.sql"
        other.write_text("/* DROP TABLE orders */ UPDATE other SET x='DELETE FROM items';")
        self.commit()
        probe("SAFE_TO_SYNC")
        other.write_text("AlTeR\nTABLE `orders` ADD x int; DELETE t FROM T2 t; DROP TABLE items; UPDATE log_table SET x=2;")
        self.commit()
        result = probe("NEED_REVIEW")
        for table in ("orders", "t2", "items", "log_table"):
            self.assertIn(table, result)
        other.unlink()
        (self.root / "shared").write_text("branch")
        self.commit()
        self.assertIn("shared", probe("NEED_REVIEW"))

    def test_confirmation_budget(self):
        for lines in (50, 51):
            (self.root / "06-high-risk-confirm.md").write_text("\n".join(["line"] * lines))
            result = self.run_cmd("bash", HERE / "check-doc-budget.sh", self.root, check=False)
            self.assertEqual(result.returncode, int(lines > 50))
