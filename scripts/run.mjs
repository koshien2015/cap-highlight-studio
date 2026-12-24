/**
 * TypeScript のスクリプトを動かす。使い方: node scripts/run.mjs <スクリプト> [引数]...
 * tsx は起動時にユーザー名を調べるが、Codex の Windows サンドボックスでは取れずに落ちるので、代わりの名前を返す
 */
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const userInfo = os.userInfo;
os.userInfo = (options) => {
  try {
    return userInfo(options);
  } catch {
    return { username: "sandbox", uid: -1, gid: -1, shell: null, homedir: os.homedir() };
  }
};

const { register } = await import("tsx/esm/api");
register();
process.argv.splice(1, 1);
await import(pathToFileURL(path.resolve(process.argv[1] ?? "")).href);
