# Maintain the collection on Bulletin

`scripts/maintain-bulletin.mjs` maintains automatic renewal for every block listed in `docs/bulletin-renewal-inventory.json`. The inventory covers the original NFT metadata, PNGs and renderer, the deployed viewer's storage wrapper and chunks, and its icon. Renewals preserve every CID; the script does not change NFT or DotNS records.

The renewal account is dedicated to this collection. Its sr25519 seed is stored in the private maintenance repository's `BULLETIN_RENEWAL_SEED` Actions secret. It does not use the publisher's wallet or the shared testnet upload pool. `BULLETIN_RENEWAL_ADDRESS` can pin the expected public address as a repository variable; the script rejects a mismatched seed.

## Run a check

Build the publishing tool from commit `015834c3cc8951d3765a9e925850a3d7cf525aaf`, then run:

```sh
BULLETIN_CLI_DIR=/path/to/polkadot-app-deploy \
  node scripts/maintain-bulletin.mjs --account YOUR_RENEWAL_ADDRESS
```

The default is read-only. Exit status 0 means all blocks are present, their recurring renewals belong to the selected account, and the account has sufficient authorization. Status 2 means maintenance is required. Status 1 means a check or transaction failed. The JSON receipt is written to `/tmp/parity-nft-renewal-receipt.json`; choose another path with `--receipt` or `BULLETIN_RENEWAL_RECEIPT`.

To maintain the registrations, supply the dedicated seed through `BULLETIN_RENEWAL_SEED` and add `--apply`. Do not put the seed in a command argument, committed file or workflow log. Do not run two writers for this account at once.

## What an apply run does

The script checks the inventory, the configured environment and the connected chain against the fixed Paseo Bulletin endpoint and genesis hash. It reads block presence, renewal registrations and account authorization at one finalized block. Missing blocks stop the run; restore their exact bytes from the recovery bundle before retrying. Existing registrations owned by another account, or configured for one-time renewal, also stop the run for review.

For this specific testnet, the published stack configuration permits its configured authorizer to grant storage allowance. The script grants only the dedicated account, with a bound of 1 GiB and 10,000 transactions per grant. It grants allowance when absent or below three inventory copies of renewal headroom. An active account's grant is additive and does not extend its expiry, so the script separately calls `refresh_account_authorization` when expiry is near. The expiry buffer is at least 100,800 blocks, approximately seven days at six-second blocks. It checks the finalized authorization after each maintenance call and requires the refresh call to advance the expiry beyond that buffer. A low allowance triggers a bounded additional grant; nearing expiry alone does not add more allowance.

Missing automatic-renewal registrations are submitted in groups of at most six, with explicit consecutive nonces. Each group must finalize before the next begins. A failed group stops the run; the next run reads chain state again instead of blindly repeating submissions. The final receipt records authorization, block presence, registrations and successful transaction references.

The script is deliberately restricted to genesis `0x8cfe6717dc4becfda2e13c488a1e2061ff2dfee96e7d031157f72d36716c0a22` at `wss://paseo-bulletin-next-rpc.polkadot.io`. A chain reset or changed authorization policy requires review. Do not remove those checks to make a failing run pass.

## Scheduled operation and recovery

The daily `Preserve Bulletin assets` workflow runs in [seadanda/parity-nft-preservation](https://github.com/seadanda/parity-nft-preservation), a private maintenance repository. It checks out a pinned revision of this repository's script and inventory. Update that pin when the preserved inventory or maintenance code changes. The public repository provides a manual, read-only `Check Bulletin preservation` workflow and holds no renewal key.

The private repository avoids GitHub's 60-day inactivity suspension for scheduled workflows in public repositories. Workflow concurrency prevents overlapping scheduled runs. Each run uses a pinned publishing-tool revision, grants the GitHub token read-only access to repository contents, and retains its receipt for 90 days. Only the maintenance step receives the dedicated seed. GitHub Actions availability and the account's runner-minute allowance still need oversight.

Enable failure notifications for the private workflow and inspect failures before the recorded authorization deadline. An external scheduler can run the same script if Actions is unavailable; do not run it concurrently with the private workflow.

Automatic renewal is not permanent storage. It depends on continued chain operation, authorization and available capacity. Preserve the recovery bundle in independent storage and periodically test a restore as described in [the recovery instructions](restore-collection.md). A receipt proves the state observed at its recorded block, not future availability.

## Verified setup, 9 December 2026

All 198 required records, totalling 50,058,635 bytes, were present and registered for recurring renewal at finalized block 3105246 (`0x2d572b9e0e2295d26f7ce5ccd378a137cb4d1e3ee8a0dfc279971820f6712af5`). The dedicated account is `5GRDVkJBETWk7uWXuMbmjUwNdjtRS5HP1AAZBudPX3pGKyaQ`. The setup made 198 renewal registrations and one authorization grant. A separate finalized test extended authorization expiry from block 3306637 to 3306776 without changing its allowance.

The account's allowance was 1,073,741,824 bytes and 10,000 transactions; registration consumed 50,058,635 renewed bytes and 198 transactions. Retention was 201,600 blocks. These are observations at the recorded block, not permanent limits or future expiry guarantees.

The [recovery release](https://github.com/seadanda/parity-nft/releases/tag/recovery-2026-12-09) includes `renewal-receipt.json` and `authorization-refresh.json` as separate assets alongside the immutable recovery archive.

The [GitHub verification run](https://github.com/seadanda/parity-nft-preservation/actions/runs/48285450909) completed successfully after pinning npm 11.17.0, the publishing tool’s declared package manager. Its receipt confirmed all 198 records and required no additional transactions. `github-renewal-receipt.json` records that independent run.
