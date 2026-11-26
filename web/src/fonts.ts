// Where the built site serves each font in ../../fonts, by file name. The page
// uses them to draw the typeface choices in their own faces; the worker builds
// the text from them.

const urls = import.meta.glob('../../fonts/*.ttf', { query: '?url', import: 'default', eager: true }) as Record<
  string,
  string
>;

export function fontUrl(file: string): string {
  const url = urls[`../../fonts/${file}`];
  if (!url) throw new Error(`fonts/${file} is missing`);
  return url;
}
