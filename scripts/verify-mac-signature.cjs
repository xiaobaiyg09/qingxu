const { execFileSync } = require("node:child_process");
const { join } = require("node:path");

// 在 ZIP/DMG 生成前校验完整应用；失败直接中止 electron-builder。
module.exports = async function verifyMacSignature(context) {
  if (context.electronPlatformName !== "darwin") return;
  const appPath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync("/usr/bin/codesign", ["--verify", "--deep", "--strict", "--verbose=2", appPath], { stdio: "inherit" });
};
