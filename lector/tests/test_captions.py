"""The words under a slide: a choice of the person, but never silence without words."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

PAGE = (Path(__file__).resolve().parents[1] / "index.html").read_text(encoding="utf-8")


@pytest.mark.parametrize("chosen, sound, lesson, voice, shown", [
    (True, True, "pl", True, True),    # read aloud, and the words stand there too
    (False, True, "pl", True, False),  # turned off: the voice is enough
    (False, False, "pl", True, True),  # nobody reads
    (False, True, "pl", False, True),  # this browser has no voice for the language
    (False, True, "en", True, True),   # a lesson in another language than the page
])
def test_when_the_words_of_a_lesson_show(chosen, sound, lesson, voice, shown):
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    rule = re.search(r"^function ccOn\(\)\{.*\}$", PAGE, re.M).group(0)
    script = f"const cfg={json.dumps({'cc': chosen, 'sound': sound, 'lang': 'pl'})},L={json.dumps({'lang': lesson})},canVoice=()=>{json.dumps(voice)};{rule};console.log(ccOn())"
    out = subprocess.run([node, "-e", script], capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert out.stdout.strip() == json.dumps(shown), out.stderr[-400:]


def test_captions_are_on_until_someone_turns_them_off():
    assert "cc:true" in re.search(r"^const CFG0=.*$", PAGE, re.M).group(0)
