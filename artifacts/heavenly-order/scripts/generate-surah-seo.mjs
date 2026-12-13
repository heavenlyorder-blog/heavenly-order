import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(APP_DIR, "..", "..");
const SURAHS_DIR = path.resolve(REPO_ROOT, "artifacts/api-server/data/surahs");
const FONTS_DIR = path.resolve(__dirname, "fonts");
const SITE_ORIGIN = "https://heavenlyorder.app";

const PAIR_LIGHT = {
  A: { color: "#2B6468", tint: "#E3EEEC" },
  B: { color: "#8A6420", tint: "#F3EBDA" },
  C: { color: "#6E4A73", tint: "#EEE6EF" },
  D: { color: "#33598C", tint: "#E4EAF3" },
  E: { color: "#97462F", tint: "#F4E6E1" },
  F: { color: "#4E6B2F", tint: "#E8EEDF" },
  G: { color: "#565B94", tint: "#E7E8F3" },
  H: { color: "#8C3B5E", tint: "#F4E4EB" },
  I: { color: "#2F6B57", tint: "#E0EDE7" },
  J: { color: "#7A5A1E", tint: "#F1E9D6" },
};

function getPairLight(pair) {
  const firstLetter = String(pair || "").trim().match(/[A-Z]/i)?.[0]?.toUpperCase();
  if (!firstLetter) return PAIR_LIGHT.A;
  const pairIndex = firstLetter.charCodeAt(0) - 65;
  const repeatingPair = String.fromCharCode(65 + (pairIndex % 10));
  return PAIR_LIGHT[repeatingPair] || PAIR_LIGHT.A;
}

function getSectionLight(section) {
  return section.role === "opening"
    ? { color: "#23201B", tint: "#EDE6D8" }
    : getPairLight(section.pair);
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatAyahRange(from, to) {
  return from === to ? `Āyah ${from}` : `Āyāt ${from}–${to}`;
}

export function loadAllSurahFiles() {
  if (!fs.existsSync(SURAHS_DIR)) return [];
  const files = fs
    .readdirSync(SURAHS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const out = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(SURAHS_DIR, file), "utf-8");
    const data = JSON.parse(raw);
    if (typeof data.surah === "number") {
      data.name = String(data.name || "").normalize("NFC");
      data.englishName = String(data.englishName || "").normalize("NFC");
      out.push(data);
    }
  }
  return out.sort((a, b) => a.surah - b.surah);
}

export function getSurahSeoMeta(surah) {
  const primaryReading = surah.readings?.[0];
  const shapeWord = String(
    primaryReading?.shape || primaryReading?.label || "literary",
  )
    .trim()
    .toLowerCase();

  const title =
    surah.seoTitle || `Sūrat ${surah.name} (${surah.surah}) · Heavenly Order`;
  const description =
    surah.seoDescription ||
    `The ${shapeWord} structure of Sūrat ${surah.name}, section by section.`;
  const url = `${SITE_ORIGIN}/${surah.surah}`;
  const readingId = primaryReading?.id;
  const imageUrl = `${SITE_ORIGIN}/api/share/${surah.surah}.png${
    readingId ? `?reading=${encodeURIComponent(readingId)}` : ""
  }`;
  const imageAlt = `The ${shapeWord} structure diagram of Sūrat ${surah.name} (${surah.surah})`;

  return { title, description, url, imageUrl, imageAlt };
}

function truncateText(str, maxChars) {
  if (str.length <= maxChars) return str;
  return str.slice(0, maxChars - 1).trimEnd() + "…";
}

function buildSurahOgSvg(surah) {
  const W = 1200;
  const H = 630;
  const cardX = 36;
  const cardY = 28;
  const cardW = W - cardX * 2;
  const cardH = H - cardY * 2;
  const padX = 48;
  const contentX = cardX + padX;
  const contentW = cardW - padX * 2;

  const reading = surah.readings?.[0];
  const secs = reading?.sections ?? [];
  const isParallel = String(reading?.shape || "").toLowerCase() === "parallel";
  const openingIndices = secs
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => section.role === "opening")
    .map(({ index }) => index);
  const ringIndices = secs
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => section.role !== "opening")
    .map(({ index }) => index);
  const shapeRows = openingIndices.map((index) => ({
    leftIndex: index,
    rightIndex: null,
    indentLevel: 0,
    fullWidth: true,
  }));
  if (isParallel) {
    const pairs = new Map();
    for (const i of ringIndices) {
      const section = secs[i];
      const pair = section.pair ?? section.label;
      const row = pairs.get(pair) || {
        firstIndex: i,
        unprimedIndex: null,
        primedIndex: null,
      };
      if (/[′’']/.test(section.label)) {
        row.primedIndex = i;
      } else {
        row.unprimedIndex = i;
      }
      pairs.set(pair, row);
    }
    for (const row of pairs.values()) {
      shapeRows.push({
        leftIndex: row.unprimedIndex ?? row.firstIndex,
        rightIndex:
          row.unprimedIndex !== null && row.primedIndex !== null
            ? row.primedIndex
            : null,
        indentLevel: 0,
      });
    }
  } else {
    const total = ringIndices.length;
    const half = Math.floor(total / 2);
    for (let i = 0; i < half; i++) {
      shapeRows.push({
        leftIndex: ringIndices[i],
        rightIndex: ringIndices[total - 1 - i],
        indentLevel: i,
      });
    }
    if (total % 2 === 1) {
      shapeRows.push({
        leftIndex: ringIndices[half],
        rightIndex: null,
        indentLevel: half,
      });
    }
  }
  const rowCount = shapeRows.length;

  const eyebrow = `SŪRAH ${surah.surah} · ${surah.ayahCount} ĀYĀT · ${String(
    surah.revelation || "",
  ).toUpperCase()}`;

  // Layout vertical geometry cleanly so any number of rows fits 1200x630
  const diagramTop = 186;
  const footerLineY = cardY + cardH - 68;
  const diagramBottom = footerLineY - 22;
  const availH = diagramBottom - diagramTop;
  const rowGap =
    rowCount <= 3 ? 16 : rowCount <= 5 ? 12 : rowCount <= 7 ? 8 : 4;
  const denseRows = rowCount >= 8;
  const rowH = Math.min(
    96,
    Math.max(
      denseRows ? 28 : 54,
      Math.floor(
        (availH - rowGap * Math.max(0, rowCount - 1)) /
          Math.max(1, rowCount),
      ),
    ),
  );
  const totalDiagramH = rowCount * rowH + Math.max(0, rowCount - 1) * rowGap;
  const startY = diagramTop + Math.max(0, Math.floor((availH - totalDiagramH) / 2));

  const titleFontSize = denseRows ? 13 : rowH >= 80 ? 23 : rowH >= 68 ? 20 : 17;
  const rangeFontSize = denseRows ? 9 : rowH >= 80 ? 16 : 14;
  const chipFontSize = denseRows ? 12 : rowH >= 80 ? 18 : 16;
  const chipH = denseRows ? 18 : rowH >= 80 ? 32 : 28;

  const colGap = 16;
  const rowsSvg = [];

  function renderCell(sec, x, y, w, h) {
    const pc = getSectionLight(sec);
    const chipW = Math.max(42, sec.label.length * 14 + 22);
    const chipX = x + 18;
    const chipY = y + Math.round((h - chipH) / 2);
    const textX = chipX + chipW + 16;
    const approxCharWidth = titleFontSize * 0.5;
    const maxChars = Math.max(18, Math.floor((w - (textX - x) - 18) / approxCharWidth));
    const titleText = truncateText(sec.title, maxChars);
    const rangeText = formatAyahRange(sec.from, sec.to);

    const textBlockH = titleFontSize + rangeFontSize + 3;
    const textBlockTop = y + Math.round((h - textBlockH) / 2);
    const titleY = textBlockTop + titleFontSize;
    const rangeY = titleY + titleFontSize + 3;

    return `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${pc.tint}" />
      <rect x="${chipX}" y="${chipY}" width="${chipW}" height="${chipH}" rx="6" fill="${pc.color}" />
      <text x="${chipX + chipW / 2}" y="${chipY + chipH / 2 + chipFontSize * 0.35}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="${chipFontSize}" fill="#FFFFFF">${escapeXml(sec.label)}</text>
      <text x="${textX}" y="${titleY}" font-family="Newsreader" font-weight="500" font-size="${titleFontSize}" fill="#23201B">${escapeXml(titleText)}</text>
      <text x="${textX}" y="${rangeY}" font-family="Inter" font-weight="400" font-size="${rangeFontSize}" fill="#5E574B">${escapeXml(rangeText)}</text>
    `;
  }

  for (let i = 0; i < shapeRows.length; i++) {
    const row = shapeRows[i];
    const y = startY + i * (rowH + rowGap);
    if (row.rightIndex !== null) {
      const indent = Math.min(row.indentLevel * 22, 88);
      const rowW = contentW - indent * 2;
      const cellW = Math.floor((rowW - colGap) / 2);
      const leftX = contentX + indent;
      const rightX = leftX + cellW + colGap;
      rowsSvg.push(renderCell(secs[row.leftIndex], leftX, y, cellW, rowH));
      rowsSvg.push(renderCell(secs[row.rightIndex], rightX, y, cellW, rowH));
    } else {
      const indent = row.fullWidth ? 0 : Math.round(contentW * 0.16);
      const cellW = contentW - indent * 2;
      rowsSvg.push(renderCell(secs[row.leftIndex], contentX + indent, y, cellW, rowH));
    }
  }

  const readingLabel = reading?.label ? `${reading.label} reading` : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#F6F2EA" />
  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="20" fill="#FFFDF8" stroke="#E4DCCB" stroke-width="2" />

  <!-- Header -->
  <text x="${contentX}" y="${cardY + 52}" font-family="Inter" font-weight="600" font-size="15" letter-spacing="2.2" fill="#5E574B">${escapeXml(eyebrow)}</text>
  <text x="${contentX}" y="${cardY + 104}" font-family="Newsreader" font-weight="500" font-size="44" fill="#23201B">Sūrat ${escapeXml(surah.name)}</text>
  <text x="${contentX}" y="${cardY + 136}" font-family="Newsreader" font-style="italic" font-weight="400" font-size="22" fill="#5E574B">${escapeXml(surah.englishName)}${readingLabel ? ` · ${escapeXml(readingLabel)}` : ""}</text>

  ${
    surah.arabicName
      ? `<text x="${contentX + contentW}" y="${cardY + 112}" text-anchor="end" font-family="Amiri" font-weight="400" font-size="48" fill="#23201B">${escapeXml(surah.arabicName)}</text>`
      : ""
  }

  <!-- Shape diagram -->
  ${rowsSvg.join("\n")}

  <!-- Footer -->
  <line x1="${contentX}" y1="${footerLineY}" x2="${contentX + contentW}" y2="${footerLineY}" stroke="#E4DCCB" stroke-width="1.5" />
  <text x="${contentX}" y="${footerLineY + 42}" font-family="Newsreader" font-weight="500" font-size="23" fill="#23201B">Heavenly Order</text>
  <text x="${contentX + contentW}" y="${footerLineY + 41}" text-anchor="end" font-family="Inter" font-weight="400" font-size="18" fill="#5E574B">heavenlyorder.app/${surah.surah}</text>
</svg>`;
}

export function generateSurahOgImages(outputDir) {
  const surahs = loadAllSurahFiles();
  const ogDir = path.join(outputDir, "og");
  fs.mkdirSync(ogDir, { recursive: true });

  const fontFiles = fs.existsSync(FONTS_DIR)
    ? fs
        .readdirSync(FONTS_DIR)
        .filter((f) => f.endsWith(".ttf") || f.endsWith(".otf"))
        .map((f) => path.join(FONTS_DIR, f))
    : [];

  for (const surah of surahs) {
    const svg = buildSurahOgSvg(surah);
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: 1200 },
      font: {
        fontFiles,
        loadSystemFonts: false,
        defaultFontFamily: "Inter",
      },
    });
    const pngData = resvg.render().asPng();
    fs.writeFileSync(path.join(ogDir, `${surah.surah}.png`), pngData);
  }
  return surahs;
}

export function injectSurahMetaIntoHtml(html, surah) {
  const meta = getSurahSeoMeta(surah);
  let out = html;

  const replaceTag = (regex, replacement) => {
    if (regex.test(out)) {
      out = out.replace(regex, replacement);
    } else {
      out = out.replace("</head>", `    ${replacement}\n  </head>`);
    }
  };

  replaceTag(/<title>[\s\S]*?<\/title>/i, `<title>${escapeXml(meta.title)}</title>`);
  replaceTag(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeAttr(meta.description)}" />`,
  );
  replaceTag(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
  );
  replaceTag(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
  );
  replaceTag(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeAttr(meta.url)}" />`,
  );
  replaceTag(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${escapeAttr(meta.imageUrl)}" />`,
  );
  replaceTag(
    /<meta\s+property="og:image:width"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:width" content="1080" />`,
  );
  out = out.replace(
    /<meta\s+property="og:image:height"\s+content="[^"]*"\s*\/?>/i,
    "",
  );
  replaceTag(
    /<meta\s+property="og:image:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:type" content="image/png" />`,
  );
  replaceTag(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${escapeAttr(meta.imageAlt)}" />`,
  );
  replaceTag(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeAttr(meta.title)}" />`,
  );
  replaceTag(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeAttr(meta.description)}" />`,
  );
  replaceTag(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeAttr(meta.imageUrl)}" />`,
  );
  replaceTag(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeAttr(meta.url)}" />`,
  );

  return out;
}

export function generateSurahHtmlPages(distDir) {
  const indexHtmlPath = path.join(distDir, "index.html");
  if (!fs.existsSync(indexHtmlPath)) return;
  const baseHtml = fs.readFileSync(indexHtmlPath, "utf-8");
  const surahs = loadAllSurahFiles();

  for (const surah of surahs) {
    const surahHtml = injectSurahMetaIntoHtml(baseHtml, surah);
    // Write as an exact file (e.g. dist/public/80) rather than a directory (80/index.html)
    // so static hosting serves it directly with 200 OK text/html before the /* -> /index.html SPA rewrite.
    fs.writeFileSync(path.join(distDir, String(surah.surah)), surahHtml, "utf-8");
  }
}

// Allow running standalone: `node scripts/generate-surah-seo.mjs`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const publicDir = path.join(APP_DIR, "public");
  const surahs = generateSurahOgImages(publicDir);
  console.log(`Generated ${surahs.length} sūrah OG image(s) in ${path.join(publicDir, "og")}`);
}
