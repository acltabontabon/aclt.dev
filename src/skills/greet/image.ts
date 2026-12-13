import { stillArt } from "./art/runtime";
import { displayHeadline, nameFit, occasionTitle, paletteOf, variantOf } from "./look";
import type { Greeting } from "./payload";

/**
 * The greeting as a PNG, drawn in the browser: for apps that mangle long
 * links, or for keeping. The artwork is the same one the link shows, drawn
 * still. Nothing is uploaded.
 */

const MONO = '"Geist Mono Variable", ui-monospace, Menlo, monospace';
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const INK = { fg: "#f1ebdf", fg2: "#c9c1b1", fg3: "#8f887a" };

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (!paragraph.trim()) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > width && line) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

export async function greetingImage(greeting: Greeting, year: number): Promise<Blob> {
  await document.fonts?.ready;
  const width = 1080;
  const height = 1350;
  const artH = 600;
  const pad = 88;
  const variant = variantOf(greeting.o, greeting.a);
  const palette = paletteOf(greeting.o, variant, greeting.p);
  const gentle = greeting.p === "wholesome" || greeting.p === "sincere";
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // the artwork: the name, sculpted, as the link shows it
  const fit = nameFit(greeting.to, width, artH, greeting.o);
  const chars = [...greeting.to];
  let cut = -1;
  if (fit.lines === 2) {
    chars.forEach((ch, i) => {
      if (ch === " " && (cut < 0 || Math.abs(i - chars.length / 2) < Math.abs(cut - chars.length / 2))) cut = i;
    });
  }
  const lines = cut < 0 ? [greeting.to] : [chars.slice(0, cut).join(""), chars.slice(cut + 1).join("")];
  const font = `800 ${fit.size}px ${MONO}`;
  const name = lines.map((text, i) => ({ text, font, x: width / 2, y: artH / 2 + fit.size * (i - (lines.length - 1) / 2) + fit.size * 0.36 }));
  const art = stillArt(width, artH, { occasion: greeting.o, variant, tone: greeting.p, seed: greeting.s, year }, name, 1);
  ctx.drawImage(art, 0, 0);

  ctx.textBaseline = "top";
  ctx.font = `500 22px ${MONO}`;
  ctx.fillStyle = palette.colors[1];
  ctx.fillText(occasionTitle(greeting.o, greeting.c).toUpperCase().slice(0, 48), pad, 56);

  // the words: shrink until they fit
  const top = artH + 20;
  const bottom = height - pad - 40;
  const headFont = gentle ? `italic 500 SIZEpx ${SERIF}` : `700 SIZEpx ${MONO}`;
  const bodyFont = gentle ? `400 SIZEpx ${SERIF}` : `400 SIZEpx ${MONO}`;
  for (let s = 34; s >= 16; s -= 2) {
    const hs = s + 12;
    ctx.font = headFont.replace("SIZE", String(hs));
    const headline = wrap(ctx, displayHeadline(greeting.h, greeting.p), width - pad * 2);
    ctx.font = bodyFont.replace("SIZE", String(s));
    const body = wrap(ctx, greeting.b, width - pad * 2);
    const message = greeting.m ? wrap(ctx, greeting.m, width - pad * 2 - 30) : [];
    const lh = s * 1.5;
    const total = headline.length * hs * 1.15 + 26 + body.length * lh + (message.length ? 30 + message.length * lh : 0) + 70;
    if (top + total > bottom && s > 16) continue;
    let y = top;
    ctx.fillStyle = INK.fg;
    ctx.font = headFont.replace("SIZE", String(hs));
    for (const line of headline) {
      ctx.fillText(line, pad, y);
      y += hs * 1.15;
    }
    y += 26;
    ctx.fillStyle = INK.fg2;
    ctx.font = bodyFont.replace("SIZE", String(s));
    for (const line of body) {
      ctx.fillText(line, pad, y);
      y += lh;
    }
    if (message.length) {
      y += 30;
      ctx.fillStyle = palette.colors[2];
      ctx.fillRect(pad, y, 3, message.length * lh - (lh - s));
      ctx.fillStyle = INK.fg;
      ctx.font = `italic 400 ${s + 2}px ${SERIF}`;
      for (const line of message) {
        ctx.fillText(line, pad + 30, y);
        y += lh;
      }
    }
    y += 30;
    ctx.fillStyle = INK.fg2;
    ctx.font = `italic 400 ${s + 2}px ${SERIF}`;
    ctx.fillText(`— ${greeting.from || "someone who thought of you"}`, pad, y);
    break;
  }

  ctx.font = `400 19px ${MONO}`;
  ctx.fillStyle = INK.fg3;
  ctx.fillText("acltabontabon.com/greet", pad, height - pad);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("canvas"))), "image/png"));
}
