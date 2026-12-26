import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);
const config = require("../package.json").build;

it("macOS 打包显式使用 ad-hoc 签名并设置签名后校验门槛", () => {
  expect(config.mac.identity).toBe("-");
  expect(config.forceCodeSigning).toBe(true);
  expect(config.afterSign).toBe("scripts/verify-mac-signature.cjs");
});

it.skipIf(process.platform !== "darwin")("签名门槛拒绝没有有效签名的应用，向打包流程传播失败", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qingxu-sign-"));
  try {
    writeFileSync(join(dir, "broken.app"), "not an app");
    const verify = require("../scripts/verify-mac-signature.cjs");
    await expect(verify({ electronPlatformName: "darwin", appOutDir: dir, packager: { appInfo: { productFilename: "broken" } } })).rejects.toThrow();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
