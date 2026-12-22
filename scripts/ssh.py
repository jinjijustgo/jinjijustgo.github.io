#!/usr/bin/env python3
"""Remote ops helper: run/put/get over SSH.

Env vars: SSH_HOST, SSH_PORT, SSH_USER, SSH_PASS (or SSH_KEY path).
"""
import argparse
import os
import shlex
import shutil
import sys

import paramiko

HOST = os.environ.get("SSH_HOST", "59.110.42.67")
PORT = int(os.environ.get("SSH_PORT", "22"))
USER = os.environ.get("SSH_USER", "root")
PASS = os.environ.get("SSH_PASS")
KEY = os.environ.get("SSH_KEY")


def connect():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    if KEY:
        c.connect(HOST, port=PORT, username=USER, key_filename=KEY, timeout=15)
    else:
        if not PASS:
            sys.exit("SSH_PASS not set")
        c.connect(HOST, port=PORT, username=USER, password=PASS,
                  timeout=15, allow_agent=False, look_for_keys=False)
    return c


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)

    r = sub.add_parser("run")
    r.add_argument("command")

    p = sub.add_parser("put")
    p.add_argument("local")
    p.add_argument("remote")

    g = sub.add_parser("get")
    g.add_argument("remote")
    g.add_argument("local")

    args = ap.parse_args()
    c = connect()
    try:
        if args.cmd == "run":
            _, stdout, stderr = c.exec_command(args.command)
            sys.stdout.write(stdout.read().decode("utf-8", "replace"))
            err = stderr.read().decode("utf-8", "replace")
            if err.strip():
                sys.stderr.write(err)
            sys.exit(stdout.channel.recv_exit_status())
        elif args.cmd == "put":
            stdin, stdout, stderr = c.exec_command(
                "cat > " + shlex.quote(args.remote))
            with open(args.local, "rb") as f:
                shutil.copyfileobj(f, stdin)
            stdin.channel.shutdown_write()
            err = stderr.read().decode("utf-8", "replace")
            code = stdout.channel.recv_exit_status()
            if code != 0:
                sys.exit(f"upload failed ({code}): {err}")
        elif args.cmd == "get":
            _, stdout, stderr = c.exec_command("cat " + shlex.quote(args.remote))
            data = stdout.read()
            code = stdout.channel.recv_exit_status()
            if code != 0:
                sys.exit(f"download failed ({code}): {stderr.read().decode('utf-8', 'replace')}")
            with open(args.local, "wb") as f:
                f.write(data)
    finally:
        c.close()


if __name__ == "__main__":
    main()
