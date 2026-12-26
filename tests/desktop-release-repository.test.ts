import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);
const pkg = require("../package.json");
const workflow = readFileSync(new URL("../.github/workflows/release-desktop.yml", import.meta.url), "utf8");

it("桌面更新源与源码仓库一致，发布使用当前仓库的短期令牌", () => {
  expect(pkg.build.publish).toMatchObject({ provider: "github", owner: "xiaobaiyg09", repo: "ai-native-task-manager" });
  expect(workflow).toContain("contents: write");
  expect(workflow).toContain("GH_TOKEN: ${{ github.token }}");
  expect(workflow).toContain("RELEASES_REPO: ${{ github.repository }}");
  expect(workflow).not.toContain("RELEASES_REPO_TOKEN");
  expect(workflow).not.toContain("ai-native-task-manager-releases");
});
