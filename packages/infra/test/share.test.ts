import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { parse } from "yaml";
import { loadArchiveConfig } from "../src/config";

const SHARE = fileURLToPath(new URL("../share/", import.meta.url));

interface ShareList {
  settings: Record<string, { file: string; key: string; description: string }>;
  build: { in: string; output: string; env: Record<string, string> };
}

/** The app command of share/cdk.json, and the one other thing in it: the share list. */
function cdkJson(): { app: string; list: ShareList } {
  const { app, ...rest } = JSON.parse(readFileSync(join(SHARE, "cdk.json"), "utf-8")) as {
    app: string;
  };
  const [list, ...others] = Object.values(rest) as ShareList[];
  if (!list || others.length > 0) throw new Error("one share list expected in share/cdk.json");
  return { app, list };
}

function valueAt(file: string, key: string): unknown {
  const config: unknown = parse(readFileSync(join(SHARE, file), "utf-8"));
  return key
    .split(".")
    .reduce((value, part) => (value as Record<string, unknown> | undefined)?.[part], config);
}

test("each of the five settings is one described value of the shared config", () => {
  const { settings } = cdkJson().list;

  expect(Object.keys(settings)).toEqual(["Publisher", "Intro", "Contact", "AlertEmail", "Budget"]);
  for (const { file, key, description } of Object.values(settings)) {
    expect(["string", "number"]).toContain(typeof valueAt(file, key));
    expect(description).toMatch(/\S/);
  }
});

test("the shared config is valid, has no brand files, and its intro doesn't hold the name", () => {
  const config = loadArchiveConfig(join(SHARE, "archive.yaml"));

  expect(config.brand?.logo).toBeUndefined();
  expect(config.brand?.favicon).toBeUndefined();
  expect(config.brand?.intro).toMatch(/\S/);
  expect(config.brand?.intro).not.toContain(config.publisher);
});

test("the website's build reads the shared config", () => {
  const { build } = cdkJson().list;
  const web = resolve(SHARE, build.in);
  const { scripts } = JSON.parse(readFileSync(join(web, "package.json"), "utf-8")) as {
    scripts: Record<string, string>;
  };

  expect(scripts.build).toBeDefined();
  expect(existsSync(join(web, build.output, "index.html"))).toBe(true);
  expect(resolve(web, build.env.ARCHIVE_CONFIG ?? "")).toBe(join(SHARE, "archive.yaml"));
});

test("the app command makes the one prod stack from the shared config, with no domain", () => {
  const out = mkdtempSync(join(tmpdir(), "share-"));
  execFileSync("sh", ["-c", cdkJson().app], {
    cwd: SHARE,
    env: {
      ...process.env,
      CDK_OUTDIR: out,
      CDK_CONTEXT_JSON: JSON.stringify({ "aws:cdk:disable-asset-staging": true }),
    },
  });

  const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf-8")) as {
    artifacts: Record<string, { type: string }>;
  };
  const stacks = Object.entries(manifest.artifacts).filter(
    ([, artifact]) => artifact.type === "aws:cloudformation:stack",
  );
  expect(stacks.map(([name]) => name)).toEqual(["ResearchArchive-prod"]);
  const template = readFileSync(join(out, "ResearchArchive-prod.template.json"), "utf-8");
  expect(template).not.toContain("examples/brand");
});
