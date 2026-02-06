# urgot-cli

A small **developer productivity** CLI: bootstrap a TypeScript/Node project with sane defaults in one command.

- TypeScript (NodeNext)
- ESLint + Prettier
- Vitest
- Husky + lint-staged (pre-commit)
- GitHub Actions CI

## Install (local)

```bash
npm install
npm run build
node dist/index.js --help
```

## Use

Generate a project in a new folder:

```bash
node dist/index.js init my-app --name my-app --install
```

Or skip installs (useful if your environment blocks native binaries):

```bash
node dist/index.js init my-app --name my-app
```

## Why

This exists because the first hour of a new repo is always the same:
formatting, linting, tests, hooks, CI.

If this saves you time, ⭐ the repo.
