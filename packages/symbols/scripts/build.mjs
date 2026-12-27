// Writes src/data from data/names.txt, the Hand-TeX package and LaTeX itself. Run it after a
// change to names.txt or for a new Hand-TeX:
//
//   pip download handtex==1.0.5 --no-deps && unzip handtex-*.whl -d /tmp/handtex
//   node scripts/build.mjs /tmp/handtex/handtex
//
// It needs latex and dvisvgm, with every package in names.txt: it typesets each command, so a
// command that LaTeX doesn't know stops it. The signs in the list are the outlines it gets back.
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import katex from "katex";

const HERE = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(HERE, "src/data");
const LANGUAGES = ["en", "nl", "de", "fr", "es"];
const handTex = process.argv[2];
if (!handTex) throw new Error("Give the folder of the unpacked Hand-TeX package.");

// --- What Hand-TeX knows -----------------------------------------------------

const META = join(handTex, "data/symbol_metadata");
const known = new Map();
for (const symbol of JSON.parse(readFileSync(join(META, "symbols.json"), "utf8"))) {
  const pkg = symbol.package ?? "latex2e";
  const key = symbol.key ?? `${pkg}-${symbol.command.replaceAll("\\", "_")}`;
  known.set(key, {
    command: symbol.command,
    pkg,
    mode: symbol.mode ?? "math",
    encoding: symbol.fontenc,
  });
}

// Symbols that look the same are one shape to the recognizer.
const parent = new Map([...known.keys()].map((key) => [key, key]));
const root = (key) => {
  while (parent.get(key) !== key) key = parent.get(key);
  return key;
};
for (const file of ["similar_manual", "similar_greek", "similar_astro"]) {
  for (const line of readFileSync(join(META, `${file}.txt`), "utf8").split("\n")) {
    const [first, ...rest] = line.split(/\s+/).filter(Boolean);
    for (const other of rest) {
      if (parent.has(first) && parent.has(other)) parent.set(root(other), root(first));
    }
  }
}
const classes = new Map();
readFileSync(join(handTex, "data/model/encodings.txt"), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean)
  .forEach((key, index) => {
    const shape = parent.has(key) ? root(key) : key;
    classes.set(shape, [...(classes.get(shape) ?? []), index]);
  });

/** The packages we take commands from, the ones a document most often has first. The others
 *  Hand-TeX knows (MnSymbol, stix, mathabx…) change the fonts of the whole document, and
 *  gensymb warns about itself in every document. */
const PACKAGES = [
  "latex2e",
  "amsmath",
  "amssymb",
  "stmaryrd",
  "mathrsfs",
  "mathdots",
  "upgreek",
  "textcomp",
  "wasysym",
  "marvosym",
  "dsfont",
];
/** The commands of textcomp are in LaTeX itself since 2020. */
const BUILT_IN = new Set(["latex2e", "textcomp"]);

const byCommand = new Map();
for (const [key, symbol] of known) {
  if (!PACKAGES.includes(symbol.pkg) || symbol.encoding) continue;
  const before = byCommand.get(symbol.command);
  if (before && PACKAGES.indexOf(before.pkg) <= PACKAGES.indexOf(symbol.pkg)) continue;
  byCommand.set(symbol.command, { ...symbol, key });
}

// --- The list ----------------------------------------------------------------

const entries = [];
const add = (written, names, words) => {
  const [, pkg, command, twin] = /^(?:(\w+):)?(\S+?)(?:=(\\\S+))?$/.exec(written) ?? [];
  if (!command) throw new Error(`Can't read ${written}`);
  const symbol =
    byCommand.get(command) ?? (pkg && { pkg, mode: "math", key: undefined });
  if (!symbol) throw new Error(`Hand-TeX doesn't know ${command}: name its package`);
  if (entries.some((entry) => entry.command === command)) {
    throw new Error(`${command} is in the list twice`);
  }
  const like = byCommand.get(twin ?? command);
  if (twin && !like) throw new Error(`Hand-TeX doesn't know ${twin}`);
  entries.push({
    command,
    pkg: pkg ?? symbol.pkg,
    text: symbol.mode === "text",
    shape: like && root(like.key),
    names,
    words,
  });
};

for (const line of readFileSync(join(HERE, "data/names.txt"), "utf8").split("\n")) {
  if (!line || /^#( |$)/.test(line)) continue;
  const [commands, ...rest] = line.split(" ; ");
  if (rest.length < 5 || rest.length > 6) throw new Error(`Not five names: ${line}`);
  // A command Hand-TeX doesn't know looks like the one before it on its line.
  let first;
  for (const written of commands.split(" ")) {
    const command = written.replace(/^\w+:/, "");
    const alike = first && !byCommand.has(command) && !command.includes("=");
    add(alike ? `${written}=${first}` : written, rest.slice(0, 5), rest[5] ?? "");
    first ??= command.replace(/^(.)=.*/, "$1");
  }
}

const GREEK_UPRIGHT = [
  "{}, upright",
  "{}, rechtop",
  "{}, aufrecht",
  "{}, droit",
  "{}, recta",
];
/** In the Euler letters of upgreek these are the same as the plain ones. */
const ROMAN_ONLY = new Set(["\\upvarrho", "\\upvarsigma"]);
for (const { command, names } of [...entries]) {
  const upright = command.startsWith("\\var")
    ? `\\upvar${command.slice(4)}`
    : `\\${/[A-Z]/.test(command[1]) ? "Up" : "up"}${command.slice(1).toLowerCase()}`;
  if (byCommand.get(upright)?.pkg !== "upgreek" || ROMAN_ONLY.has(upright)) continue;
  add(
    upright,
    names.map((name, i) => GREEK_UPRIGHT[i].replace("{}", name)),
    "greek roman",
  );
}

const CAPITALS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const SMALL = CAPITALS.map((letter) => letter.toLowerCase());
const BLACKBOARD = [
  "blackboard bold {}",
  "{} met dubbele lijn",
  "{} mit Doppelstrich",
  "{} ajouré",
  "{} de pizarra",
];
const NUMBERS = {
  C: "complex numbers",
  H: "quaternions",
  N: "natural numbers",
  P: "primes probability projective",
  Q: "rational numbers",
  R: "real numbers",
  Z: "integers",
  E: "expectation",
  F: "field",
};
const alphabet = (command, pkg, letters, patterns, words = () => "") => {
  for (const letter of letters) {
    const names = patterns.map((pattern) => pattern.replace("{}", letter));
    const own = `\\${command}{${letter}}`;
    const twin =
      byCommand.has(own) ||
      !byCommand.has(`\\mathds{${letter}}`) ||
      command !== "mathbb"
        ? ""
        : `=\\mathds{${letter}}`;
    add(`${pkg}:${own}${twin}`, names, words(letter));
  }
};
alphabet("mathbb", "amssymb", CAPITALS, BLACKBOARD, (letter) =>
  `double struck ${NUMBERS[letter] ?? ""}`.trim(),
);
alphabet(
  "mathcal",
  "latex2e",
  CAPITALS,
  [
    "calligraphic {}",
    "kalligrafische {}",
    "kalligrafisches {}",
    "{} calligraphique",
    "{} caligráfica",
  ],
  () => "cal curly script",
);
alphabet(
  "mathscr",
  "mathrsfs",
  CAPITALS,
  [
    "script {}",
    "{} als schrijfletter",
    "{} in Schreibschrift",
    "{} cursif",
    "{} manuscrita",
  ],
  () => "curly",
);
alphabet(
  "mathfrak",
  "amssymb",
  [...CAPITALS, ...SMALL],
  ["Fraktur {}", "{} in Fraktur", "{} in Fraktur", "{} gothique", "{} gótica"],
  () => "gothic frak lie algebra",
);
alphabet("mathds", "dsfont", ["1", ...CAPITALS, "h", "k"], BLACKBOARD, (letter) =>
  letter === "1" ? "indicator function one" : "double struck",
);

// Hand-TeX gives some of LaTeX's own commands, such as \leq, a package. A few old names
// are there only to say that they moved to one.
const OWN = (() => {
  const dir = mkdtempSync(join(tmpdir(), "symbols-"));
  const name = ({ command }) => /^\\[A-Za-z]+/.exec(command)?.[0];
  const names = new Set(entries.map(name).filter(Boolean));
  writeFileSync(
    join(dir, "own.tex"),
    [
      "\\documentclass{article}\\begin{document}",
      ...[...names].map(
        (one) => `\\ifdefined${one} \\typeout{=${one.slice(1)}= \\meaning${one}}\\fi`,
      ),
      "\\end{document}",
    ].join("\n"),
  );
  const log = execFileSync("latex", ["-interaction=nonstopmode", "own.tex"], {
    cwd: dir,
    encoding: "utf8",
  });
  rmSync(dir, { recursive: true });
  const own = new Set(
    [...log.matchAll(/^=(\w+)= (?!.*not@base)/gm)].map(([, one]) => `\\${one}`),
  );
  return (entry) => !name(entry) || own.has(name(entry));
})();
for (const entry of entries) {
  if (OWN(entry)) entry.pkg = "latex2e";
  else if (BUILT_IN.has(entry.pkg)) {
    throw new Error(`LaTeX itself doesn't have ${entry.command}: name its package`);
  }
}

const left = [...byCommand.values()].filter(
  ({ command }) => !entries.some((entry) => entry.command === command),
);
console.log(
  `${entries.length} commands. Left out: ${left.map(({ command }) => command).join(" ")}`,
);

// --- The signs, as LaTeX sets them ------------------------------------------

/** What the signs of the constructs show where you type. */
const filled = (command) => {
  if (!/[{[]\|[}\]]/.test(command)) return command;
  if (command.startsWith("\\sqrt[")) return "\\sqrt[n]{x}";
  if (command.startsWith("\\binom")) return "\\binom{n}{k}";
  if (/over|under|wide/.test(command)) return command.replace("|", "xy");
  return command
    .replace("|", command.startsWith("\\frac") ? "a" : "x")
    .replace("{}", "{b}");
};

const latex = (packages, items) => {
  const dir = mkdtempSync(join(tmpdir(), "symbols-"));
  const pages = items.map(({ command, text }) => {
    const sign = filled(command);
    return `\\setbox0\\hbox{${text ? sign : `$${sign}$`}}\\shipout\\copy0`;
  });
  writeFileSync(
    join(dir, "s.tex"),
    [
      "\\documentclass{article}",
      "\\usepackage{amsmath}",
      ...packages.map((name) => `\\usepackage{${name}}`),
      "\\begin{document}",
      ...pages,
      "\\end{document}",
    ].join("\n"),
  );
  const options = { cwd: dir, stdio: "pipe", encoding: "utf8", maxBuffer: 1 << 28 };
  try {
    execFileSync(
      "latex",
      ["-interaction=nonstopmode", "-halt-on-error", "s.tex"],
      options,
    );
  } catch (error) {
    throw new Error(error.stdout.split("\n").slice(-30).join("\n"), { cause: error });
  }
  if (
    /invalid in math mode|undefined/i.test(readFileSync(join(dir, "s.log"), "latin1"))
  ) {
    throw new Error(`LaTeX warns about a command: see ${dir}/s.log`);
  }
  execFileSync(
    "dvisvgm",
    [
      "--no-fonts=1",
      "--exact-bbox",
      "--precision=3",
      "--page=1-",
      "--output=%4p.svg",
      "s.dvi",
    ],
    options,
  );
  const signs = readdirSync(dir)
    .filter((name) => name.endsWith(".svg"))
    .sort()
    .map((name) => outline(readFileSync(join(dir, name), "utf8")));
  if (signs.length !== items.length)
    throw new Error("LaTeX made another number of pages");
  rmSync(dir, { recursive: true });
  return signs;
};

/** The same sign, seen in a mirror. */
function mirrored([width, height, path]) {
  let letter = "";
  let place = 0;
  let first = true;
  const flipped = path.replace(
    /([a-z])|( ?)(-?\d+)/g,
    (text, command, space, value) => {
      if (command) {
        letter = command;
        place = 0;
        return text;
      }
      const across = letter === "h" || (letter !== "v" && place % 2 === 0);
      place++;
      if (!across) return text;
      const x = first ? width - Number(value) : -Number(value);
      first = false;
      return (x < 0 ? "" : " ") + (x || 0);
    },
  );
  return [width, height, flipped];
}

/** An SVG of dvisvgm as its size and one path, in hundredths of a point from its top left. */
function outline(svg) {
  const [left, top, width, height] = /viewBox='([^']*)'/
    .exec(svg)[1]
    .split(" ")
    .map(Number);
  let path = "";
  for (const [tag] of svg.matchAll(/<(path|rect)[^>]*>/g)) {
    const at = Object.fromEntries(
      [...tag.matchAll(/([\w-]+)='([^']*)'/g)].map(([, name, value]) => [name, value]),
    );
    if (at.transform) throw new Error(`Can't place ${tag}`);
    path += tag.startsWith("<rect")
      ? rectangle(+at.x, +at.y, +at.width, +at.height)
      : at.d;
  }
  return [Math.round(width * 100), Math.round(height * 100), relative(path, left, top)];
}

const rectangle = (x, y, w, h) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

/** The path in whole numbers, each point from the one before. Rounding the places and not the
 *  steps keeps the outline from drifting. */
function relative(path, left, top) {
  const parts = path.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)/gi) ?? [];
  let out = "";
  let last = "";
  let i = 0;
  let [x, y] = [0, 0];
  let [startX, startY] = [0, 0];
  let command = "";
  const number = () => Number(parts[i++]);
  const write = (letter, values) => {
    let text = letter === last && letter !== "m" ? "" : letter;
    for (const value of values) {
      text += (value < 0 || /[a-z]$/.test(text) ? "" : " ") + value;
    }
    out += text;
    last = letter;
  };
  const X = (value) => Math.round((value - left) * 100);
  const Y = (value) => Math.round((value - top) * 100);
  while (i < parts.length) {
    if (/[a-z]/i.test(parts[i])) command = parts[i++];
    if (command === "Z" || command === "z") {
      write("z", []);
      [x, y] = [startX, startY];
      continue;
    }
    const points = { M: 1, L: 1, C: 3, S: 2, Q: 2, T: 1 }[command];
    if (command === "H" || command === "V") {
      const to = command === "H" ? X(number()) : Y(number());
      write(command.toLowerCase(), [to - (command === "H" ? x : y)]);
      if (command === "H") x = to;
      else y = to;
    } else if (points) {
      const values = [];
      let to = [x, y];
      for (let k = 0; k < points; k++) {
        to = [X(number()), Y(number())];
        values.push(to[0] - x, to[1] - y);
      }
      write(command.toLowerCase(), values);
      [x, y] = to;
      if (command === "M") {
        [startX, startY] = to;
        command = "L";
      }
    } else throw new Error(`Can't read ${command} in a path`);
  }
  return out;
}

// One document per package, as two of them can give the same name another sign.
const signs = new Array(entries.length);
for (const pkg of new Set(entries.map((entry) => entry.pkg))) {
  const own = entries.flatMap((entry, index) => (entry.pkg === pkg ? [index] : []));
  const drawn = latex(
    BUILT_IN.has(pkg) ? [] : [pkg],
    own.map((index) => entries[index]),
  );
  own.forEach((index, i) => (signs[index] = drawn[i]));
}
// It is the first sign of its font, which dvisvgm leaves out.
const at = (command) => entries.findIndex((entry) => entry.command === command);
signs[at("\\shortleftarrow")] = mirrored(signs[at("\\shortrightarrow")]);
const empty = entries.filter((_, index) => !signs[index][2]);
if (empty.length) throw new Error(`No sign: ${empty.map((e) => e.command).join(" ")}`);

// --- The model ---------------------------------------------------------------

const shapes = [...new Set(entries.map((entry) => entry.shape))].filter(
  (shape) => shape && classes.has(shape),
);
const wanted = shapes.flatMap((shape, index) =>
  classes.get(shape).map((from) => ({ from, index })),
);

const file = readFileSync(join(handTex, "data/model/handtex.safetensors"));
const headerSize = Number(file.readBigUInt64LE(0));
const header = JSON.parse(file.toString("utf8", 8, 8 + headerSize));
const tensor = (name) => {
  const {
    shape,
    data_offsets: [from, to],
  } = header[name];
  const bytes = file.subarray(8 + headerSize + from, 8 + headerSize + to);
  return { shape, values: new Float32Array(new Uint8Array(bytes).buffer) };
};
const chunks = [];
const floats = (values) => chunks.push(Buffer.from(Float32Array.from(values).buffer));
/** Rows of weights as whole numbers from -127 to 127, each row with its own scale. */
const rows = (weights, bias) => {
  const scales = weights.map((row) => Math.max(...row.map(Math.abs)) / 127);
  floats(scales);
  floats(bias);
  weights.forEach((row, r) =>
    chunks.push(
      Buffer.from(Int8Array.from(row, (w) => Math.round(w / scales[r])).buffer),
    ),
  );
};
const layers = [];
for (let n = 1; n <= 5; n++) {
  const { shape, values } = tensor(`conv${n}.weight`);
  const [bias, gain, shift, mean, variance] = [
    `conv${n}.bias`,
    `bn${n}.weight`,
    `bn${n}.bias`,
    `bn${n}.running_mean`,
    `bn${n}.running_var`,
  ].map((name) => tensor(name).values);
  // The normalization after a layer becomes a part of its weights.
  const scale = [...gain].map((g, k) => g / Math.sqrt(variance[k] + 1e-5));
  const size = values.length / shape[0];
  rows(
    scale.map((s, k) =>
      [...values.subarray(k * size, (k + 1) * size)].map((w) => w * s),
    ),
    scale.map((s, k) => (bias[k] - mean[k]) * s + shift[k]),
  );
  layers.push({ out: shape[0], in: shape[1] });
}
const last = tensor("fc1.weight");
const width = last.shape[1];
rows(
  wanted.map(({ from }) => [...last.values.subarray(from * width, (from + 1) * width)]),
  wanted.map(({ from }) => tensor("fc1.bias").values[from]),
);

// --- The files ---------------------------------------------------------------

/** Can an equation of KaTeX show it? */
const inKatex = ({ command, text }) => {
  if (text) return false;
  try {
    katex.renderToString(filled(command), { throwOnError: true, strict: false });
    return true;
  } catch {
    return false;
  }
};

const list = (items) =>
  `[\n${items.map((item) => JSON.stringify(item)).join(",\n")}\n]\n`;
mkdirSync(join(OUT, "names"), { recursive: true });
const symbols = entries.map((entry) => ({
  command: entry.command,
  ...(BUILT_IN.has(entry.pkg) ? {} : { package: entry.pkg }),
  ...(entry.text ? { text: true } : {}),
  ...(inKatex(entry) ? { katex: true } : {}),
  ...(shapes.includes(entry.shape) ? { shape: shapes.indexOf(entry.shape) } : {}),
  ...(entry.words ? { words: entry.words } : {}),
}));
writeFileSync(join(OUT, "symbols.json"), list(symbols));
writeFileSync(join(OUT, "signs.json"), list(signs));
LANGUAGES.forEach((language, i) =>
  writeFileSync(
    join(OUT, "names", `${language}.json`),
    list(entries.map((entry) => entry.names[i])),
  ),
);
const data = Buffer.concat(chunks).toString("base64");
writeFileSync(
  join(OUT, "model.json"),
  `${JSON.stringify({ layers, shapes: wanted.map(({ index }) => index), data })}\n`,
);
console.log(
  `${shapes.length} shapes to draw, ${symbols.filter((s) => s.katex).length} commands in KaTeX, ` +
    `model ${Math.round(data.length / 1024)} kB`,
);
