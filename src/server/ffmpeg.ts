import { RenderInternals } from "@remotion/renderer";

type Options = { signal?: AbortSignal; onStderr?: (text: string) => void };

/** Remotion に同梱の FFmpeg を動かす。パスはすべて絶対パスで渡す */
export const runFf = async (
  bin: "ffmpeg" | "ffprobe",
  args: string[],
  { signal, onStderr }: Options = {},
): Promise<string> => {
  signal?.throwIfAborted();
  const child = RenderInternals.callFf({
    bin,
    args,
    indent: false,
    logLevel: "error",
    binariesDirectory: null,
    cancelSignal: undefined,
    options: { maxBuffer: 256 * 1024 * 1024 },
  });
  child.stderr?.on("data", (chunk: Buffer) => onStderr?.(chunk.toString()));
  const kill = () => void child.kill("SIGKILL");
  signal?.addEventListener("abort", kill, { once: true });
  try {
    return (await child).stdout;
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener("abort", kill);
  }
};
