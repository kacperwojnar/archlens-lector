"""Claude Code of this computer, for Lector on the invented one: signed in as its owner, and with a limit on how often it is asked."""
import os
import subprocess
import sys
from pathlib import Path

count = Path(os.environ["EVAL_COUNT"])
if "-p" in sys.argv:
    with count.open("a+") as f:
        f.write("x")
    if count.stat().st_size > int(os.environ.get("EVAL_MOST", "60")):
        sys.exit("The evaluation has asked often enough (EVAL_MOST).")
env = {**os.environ, "HOME": os.environ["EVAL_HOME"], "USERPROFILE": os.environ.get("EVAL_PROFILE", os.environ["EVAL_HOME"])}
argv = [os.environ["EVAL_CLAUDE"], *sys.argv[1:]]
if os.name == "posix":  # become it, so that stopping this program stops the real one too
    os.execve(argv[0], argv, env)
sys.exit(subprocess.run(argv, env=env).returncode)
