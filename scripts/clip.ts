/** AI や端末から使うコマンド。使い方: yarn clip */
import path from "node:path";
import { runClip } from "../src/cli/clip";
import { ProjectStore } from "../src/server/projects";

const root = path.resolve(import.meta.dirname, "..");
const store = new ProjectStore(process.env.CAP_PROJECTS_DIR ?? path.join(root, "projects"));
const code = await runClip(process.argv.slice(2), {
  store,
  print: (line) => process.stdout.write(`${line}\n`),
});
// 書き出し用のブラウザなどが残っていても、ここで終える
process.exit(code);
