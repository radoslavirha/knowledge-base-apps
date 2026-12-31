# Instructions

What the shared workflow does and how a knowledge base calls it: [README.md](./README.md).

- **Node.js runs `src/` directly, nothing is compiled.** Imports end in `.ts`, and only types that Node.js can strip are
  allowed: no `enum`, no parameter properties. `build` is the type check and reports both.
- **It runs in the repository of the caller.** That repository's `package.json`, `.npmrc` and lock file must have no say in
  the install, and the job holds a token that can write to it: no third-party action beside those of GitHub.
- **What runs needs a package in `dependencies`.** The install leaves `devDependencies` out, CI's code check does not, so only
  the job `Sample knowledge base` notices a wrong place.
