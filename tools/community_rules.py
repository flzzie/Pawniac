"""Merge into a fresh Realtime Database rules export.
python3 tools/community_rules.py current.json updated.json
Review the diff and publish updated.json in Firebase before rollout.
"""
import json
import sys
from pathlib import Path

admin = "auth != null && root.child('hb/admins').child(auth.uid).val() === true"
valid = "($id === 'insta' || $id === 'youtube')"
read = "auth != null"
community = {
    "starts": {".read": read, "$id": {
        ".write": f"{admin} && {valid} && !data.exists() && newData.exists()",
        ".validate": "newData.isNumber() && newData.val() > 0 && newData.val() <= now"
    }},
    "grants": {"$user": {".read": read, "$id": {
        ".write": f"{admin} && {valid} && !data.exists() && newData.exists() && "
                  "root.child('hb/communityAwards/starts').child($id).exists() && "
                  "root.child('hb/account').child($user).child('uid').exists()",
        ".validate": "newData.val() === now"
    }}}
}
notice = (f"({admin} && !data.exists() && ($key === 'zz_og_insta' || $key === 'zz_og_youtube') && "
          "newData.child('t').val() === 'award' && newData.child('l').val() === 'achievements' && "
          "newData.child('ts').val() === now)")

def merge(doc):
    hb = doc["rules"]["hb"]
    if hb.setdefault("communityAwards", community) != community:
        raise ValueError("Existing communityAwards rules differ. Review before merging.")
    key = hb["notif"]["$user"]["$key"]
    if notice not in key[".write"]:
        key[".write"] = "(" + key[".write"] + ") || " + notice
    return doc

if __name__ == "__main__":
    src, dst = sys.argv[1:]
    result = merge(json.loads(Path(src).read_text(encoding="utf-8-sig")))
    with open(dst, "x", encoding="utf8") as f:
        json.dump(result, f, indent=2)
        f.write("\n")
