import type { Greeting } from "./payload";
import { SCENES } from "./scenes";
import { transmissionLabel } from "./templates";

/**
 * The greeting as a PNG, drawn on a canvas in the browser: for sending in
 * apps that mangle long links, or for keeping. Nothing is uploaded.
 */

const COLORS = { bg: "#000000", fg: "#ebe8df", fg2: "#b0aea4", fg3: "#7f7e75", accent: "#c9b386", tint: "#a8c69f", line: "#24241f" };
const FONT = '"Geist Mono Variable", ui-monospace, Menlo, monospace';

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

export async function greetingImage(greeting: Greeting): Promise<Blob> {
  await document.fonts?.ready;
  const width = 1080;
  const height = 1350;
  const pad = 84;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "top";

  // header
  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = COLORS.fg3;
  ctx.fillText("INCOMING HUMAN TRANSMISSION", pad, pad);
  ctx.fillText(transmissionLabel(greeting.o, greeting.c, greeting.p).toUpperCase().slice(0, 48), pad, pad + 34);

  // artwork, a still frame
  const frame = SCENES[greeting.a]({ tick: 3, seed: greeting.s, touched: false, since: 0 });
  ctx.font = `400 26px ${FONT}`;
  const cell = ctx.measureText("M").width;
  const artLeft = (width - cell * frame.base[0].length) / 2;
  const artTop = pad + 100;
  const layers: [string[], string][] = [
    [frame.base, COLORS.fg2],
    [frame.accent, COLORS.accent],
    [frame.tint, COLORS.tint],
  ];
  for (const [lines, color] of layers) {
    ctx.fillStyle = color;
    lines.forEach((line, y) => {
      [...line].forEach((ch, x) => {
        if (ch !== " ") ctx.fillText(ch, artLeft + x * cell, artTop + y * 30);
      });
    });
  }

  // words: shrink until they fit
  const textTop = artTop + frame.base.length * 30 + 40;
  const bottom = height - pad - 60;
  for (let size = 34; size >= 18; size -= 2) {
    ctx.font = `600 ${size + 6}px ${FONT}`;
    const headline = wrap(ctx, greeting.h, width - pad * 2);
    ctx.font = `400 ${size}px ${FONT}`;
    const body = wrap(ctx, greeting.b, width - pad * 2);
    const message = greeting.m ? wrap(ctx, greeting.m, width - pad * 2 - 30) : [];
    const lh = size * 1.45;
    const total = headline.length * (size + 6) * 1.3 + 20 + body.length * lh + (message.length ? 30 + message.length * lh : 0) + 70;
    if (textTop + total > bottom && size > 18) continue;
    let y = textTop;
    ctx.fillStyle = COLORS.accent;
    ctx.font = `600 ${size + 6}px ${FONT}`;
    for (const line of headline) {
      ctx.fillText(line, pad, y);
      y += (size + 6) * 1.3;
    }
    y += 20;
    ctx.fillStyle = COLORS.fg;
    ctx.font = `400 ${size}px ${FONT}`;
    for (const line of body) {
      ctx.fillText(line, pad, y);
      y += lh;
    }
    if (message.length) {
      y += 30;
      ctx.fillStyle = COLORS.tint;
      ctx.fillRect(pad, y, 3, message.length * lh - (lh - size));
      ctx.fillStyle = COLORS.fg;
      for (const line of message) {
        ctx.fillText(line, pad + 30, y);
        y += lh;
      }
    }
    y += 30;
    ctx.fillStyle = COLORS.fg2;
    ctx.fillText(`— ${greeting.from || "someone who thought of you"}`, pad, y);
    break;
  }

  ctx.fillStyle = COLORS.line;
  ctx.fillRect(pad, height - pad - 30, width - pad * 2, 1);
  ctx.font = `400 20px ${FONT}`;
  ctx.fillStyle = COLORS.fg3;
  ctx.fillText("Made with Human Connection Protocol · acltabontabon.com/greet", pad, height - pad - 10);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("canvas"))), "image/png"));
}
