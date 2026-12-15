"""Opt-in Git hook for a visible work pipeline; run with --install once per clone."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ENTRY_POINT = ".bc-agent/scripts/work_index_pre_commit.py"
CHECKER = ".bc-agent/scripts/work_index.py"
CONFIG = ".bc-agent/work-index.toml"
INPUTS = ("work/", ".bc-agent/AGENTS.md", CONFIG, CHECKER)
# A branch or older commit without the tracked entry point commits unchecked rather than blocked.
WRAPPER = f"#!/bin/sh\n[ -f {ENTRY_POINT} ] || exit 0\nexec python3 {ENTRY_POINT}\n"


def git(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], stdout=subprocess.PIPE, check=check)


def install() -> int:
    configured = git("config", "--get", "core.hooksPath", check=False)
    if configured.returncode != 1:
        print(f"work-index hook: not installed; core.hooksPath is configured or could not be read. "
              f"Have the existing hook run python3 {ENTRY_POINT} and propagate its exit status.", file=sys.stderr)
        return 1
    target = Path(os.fsdecode(git("rev-parse", "--git-path", "hooks/pre-commit").stdout.rstrip(b"\n")))
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o755)
    except FileExistsError:
        print(f"work-index hook: {target} already exists; left untouched. "
              f"Have it run python3 {ENTRY_POINT} and propagate its exit status.", file=sys.stderr)
        return 1
    with os.fdopen(fd, "w", encoding="utf-8") as hook:
        hook.write(WRAPPER)
    print(f"Installed {target}")
    return 0


def check_commit() -> int:
    changed = git("diff", "--cached", "--quiet", "--no-ext-diff", "--", *INPUTS, check=False)
    if changed.returncode != 1:
        return changed.returncode
    # Read the index Git supplied (including the alternate index of a path-limited commit).
    # Raw blobs avoid checkout filters, export attributes and any unstaged file or symlink.
    tree = os.fsdecode(git("write-tree").stdout.strip())
    files = git("ls-tree", "-r", "-z", tree, "--", *INPUTS).stdout
    with tempfile.TemporaryDirectory(prefix="work-index-hook-") as temp:
        snapshot = Path(temp)
        for entry in files.split(b"\0")[:-1]:
            spec, path = entry.split(b"\t", 1)
            mode, kind, oid = spec.split()
            dest = snapshot / os.fsdecode(path)
            dest.parent.mkdir(parents=True, exist_ok=True)
            if path not in (os.fsencode(CHECKER), os.fsencode(CONFIG)) and dest.suffix != ".md" and dest.name != ".gitkeep":
                continue
            if kind != b"blob" or mode not in {b"100644", b"100755"}:
                raise OSError(f"{os.fsdecode(path)}: expected a regular tracked file for the work index")
            dest.write_bytes(git("cat-file", "blob", os.fsdecode(oid)).stdout)
        return subprocess.call([sys.executable, CHECKER, "--check"], cwd=snapshot)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install", action="store_true", help="install only if no hook or core.hooksPath exists")
    args = parser.parse_args()
    try:
        os.chdir(os.fsdecode(git("rev-parse", "--show-toplevel").stdout.rstrip(b"\n")))
        return install() if args.install else check_commit()
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"work-index hook: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
