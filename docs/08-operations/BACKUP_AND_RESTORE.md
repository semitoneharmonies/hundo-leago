## Mandatory Backup Before Every Deployment — 2026-12-02

Graem requires a fresh, verified, recoverable backup **before every deployment, big or small**. This applies to Leago and Daily, staging and production, frontend-only or backend releases, cosmetic fixes, configuration changes that deploy the site, redeployments, retries, and code rollbacks. A change judged low-risk or read-only is not an exception. This requirement supersedes any narrower or conditional pre-deployment wording elsewhere in the project documentation.

Before triggering each deployment, including a deploy-triggering push, publish, or environment change:

1. Identify the target environment and all its authoritative persistent stores. Back up the main Leago database, Daily database, analytics database, and any other authoritative application files or stores present there; a main-database-only backup is incomplete when companion stores exist.
2. Create a new backup for that deployment using the approved consistent snapshot, encryption, and storage procedures. A scheduled backup, an earlier release's backup, a Git commit, or a provider code rollback point does not replace this fresh data backup. Each subsequent deployment requires its own fresh backup.
3. Complete artifact readback and recovery verification before deployment: verify checksums and identity, decrypt encrypted artifacts, restore into an isolated path, and verify database integrity, foreign keys, and schema as applicable. Never verify restoration by overwriting live data. Record separate capture times when stores are backed up sequentially; do not claim an atomic cross-database snapshot.
4. Record the deployment/release identity, target environment, included stores, backup IDs and capture times, artifact/manifest locations and hashes, verification results, and compatible code/configuration rollback references in the release record. Preserve recoverable artifacts under the existing retention and access rules.
5. **Do not deploy if any required backup is missing, incomplete, failed, or unverified.** Leave the current deployment running and resolve the backup problem first. The requirement is a blocking release gate even for urgent or minor changes.

This is a mandatory operator and agent policy. It does not claim that Netlify, Render, or every deployment tool automatically enforces the gate. A future automated gate must verify the same evidence before it triggers a deployment; a check after deployment is too late.

Backup creation does not authorize a deployment, a live-data correction, or a restore. Restoration remains a separate explicitly authorized operation and must preserve legitimate manager activity that occurred after the backup. Existing offsite-backup requirements continue to apply; a same-disk recovery copy must never be described as offsite protection.
