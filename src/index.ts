#!/usr/bin/env node

import { Command } from "commander";
import { mkdir, writeFile, access } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PkgManager = "npm";

function log(msg: string) {
  process.stdout.write(msg + "\n");
}

function run(cmd: string, args: string[], cwd: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} exited with ${code}`));
    });
  });
}

async function ensureDir(dir: string) {
  await mkdir(dir, { recursive: true });
}

async function writeFileSafe(filePath: string, content: string, overwrite: boolean) {
  if (!overwrite && existsSync(filePath)) {
    throw new Error(`Refusing to overwrite existing file: ${filePath}`);
  }
  await ensureDir(path.dirname(filePath));
  await writeFile(filePath, content, "utf8");
}

function templatePackageJson(name: string) {
  return JSON.stringify(
    {
      name,
      version: "0.1.0",
      private: true,
      type: "module",
      scripts: {
        build: "tsc -p tsconfig.json",
        dev: "node --enable-source-maps dist/index.js",
        test: "vitest run",
        lint: "eslint .",
        format: "prettier . --write",
        "format:check": "prettier . --check",
        prepare: "husky",
      },
      devDependencies: {
        "@types/node": "^22.0.0",
        eslint: "^9.0.0",
        "eslint-config-prettier": "^10.0.0",
        husky: "^9.0.0",
        "lint-staged": "^16.0.0",
        prettier: "^3.0.0",
        typescript: "^5.0.0",
        vitest: "^4.0.0",
      },
      "lint-staged": {
        "*.{ts,tsx,js,jsx,json,md,yml,yaml}": ["prettier --write"],
        "*.{ts,tsx,js,jsx}": ["eslint --fix"],
      },
    },
    null,
    2,
  );
}

const TEMPLATE_TSCONFIG = `{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "skipLibCheck": true,
    "sourceMap": true
  },
  "include": ["src", "test"]
}
`;

const TEMPLATE_ESLINT = `import js from "@eslint/js";

export default [
  js.configs.recommended,
  {
    files: ["**/*.{js,ts}"],
    ignores: ["dist/**", "node_modules/**"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
    },
    rules: {
      "no-unused-vars": "off"
    }
  }
];
`;

const TEMPLATE_PRETTIER = `{
  "semi": true,
  "singleQuote": false,
  "printWidth": 100
}
`;

const TEMPLATE_GITIGNORE = `node_modules
/dist
/.env
.DS_Store
`;

const TEMPLATE_SRC_INDEX = `export function hello(name: string) {
  return \`hello, \${name}\`;
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  // tiny smoke test when running directly
  console.log(hello("world"));
}
`;

const TEMPLATE_VITEST = `import { describe, it, expect } from "vitest";
import { hello } from "../src/index.js";

describe("hello", () => {
  it("works", () => {
    expect(hello("urgot")).toBe("hello, urgot");
  });
});
`;

const TEMPLATE_HUSKY_PRE_COMMIT = `npx --no-install lint-staged
`;

const TEMPLATE_GHA_CI = `name: CI
on:
  push:
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm test
`;

async function initProject(opts: {
  dir: string;
  name: string;
  install: boolean;
  overwrite: boolean;
  pm: PkgManager;
}) {
  const projectDir = path.resolve(process.cwd(), opts.dir);
  await ensureDir(projectDir);

  await writeFileSafe(path.join(projectDir, "package.json"), templatePackageJson(opts.name), opts.overwrite);
  await writeFileSafe(path.join(projectDir, "tsconfig.json"), TEMPLATE_TSCONFIG, opts.overwrite);
  await writeFileSafe(path.join(projectDir, "eslint.config.js"), TEMPLATE_ESLINT, opts.overwrite);
  await writeFileSafe(path.join(projectDir, ".prettierrc"), TEMPLATE_PRETTIER, opts.overwrite);
  await writeFileSafe(path.join(projectDir, ".gitignore"), TEMPLATE_GITIGNORE, opts.overwrite);

  await writeFileSafe(path.join(projectDir, "src", "index.ts"), TEMPLATE_SRC_INDEX, opts.overwrite);
  await writeFileSafe(path.join(projectDir, "test", "index.test.ts"), TEMPLATE_VITEST, opts.overwrite);

  await writeFileSafe(path.join(projectDir, ".github", "workflows", "ci.yml"), TEMPLATE_GHA_CI, opts.overwrite);

  log(`✅ Files generated in ${projectDir}`);

  if (opts.install) {
    log("\n📦 Installing dependencies (npm)…");
    await run("npm", ["install"], projectDir);

    log("\n🐶 Setting up git hooks (husky)…");
    await run("npm", ["run", "prepare"], projectDir);
    // husky creates .husky; ensure pre-commit
    await ensureDir(path.join(projectDir, ".husky"));
    await writeFileSafe(path.join(projectDir, ".husky", "pre-commit"), TEMPLATE_HUSKY_PRE_COMMIT, true);
    log("✅ Husky pre-commit hook installed");
  } else {
    log("\n(i) Skipped npm install (use --install to run it automatically)");
  }

  log("\nNext:");
  log(`  cd ${opts.dir}`);
  log("  npm install");
  log("  npm test");
}

const program = new Command();
program
  .name("urgot")
  .description("Fast project bootstrap CLI (TS/Node + lint/format/test + hooks + CI)")
  .version("0.1.0");

program
  .command("init")
  .description("Generate a ready-to-code TypeScript/Node project")
  .argument("[dir]", "target directory", ".")
  .option("-n, --name <name>", "package name", "my-app")
  .option("--install", "run npm install + husky setup", false)
  .option("--overwrite", "overwrite existing files", false)
  .action(async (dir: string, options: { name: string; install: boolean; overwrite: boolean }) => {
    try {
      await initProject({ dir, name: options.name, install: options.install, overwrite: options.overwrite, pm: "npm" });
    } catch (err: any) {
      console.error("\n❌", err?.message ?? err);
      process.exitCode = 1;
    }
  });

program
  .command("doctor")
  .description("Quick environment checks")
  .action(async () => {
    const node = process.versions.node;
    log(`node: ${node}`);
    log(`platform: ${process.platform}`);
    log("(tip) If installs fail with esbuild.exe on Windows, try running with --no-install and install deps manually, or check Defender Protection History.");
  });

program.parse();
