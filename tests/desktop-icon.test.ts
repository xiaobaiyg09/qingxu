import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));

it("macOS 桌面包使用轻序图标，并保留可编辑矢量源文件", () => {
  const packageJson = JSON.parse(readFileSync(resolve(projectRoot, "package.json"), "utf8"));
  expect(packageJson.build.mac.icon).toBe("build/qingxu/icon.icns");

  const vectorPath = resolve(projectRoot, "build/qingxu/icon.svg");
  expect(existsSync(vectorPath)).toBe(true);

  const png = readFileSync(resolve(projectRoot, "build/qingxu/icon.png"));
  expect(png.toString("ascii", 1, 4)).toBe("PNG");
  expect(png.readUInt32BE(16)).toBe(1024);
  expect(png.readUInt32BE(20)).toBe(1024);

  const icns = readFileSync(resolve(projectRoot, "build/qingxu/icon.icns"));
  expect(icns.toString("ascii", 0, 4)).toBe("icns");
  expect(icns.readUInt32BE(4)).toBe(icns.length);
});
