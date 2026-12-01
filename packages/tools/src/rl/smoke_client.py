"""RL bridge smoke client (`npm run rl:smoke`): drives the Node env pool over the stdio protocol with a seeded
random masked policy for a few episodes. Standard library only (no numpy / torch) - Phase 0 proves the wire, not a
trainer. Protocol: packages/tools/src/rl/protocol.ts."""
import json, random, struct, subprocess, sys, os, shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
EPISODES = int(sys.argv[1]) if len(sys.argv) > 1 else 3
ENVS = 2

npx = shutil.which("npx") or shutil.which("npx.cmd")
proc = subprocess.Popen(
    [npx, "tsx", "packages/tools/src/rl/bridge.ts", "--envs", str(ENVS), "--workers", "1",
     "--mode", "selfPlay", "--set", "set3", "--mask", "fast", "--opponents", "greedy", "--max-rounds", "30"],
    cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, shell=(os.name == "nt" and npx.endswith(".cmd")))

def send(msg):
    body = json.dumps(msg).encode("utf8")
    proc.stdin.write(struct.pack("<I", len(body)) + body)
    proc.stdin.flush()

def read_exact(n):
    buf = b""
    while len(buf) < n:
        chunk = proc.stdout.read(n - len(buf))
        if not chunk:
            raise RuntimeError("bridge closed")
        buf += chunk
    return buf

def recv(payload):
    (n,) = struct.unpack("<I", read_exact(4))
    header = json.loads(read_exact(n).decode("utf8"))
    if header.get("op") == "error":
        raise RuntimeError(header["message"])
    data = None
    if payload:
        (m,) = struct.unpack("<I", read_exact(4))
        data = read_exact(m)
    return header, data

send({"op": "hello"})
schema, _ = recv(False)
OBS, ACT, META_F = schema["obs"]["size"], schema["actions"]["size"], schema["meta"]["width"]
END = schema["actions"]["endTurn"]
print(f"schema: protocol {schema['protocol']}, obs {OBS} floats (v{schema['obs']['version']}), "
      f"actions {ACT} (v{schema['actions']['version']}), cards vocab {schema['vocab']['cards']}")

def split(data):
    obs_bytes = ENVS * OBS * 4
    masks = data[obs_bytes:obs_bytes + ENVS * ACT]
    meta = struct.unpack("<%dd" % (ENVS * META_F), data[obs_bytes + ENVS * ACT:])
    return masks, meta

rng = random.Random(7)
send({"op": "reset"})
header, data = recv(True)
done_eps, steps = [], 0
while len(done_eps) < EPISODES:
    masks, meta = split(data)
    actions = []
    for e in range(ENVS):
        m = masks[e * ACT:(e + 1) * ACT]
        legal = [i for i in range(ACT) if m[i] and i != END]
        if not legal or (m[END] and rng.random() < 0.15):
            actions.append(END)
        else:
            actions.append(rng.choice(legal))
    send({"op": "step", "actions": actions})
    header, data = recv(True)
    steps += 1
    for ep in header["episodes"]:
        done_eps.append(ep)
        print(f"episode env {ep['env']} seed {ep['seed']}: {ep['rounds']} rounds, learner placement "
              f"{ep['placements'][0]}, reward {ep['finalRewards'][0]:+.3f}, {ep['decisions']} learner decisions"
              + (f", FAILED {ep['failure']}" if ep.get("failure") else ""))
send({"op": "close"})
recv(False)
proc.wait(timeout=30)
print(f"smoke ok: {len(done_eps)} episodes, {steps} batched steps")
