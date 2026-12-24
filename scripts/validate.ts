/** project.json を確かめる。使い方: yarn validate <project.json> */
import { readFile } from "node:fs/promises";
import { findIssues } from "../src/core/checks";
import { parseProject } from "../src/core/schema";

const check = async (file: string | undefined): Promise<string[]> => {
  if (!file) return ["error 使い方: yarn validate <project.json>"];
  let data: unknown;
  try {
    data = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    return [`error 読み込めません: ${error instanceof Error ? error.message : ""}`];
  }
  const parsed = parseProject(data);
  if (!parsed.ok) return parsed.errors.map((e) => `error ${e.path}: ${e.message}`);
  return findIssues(parsed.project).map(
    (i) => `${i.level} ${i.sceneId === null ? "" : `${i.sceneId}: `}${i.message}`,
  );
};

const lines = await check(process.argv[2]);
process.stdout.write(`${lines.length === 0 ? "問題はありません" : lines.join("\n")}\n`);
if (lines.some((line) => line.startsWith("error"))) process.exitCode = 1;
