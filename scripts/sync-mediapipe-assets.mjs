import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const sourceDir = resolve("node_modules/@mediapipe/tasks-vision/wasm");
const destinationDir = resolve("public/mediapipe/wasm");

// Emscripten routes native stderr to console.error, including this TFLite
// startup notice. Route only that line inside each generated loader.
const stderrBinding = "var err = console.error.bind(console);";
const scopedBinding = `var err = function (...args) {
  if (args.length === 1 && args[0] === "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.") {
    console.info(...args);
  } else {
    console.error(...args);
  }
};`;

if (existsSync(sourceDir)) {
  mkdirSync(destinationDir, { recursive: true });
  for (const file of readdirSync(sourceDir)) {
    const source = resolve(sourceDir, file);
    const destination = resolve(destinationDir, file);
    if (!file.endsWith(".js")) {
      copyFileSync(source, destination);
      continue;
    }
    const loader = readFileSync(source, "utf8");
    if (!loader.includes(stderrBinding)) {
      console.warn(`MediaPipe stderr binding changed in ${file}. Check the XNNPACK log level.`);
    }
    writeFileSync(destination, loader.replace(stderrBinding, scopedBinding));
  }
}
