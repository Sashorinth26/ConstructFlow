# Fixed

Problems that were fixed and tested. Newest first.

### F036: no secret scan before a push
- Fixed on: 2026-12-25
- Module: Shared, Git
- Cause: step F1 added the secret scan only to the checks on GitHub, which run after the upload.
- Fix: a Git pre-push hook that runs gitleaks over the whole history and stops the push if gitleaks finds something or is missing.
- Files changed: `.githooks/pre-push`, `README.md`, the guides
- Test that proves it: by hand, in a temporary repository with a made-up key, on one Windows laptop. Stopped: key committed, file deleted in a newer commit, gitleaks missing. Passed: clean repository, key removed from the history. There is no automatic test.
- **Remaining limit:** gitleaks does not find every ordinary password (a made-up weak password was uploaded in the same test). Each laptop must switch the hook on. `git push --no-verify` skips it. The version installed with winget can later differ from the one in `checks.yml`.

## Entry format

```
### F000: short title
- Fixed on:
- Module:
- Cause:
- Fix:
- Files changed:
- Test that proves it:
```
