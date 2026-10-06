export function whatsAppHref(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function eventBlurb(title: string, whenLabel: string, url: string) {
  return `${title}\n${whenLabel}\n${url}`;
}

export async function nativeShare(data: { title: string; text: string; url: string }) {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    await navigator.share({ title: data.title, text: data.text, url: data.url });
    return "shared" as const;
  }
  await navigator.clipboard.writeText(`${data.text}\n${data.url}`);
  return "copied" as const;
}

export async function downloadStory(input: {
  title: string;
  whenLabel: string;
  venue: string;
  url: string;
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-syne").trim() || "sans-serif";
  const sans = getComputedStyle(document.documentElement).getPropertyValue("--font-outfit").trim() || "sans-serif";
  ctx.fillStyle = "#0A0A0A";
  ctx.fillRect(0, 0, 1080, 1920);
  const glow = ctx.createRadialGradient(540, 720, 40, 540, 780, 620);
  glow.addColorStop(0, "rgba(212,175,55,0.22)");
  glow.addColorStop(1, "rgba(212,175,55,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1920);
  try {
    const mark = new Image();
    mark.src = "/brand/ax-512.png";
    await mark.decode();
    ctx.drawImage(mark, 80, 470, 150, 150);
  } catch {
    ctx.fillStyle = "#D4AF37";
    ctx.fillRect(80, 560, 120, 8);
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 78px ${family}, sans-serif`;
  wrap(ctx, input.title, 80, 720, 920, 88);
  ctx.fillStyle = "#D4AF37";
  ctx.font = `600 40px ${sans}, sans-serif`;
  ctx.fillText(input.whenLabel, 80, 1040);
  ctx.fillStyle = "#E8D3A8";
  ctx.font = `500 34px ${sans}, sans-serif`;
  wrap(ctx, input.venue, 80, 1110, 920, 46);
  roundRect(ctx, 80, 1260, 460, 88, 44);
  const metal = ctx.createLinearGradient(80, 1260, 80, 1348);
  metal.addColorStop(0, "#F6EDD4");
  metal.addColorStop(0.45, "#D4AF37");
  metal.addColorStop(1, "#C9A227");
  ctx.fillStyle = metal;
  ctx.fill();
  ctx.fillStyle = "#0A0A0A";
  ctx.font = `700 34px ${sans}, sans-serif`;
  ctx.fillText("Get tickets", 128, 1316);
  ctx.fillStyle = "#E8D3A8";
  ctx.font = `500 28px ${sans}, sans-serif`;
  ctx.fillText(shortUrl(input.url), 80, 1460);
  ctx.fillStyle = "#D4AF37";
  ctx.font = `700 28px ${family}, sans-serif`;
  ctx.fillText("AZANTIX", 80, 1560);
  ctx.fillStyle = "#E8D3A8";
  ctx.font = `500 22px ${sans}, sans-serif`;
  ctx.fillText("ACCESS, ELEVATED.", 80, 1610);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "azantix-story.png";
  a.click();
  URL.revokeObjectURL(a.href);
}

function shortUrl(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return url;
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, line: number) {
  const words = text.split(/\s+/);
  let row = "";
  let top = y;
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (ctx.measureText(next).width > max && row) {
      ctx.fillText(row, x, top);
      row = word;
      top += line;
    } else {
      row = next;
    }
  }
  if (row) ctx.fillText(row, x, top);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
