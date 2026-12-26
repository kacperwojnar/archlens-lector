"""python lector/conversations: how many conversations are found, and where. No text of any of them."""
import sys
import time
from pathlib import Path

sys.path[0] = str(Path(__file__).resolve().parents[1])  # started as a folder: its own files are not modules by themselves

import beside  # noqa: E402, F401
from conversations import chats  # noqa: E402

began = time.monotonic()
for row in chats.report():
    print(f"{row['source']:8} {row['found']:6}")
    for trouble in row["problems"]:
        print(f"         could not read {trouble['place'] or row['source']}: {trouble['why']}")
print(f"all      {len(chats.list_chats()):6}   ({time.monotonic() - began:.1f} s)")
print("looked at:")
for place in chats._places():
    print("  " + place)
