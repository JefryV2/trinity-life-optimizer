/** Turn a design-token hex into the same colour at a given alpha. */
export const withAlpha = (color: string, alpha: number) => {
  const hex = color.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!match) return color;
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((character) => character + character)
          .join('')
      : raw;
  const red = Number.parseInt(full.slice(0, 2), 16);
  const green = Number.parseInt(full.slice(2, 4), 16);
  const blue = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

/** A stable, readable tint of a data colour for pills and quiet fills. */
export const tint = (color: string, alpha = 0.14) => withAlpha(color, alpha);