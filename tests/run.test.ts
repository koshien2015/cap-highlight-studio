import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";

/** Codex の Windows サンドボックスでは、os.userInfo() が例外になる */
it("ユーザー名を取れない環境でも、スクリプトが動く", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "cap-run-"));
  const broken = path.join(dir, "broken.mjs");
  await writeFile(
    broken,
    `import os from "node:os"; os.userInfo = () => { throw new Error("ENOMEM"); }; delete process.geteuid;`,
  );
  const args = ["--import", pathToFileURL(broken).href, "scripts/run.mjs", "scripts/validate.ts"];
  const out = await new Promise<string>((resolve) => {
    execFile(process.execPath, args, (_, stdout, stderr) => resolve(stdout + stderr));
  });
  await rm(dir, { recursive: true, force: true });
  expect(out).toBe("error 使い方: yarn validate <project.json>\n");
}, 30_000);
