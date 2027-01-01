import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, onTestFinished, test } from "vitest";
import { parse } from "yaml";
import { loadArchiveConfig } from "../src/config";

const SHARE = fileURLToPath(new URL("../share/", import.meta.url));

interface ShareList {
  afterInstall: string;
  settings: Record<string, { file: string; key: string; description: string }>;
  build: { in: string; output: string; env: Record<string, string> };
}

/** The app command of share/cdk.json, and the share list beside it. */
function cdkJson(): { app: string; list: ShareList } {
  const { app, "cdk-share": list } = JSON.parse(readFileSync(join(SHARE, "cdk.json"), "utf-8")) as {
    app: string;
    "cdk-share": ShareList;
  };
  return { app, list };
}

function valueAt(file: string, key: string): unknown {
  const config: unknown = parse(readFileSync(join(SHARE, file), "utf-8"));
  return key
    .split(".")
    .reduce((value, part) => (value as Record<string, unknown> | undefined)?.[part], config);
}

// Two swapped keys would put the private alert address on the site.
test("each of the five settings is its own described value of the shared config", () => {
  const { settings } = cdkJson().list;

  expect(Object.entries(settings).map(([name, { file, key }]) => [name, file, key])).toEqual([
    ["Publisher", "archive.yaml", "publisher"],
    ["Intro", "archive.yaml", "brand.intro"],
    ["Contact", "archive.yaml", "brand.contact"],
    ["AlertEmail", "archive.yaml", "infrastructure.alertEmail"],
    ["Budget", "archive.yaml", "infrastructure.monthlyBudgetUsd"],
  ]);
  for (const { file, key, description } of Object.values(settings)) {
    expect(["string", "number"]).toContain(typeof valueAt(file, key));
    expect(description).toMatch(/\S/);
  }
});

test("the page to read after an install is there", () => {
  const page = resolve(SHARE, cdkJson().list.afterInstall);

  expect(existsSync(page)).toBe(true);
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
  // The CDK CLI reads the output in cdk.json's own folder, so the app has to write it there: a
  // folder beside cdk.json, named without its path, and not the cdk.out a developer may have.
  const out = mkdtempSync(join(SHARE, "test-"));
  onTestFinished(() => rmSync(out, { recursive: true, force: true }));
  execFileSync("sh", ["-c", cdkJson().app], {
    cwd: SHARE,
    env: {
      ...process.env,
      CDK_OUTDIR: basename(out),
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
