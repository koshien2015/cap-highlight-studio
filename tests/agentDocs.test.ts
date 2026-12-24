import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";

const read = (file: string) => readFile(file, "utf8");
const header = (text: string) => /^---\r?\n([\s\S]+?)\r?\n---/.exec(text)?.[1]?.replace(/\r/g, "");

it("Claude と Codex が、同じ指示と同じ手順を読む", async () => {
  expect((await read("CLAUDE.md")).trim()).toBe("@AGENTS.md");
  const skill = ".agents/skills/make-highlight/SKILL.md";
  const [shared, claude] = await Promise.all([
    read(skill),
    read(".claude/skills/make-highlight/SKILL.md"),
  ]);
  expect(header(shared)).toMatch(/^name: make-highlight\ndescription: Use when /);
  expect(header(claude)).toBe(header(shared));
  expect(claude).toContain(skill);
  expect(await read("AGENTS.md")).toContain(skill);
});
it("AGENTS.md は、Codex が読む上限（32KiB）に収まる", async () => {
  expect(Buffer.byteLength(await read("AGENTS.md"))).toBeLessThan(32 * 1024);
});
