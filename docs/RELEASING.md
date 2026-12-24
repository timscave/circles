# Releasing

`main` holds what was released, and every release is a tag on it. The version is set in `develop`
first, so nothing has to come back from `main`.

```
develop ──● chore(release): X.Y.Z
           \
            release/X.Y.Z ──(tag vX.Y.Z)──► main, with a merge commit
```

The steps run on a person's computer, with `gh` signed in. A pull request that a workflow opens with
its own token does not start the checks.

## Before

1. **Write the section `## X.Y.Z` of [`CHANGELOG.md`](../CHANGELOG.md)** by hand, in a pull request of
   its own: what the person who uses the app can do now, in plain words. It becomes the text of the
   release on GitHub.
2. **Take the pictures of the README again** when the screens have changed:
   `npm run pictures --prefix desktop`.
3. **Do a dry run.** It builds the packages with that version, opens them on a clean Ubuntu without a
   network, and writes the sums and the notes. It makes no tag and no release.

   ```sh
   gh workflow run package.yml --ref develop -f version=X.Y.Z
   gh run list --workflow package.yml --event workflow_dispatch --limit 1
   gh run download <the number of the run> --name packages --dir <a new folder>
   ```

4. **Open the packages yourself**, and read `notes.md` beside them.

## The steps

`scripts/cut-release.sh` wants a checkout without changes. It looks at what is on GitHub, and stops when
the step before is not done.

1. **The version.** `scripts/cut-release.sh X.Y.Z prepare` writes it everywhere with
   `scripts/set-version.sh`, and opens `chore(release): X.Y.Z` into `develop`. Queue it:
   `gh pr merge chore/release-X.Y.Z --auto --squash`.
2. **The branch.** `scripts/cut-release.sh X.Y.Z branch` makes `release/X.Y.Z` from `develop` and opens
   its pull request into `main`.
3. **`main`.** When its checks and the packages are green:
   `gh pr merge release/X.Y.Z --merge`. It has to be a merge commit.
4. **The tag.** `scripts/cut-release.sh X.Y.Z tag` puts `vX.Y.Z` on the release branch. **It can be
   neither moved nor deleted.**

On the tag, [`package.yml`](../.github/workflows/package.yml) builds both packages, opens them on a
clean Ubuntu without a network, and then makes the release on GitHub with the AppImage, the .deb and
`SHA256SUMS`. Only that last job may write to the repository.

When a job fails for a reason that has passed, run it again: `gh run rerun <the number> --failed`. When
the code is wrong, fix it and release the next version.

## After

```sh
gh release view vX.Y.Z
gh release download vX.Y.Z --dir <a new folder>
sha256sum --check SHA256SUMS        # in that folder
```

## A fix to a release

It is the next version, from `develop`, with the same steps. The script knows no `hotfix/` branch: one
that is cut from `main` leaves `main` with something `develop` does not have, and `branch` then stops.
