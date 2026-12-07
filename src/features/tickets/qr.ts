import qrcode from "qrcode-generator";

/** Modules of the QR code of a token, row by row (true = dark). Error correction M: a screen glare or a scratch is survivable. */
export function qrMatrix(value: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(value, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)));
}

/** One SVG path for all dark modules (small, crisp at any size). Quiet zone of 4 modules is added by the viewBox. */
export function qrPath(matrix: boolean[][]): { d: string; size: number } {
  const quiet = 4;
  let d = "";
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run]) run++;
      d += `M${x + quiet} ${y + quiet}h${run}v1h-${run}z`;
      x += run;
    }
  });
  return { d, size: matrix.length + quiet * 2 };
}

/** The QR code as a PNG blob (white background, quiet zone), for saving to the phone. */
export function qrPng(value: string, scale = 8): Promise<Blob | null> {
  const { d, size } = qrPath(qrMatrix(value));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) {
    ctx.fillRect(Number(m[1]) * scale, Number(m[2]) * scale, Number(m[3]) * scale, scale);
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
