# Client write compatibility contract

Base product: `a8151e2a819418f60a34b413f2a7aae38f1e1d2d`.
Public contract: `baeruri-web/meeting-v2-20261107`, sent in the existing CORS-supported `X-Client-Info` header.

## Scope and authority

This is a compatibility barrier, not authentication, cryptographic attestation or authorization. A caller can copy the marker, but still needs a valid session and every existing table grant, RLS policy, operator/ownership check and mutation version. No existing RLS, court mutation or locking function is replaced by this change. Ordinary already-open old tabs send the SDK marker rather than this contract and are rejected.

The new migration adds:

- A PostgREST pre-request hook rejecting incompatible non-read requests with SQLSTATE `PT426` (HTTP 426), before a shared RPC executes. Reads using GET/HEAD remain subject to the existing access rules.
- A statement-level trigger on every existing public table, so an incompatible write still fails inside a SECURITY DEFINER RPC or while PostgREST config is reloading. `session_user`, not the elevated function owner, identifies the authenticator connection.
- Explicit preservation of native administration and authenticated server-only service-role operations. Public marker values do not select a database role or grant membership.
- Collision refusal if an unrelated pre-request hook is already configured. Do not replace an existing hook or disable the barrier to pass a rollout check.

Direct old court DML is also denied by the unchanged original migrations. The unchanged result migration removes the 7-argument court RPC in favor of the 8-argument contract. The new client continues to use the existing 8-argument RPC.

The frontend displays a blocking native dialog on HTTP 426, retains the failure for the caller, does not automatically retry a mutation, and asks for refresh before a new attempt. It does not clear local application data or authentication state. An original old bundle does not contain the new dialog; it receives the server's refresh error text rather than gaining new UI retroactively.

## Remaining paths

Supabase Auth, Storage (including avatar uploads), Realtime and native database connections are not PostgREST compatibility endpoints. They are not universally version-blocked by this migration. Avatar/member row updates through public RPC/DML are gated, but a standalone old Storage upload can still create object data. Realtime subscriptions are retained. Service-role keys remain server-only; leaked service credentials are outside this marker's protection.

If the owner requires every old Auth/Storage operation to be rejected, this fixed approach is insufficient: retain the corresponding maintenance restrictions until a separately reviewed service/proxy or Storage policy mechanism is approved. Do not claim total old-client revocation.

## Focused evidence

- SDK/mock transport: `node --test tests/clientCompatibility.test.mjs` — 8 PASS, including actual SDK header/Authorization preservation, shared RPC/direct PATCH, 426/no retry and unchanged failure behavior. No network or real Auth.
- Synthetic PostgreSQL 17.11: `BAERURI_TEST_PG_BIN` and `BAERURI_TEST_TEMP` must explicitly identify existing test binaries and E: storage, then `node tests/clientCompatibility.postgres.mjs` — 20 PASS, cleanup PASS. Only a fresh synthetic cluster, roles and probe table/RPC are used. Covers migration compile, existing-hook collision rollback, direct and definer write rejection, current shared RPC, RLS/ownership/anonymous permission denial despite the current marker, stale version, rollback, independent-session row-lock timeout and preserved system operations. This is not the full BAERURI schema, actual PostgREST HTTP runtime, or production PostgreSQL 17.6 validation.
- Existing focused regressions: court RPC boundary tests 4 PASS; result migration contract 30 assertions PASS; `node --experimental-vm-modules tests/meeting-safety/client-rpc-contract.mjs` PASS. Original 12 migration and court service/hook bytes are unchanged.
- Browser fixture `tests/ui/client-compatibility.html`: 360/390/430/768/1440 widths, 48px refresh target, no horizontal overflow, Escape cannot dismiss, refresh works. Synthetic UI only, no production login or data.
- Production build PASS. Existing bundle-size/module-type warnings remain. No new package or lockfile changes.
- Actual managed PostgREST activation, HTTP 426 mapping and authenticated production smoke checks: **NOT RUN**. Existing Run #17 is reused only for the unchanged product scope, not as a PASS for this new contract.

The focused Windows SQL test initially exposed a test-transport code-page error (22021); its SQL now uses UTF-8 stdin. The lock test observes the actual lock-owning backend rather than treating pipe output timing as lock evidence. Earlier failed attempts are not relabeled PASS.

## Updated operational sequence

Use the final local feature commit (recorded by `git rev-parse HEAD`), not the base SHA, for all future approvals, deployment and tool manifests. There are now **13 pending migrations, total history 54 → 67**. Apply the unchanged 12 in their existing order, then `20261106010000_enforce_client_write_contract.sql`, within the same explicit transaction and first-error rollback boundary. Native UTF-8 SQL files avoid Windows command-line encoding differences. Record the new migration history atomically with its DDL.

1. Verify the new SHA/tree and all 13 hashes. Keep the previous 12-file package as historical evidence; it is not an executable authorization for this new commit.
2. Activate owned temporary maintenance guards, pause/drain the saved cron jobs and async writers, then capture and independently decrypt/hash a new private backup. Preserve the old archive unchanged. Auth/Storage freeze and full Supabase restoration limitations remain as previously documented.
3. Apply all 13; verify original data fingerprints, history 67, new RPC/RLS/ACL contracts and complete public-table compatibility trigger coverage. Keep temporary maintenance active. A pre-request-hook collision is a stop, not permission to overwrite configuration.
4. Deploy the exact new commit to Production. Confirm deployment metadata SHA/project/target/alias and embedded Supabase host. No main merge is required by this plan; any actual deployment requires separate approval.
5. After PostgREST config/schema reload, use a designated authorized user's **read-only shared RPC** twice: missing/old marker must return HTTP 426, current marker must retain its normal authorized read result. This avoids mutating production merely to probe the hook. If activation is not proved, keep maintenance. Do not substitute a read GET for this POST-RPC check.
6. Run only the separately approved pilot check-in/court/result-refresh operations with current headers. Maintain the existing data-preservation, authorization and concurrency acceptance conditions. Auth runtime under temporary freeze may require already-valid tester sessions; do not broadly relax the freeze to get a PASS.
7. Remove only owned temporary maintenance guards after all required receipts pass. Keep the new permanent compatibility triggers/pre-request hook and the existing DML revocations. Restore only the saved cron states. Never roll back only the frontend to an old direct-DML build after committing the DB transition.

No live freeze, migration, production data mutation, main merge, push, deployment or full Actions QA run is authorized by this document.
