import { stillArt } from "./art/runtime";
import { displayHeadline, nameFit, occasionTitle, paletteOf, sceneOf, variantOf } from "./look";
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
      if (ctx.measureText(word).width > width) {
        if (line) out.push(line);
        line = "";
        for (const char of word) {
          if (ctx.measureText(line + char).width > width && line) {
            out.push(line);
            line = "";
          }
          line += char;
        }
        continue;
      }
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
  const minHeight = 1350;
  const artH = 600;
  const pad = 88;
  const variant = variantOf(greeting.o, greeting.a);
  const palette = paletteOf(greeting.o, variant, greeting.p);
  const gentle = greeting.p === "wholesome" || greeting.p === "sincere";
  const canvas = document.createElement("canvas");
  canvas.width = width;
  const ctx = canvas.getContext("2d")!;
  const top = artH + 20;
  const room = width - pad * 2;
  const size = 30;
  const lh = size * 1.48;
  const hs = 46;
  const headFont = gentle ? `italic 500 ${hs}px ${SERIF}` : `700 ${hs}px ${MONO}`;
  const bodyFont = `400 ${size}px ${gentle ? SERIF : MONO}`;
  const personalFont = `italic 400 32px ${SERIF}`;
  ctx.font = headFont;
  const headline = wrap(ctx, displayHeadline(greeting.h, greeting.p), room);
  ctx.font = bodyFont;
  const body = wrap(ctx, greeting.b, room);
  ctx.font = personalFont;
  const message = greeting.m ? wrap(ctx, greeting.m, room - 30) : [];
  const signature = wrap(ctx, `— ${greeting.from || "someone who thought of you"}`, room);
  const lineHeight = (line: string) => line ? lh : lh * 0.46;
  const measure = (lines: string[]) => lines.reduce((sum, line) => sum + lineHeight(line), 0);
  const total = top + headline.length * hs * 1.15 + measure(body) + measure(message) + measure(signature) + 240;
  // Keep even pathological newline-heavy edits within a phone's canvas budget.
  const height = Math.max(minHeight, Math.ceil(total));
  const scale = Math.min(1, 8192 / height);
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // the artwork: the name, sculpted, as the link shows it
  const fit = nameFit(greeting.to, width, artH, sceneOf(greeting.o, variant));
  const chars = [...greeting.to];
  let cut = -1;
  if (fit.lines === 2) {
    chars.forEach((ch, i) => {
      if (ch === " " && (cut < 0 || Math.abs(i - chars.length / 2) < Math.abs(cut - chars.length / 2))) cut = i;
    });
  }
  const lines = cut < 0 ? [greeting.to] : [chars.slice(0, cut).join(""), chars.slice(cut + 1).join("")];
  const font = `800 ${fit.size}px ${MONO}`;
  const name = lines.map((text, i) => ({ text, font, size: fit.size, x: width / 2, y: artH / 2 + fit.size * (i - (lines.length - 1) / 2) + fit.size * 0.36 }));
  const art = stillArt(width, artH, { occasion: greeting.o, variant, tone: greeting.p, seed: greeting.s, year }, name, 1);
  ctx.drawImage(art, 0, 0);

  ctx.textBaseline = "top";
  ctx.font = `500 22px ${MONO}`;
  ctx.fillStyle = palette.colors[1];
  ctx.fillText(occasionTitle(greeting.o, greeting.c).toUpperCase(), pad, 56, room);

  let y = top;
  ctx.fillStyle = palette.colors[1];
  ctx.font = headFont;
  for (const line of headline) {
    ctx.fillText(line, pad, y);
    y += hs * 1.15;
  }
  y += 26;
  ctx.fillStyle = INK.fg2;
  ctx.font = bodyFont;
  for (const line of body) {
    ctx.fillText(line, pad, y);
    y += lineHeight(line);
  }
  ctx.font = personalFont;
  if (message.length) {
    y += 30;
    ctx.fillStyle = palette.colors[2];
    ctx.fillRect(pad, y, 3, measure(message));
    ctx.fillStyle = INK.fg;
    for (const line of message) {
      ctx.fillText(line, pad + 30, y);
      y += lineHeight(line);
    }
  }
  y += 30;
  ctx.fillStyle = INK.fg2;
  for (const line of signature) {
    ctx.fillText(line, pad, y);
    y += lh;
  }

  ctx.font = `400 19px ${MONO}`;
  ctx.fillStyle = INK.fg3;
  ctx.fillText("aclt.dev/greet", pad, height - pad);
  if (greeting.d) ctx.fillText(greeting.d, width - pad - 130, height - pad);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("canvas"))), "image/png"));
}
