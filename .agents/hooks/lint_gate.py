#!/usr/bin/env python3
"""Antigravity wrapper for tools/lint/hook.mjs (the agent lint gate shared with Claude Code).

Fail-open by construction: the Antigravity sandbox fails a hook closed when it errors, which would block every
tool call. So any failure here (node missing, timeout, bad output) prints {} and exits 0."""
import json, os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

def main():
    raw = sys.stdin.read()
    try:
        out = subprocess.run(['node', os.path.join(ROOT, 'tools', 'lint', 'hook.mjs')], input=raw, capture_output=True,
                             text=True, timeout=20, cwd=ROOT).stdout.strip().splitlines()
        reply = json.loads(out[-1]) if out else {}
    except Exception:
        reply = {}
    sys.stdout.write(json.dumps(reply) + '\n')

if __name__ == '__main__':
    try:
        main()
    except Exception:
        sys.stdout.write('{}\n')
    sys.exit(0)
