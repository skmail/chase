#!/usr/bin/env python3
"""Snapshot the working tree before an agent edits a file, so no edit can lose earlier work.
Shared by Antigravity (PreToolUse edit_file/write_file; stdin has workspacePaths) and Claude Code
(PreToolUse Edit|Write, Stop; stdin has cwd). Fail-open: it never blocks a tool and prints {} (allow)."""
import json, os, subprocess, sys

def main():
    try: data = json.loads(sys.stdin.read() or '{}')
    except Exception: data = {}
    roots = list(data.get('workspacePaths') or []) + [data.get('cwd') or '', os.getcwd()]
    for r in roots:
        snap = os.path.join(r, 'tools', 'harness', 'snap.mjs') if r else ''
        if snap and os.path.isfile(snap):
            tool = (data.get('toolCall') or {}).get('name') or data.get('tool_name') or data.get('hook_event_name') or 'hook'
            subprocess.run(['node', snap, f'auto before {tool}'], cwd=r, timeout=4,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            break

if __name__ == '__main__':
    try: main()
    except Exception: pass
    sys.stdout.write('{}\n')
