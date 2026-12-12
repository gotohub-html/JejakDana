import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const sourceDir = resolve("node_modules/@mediapipe/tasks-vision/wasm");
const destinationDir = resolve("public/mediapipe/wasm");

if (existsSync(sourceDir)) {
  mkdirSync(destinationDir, { recursive: true });
  for (const file of readdirSync(sourceDir)) {
    copyFileSync(resolve(sourceDir, file), resolve(destinationDir, file));
  }
}
