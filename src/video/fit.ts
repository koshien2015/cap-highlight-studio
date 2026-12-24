/** 文字の幅を概算し、はみ出すときの横の縮小率を返す。半角は全角の0.6倍とみなす */
export const fitScale = (text: string, fontSize: number, maxWidth: number): number => {
  const width =
    [...text].reduce((sum, c) => sum + ((c.codePointAt(0) ?? 0) < 0x100 ? 0.6 : 1), 0) * fontSize;
  return width <= maxWidth ? 1 : maxWidth / width;
};
