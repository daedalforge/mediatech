import { execSync } from "node:child_process";

try {
  const out = execSync("ss -tlnp 2>/dev/null | grep ':3999 ' | grep -oP 'pid=\\K[0-9]+' || true").toString().trim();
  for (const p of out.split("\n").filter(Boolean)) {
    try { process.kill(Number(p)); } catch {}
  }
} catch {}