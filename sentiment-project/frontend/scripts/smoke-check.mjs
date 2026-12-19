import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
const assetsDir = path.join(distDir, "assets");

const errors = [];

if (!fs.existsSync(path.join(distDir, "index.html"))) {
  errors.push("Missing dist/index.html — run `npm run build` first.");
} else {
  const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  if (!html.includes('name="color-scheme" content="dark"')) {
    errors.push('index.html is missing <meta name="color-scheme" content="dark">.');
  }
}

if (fs.existsSync(assetsDir)) {
  const files = fs.readdirSync(assetsDir);
  const cssFiles = files.filter((f) => f.endsWith(".css"));
  const jsFiles = files.filter((f) => f.endsWith(".js"));

  if (cssFiles.length === 0) errors.push("No CSS bundles found in dist/assets.");
  if (jsFiles.length === 0) errors.push("No JS bundles found in dist/assets.");

  for (const file of cssFiles) {
    const css = fs.readFileSync(path.join(assetsDir, file), "utf8");
    if (css.includes("light-dark(")) {
      errors.push(`Found light-dark() in ${file}; lock dark surfaces explicitly.`);
    }
    if (css.toLowerCase().includes("#fff7e8")) {
      errors.push(`Found legacy light-mode cream #FFF7E8 in ${file}.`);
    }
    if (!css.includes("color-scheme:dark") && !css.includes("color-scheme: dark")) {
      if (file.startsWith("index-")) {
        errors.push(`Main stylesheet ${file} is missing color-scheme: dark.`);
      }
    }
  }

  for (const file of jsFiles) {
    const sizeKb = fs.statSync(path.join(assetsDir, file)).size / 1024;
    if (sizeKb > 600) {
      errors.push(`JS chunk ${file} exceeds 600 kB budget (${sizeKb.toFixed(1)} kB).`);
    }
  }

  console.log(`Checked ${cssFiles.length} CSS file(s) and ${jsFiles.length} JS chunk(s).`);
} else {
  errors.push("Missing dist/assets directory.");
}

if (errors.length > 0) {
  console.error("Smoke check FAILED:");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log("Smoke check PASSED.");
