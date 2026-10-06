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
  const sans = getComputedStyle(document.documentElement).getPropertyValue("--font-outfit").trim() || "Outfit, sans-serif";
  ctx.fillStyle = "#0B1026";
  ctx.fillRect(0, 0, 1080, 1920);
  const bar = ctx.createLinearGradient(80, 250, 280, 250);
  bar.addColorStop(0, "#1E6BFF");
  bar.addColorStop(1, "#7B3FF2");
  ctx.fillStyle = bar;
  ctx.fillRect(80, 250, 160, 8);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 86px ${sans}, sans-serif`;
  wrap(ctx, input.title, 80, 420, 920, 96);
  ctx.fillStyle = "#7EB6FF";
  ctx.font = `500 40px ${sans}, sans-serif`;
  ctx.fillText(input.whenLabel, 80, 980);
  ctx.fillStyle = "#C5D0E6";
  ctx.font = `500 36px ${sans}, sans-serif`;
  wrap(ctx, input.venue, 80, 1060, 920, 48);
  roundRect(ctx, 80, 1280, 420, 88, 44);
  const pill = ctx.createLinearGradient(80, 1280, 500, 1280);
  pill.addColorStop(0, "#1E6BFF");
  pill.addColorStop(1, "#7B3FF2");
  ctx.fillStyle = pill;
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 36px ${sans}, sans-serif`;
  ctx.fillText("Get tickets", 128, 1336);
  ctx.fillStyle = "#C5D0E6";
  ctx.font = `500 28px ${sans}, sans-serif`;
  ctx.fillText(shortUrl(input.url), 80, 1500);
  try {
    const logo = await loadImage("/brand/wordmark-dark-tagline.png");
    ctx.drawImage(logo, 80, 1688, 720, 158);
  } catch {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `600 32px ${sans}, sans-serif`;
    ctx.fillText("AZANTIX", 80, 1640);
    ctx.font = `500 28px ${sans}, sans-serif`;
    ctx.fillText("Access, Elevated.", 80, 1690);
    ctx.fillStyle = "#C5D0E6";
    ctx.font = `500 20px ${sans}, sans-serif`;
    ctx.fillText("Tickets · Events · Nightlife", 80, 1730);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "azantix-story.png";
  a.click();
  URL.revokeObjectURL(a.href);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("logo"));
    img.src = src;
  });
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
