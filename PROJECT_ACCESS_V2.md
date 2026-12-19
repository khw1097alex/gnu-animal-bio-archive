# Project-scoped access V2 — staged release
**Do not publish these rules directly to the current production database until tested against a backup/emulator or separate Firebase test project.** This branch is based on the production application, but the permissions change is intentionally not merged into main.

## Design
- Account approval authorizes membership only. Existing lab_users.role and permissions are retained as legacy compatibility fields and ignored for project access.
- Core documents: research_core_projects/{projectId}. A core document never contains the detailed-project array.
- Detailed documents: research_core_projects/{projectId}/detailed_projects/{subId}. The detailed document is readable only by explicitly assigned members of both scopes.
- Outputs: separate outputs/{outputId} documents. Only PI can confirm or edit a completed output.
- Existing meeting documents retain their original path. New rules resolve membership using the detailed document, not the old array index.
- The PI defines role and specific grants per project; core PL status does not implicitly grant detailed-project access.
- Non-PI users have own profile, dashboard, and personal performance access after approval. Archive/ideas and global performance remain PI-only.
- Legacy full project documents become PI-only. Migration copies the data, does not delete originals, and grants existing participants read-only access until PI explicitly enables editing.

## Test and release sequence
1. Export/backup Firestore and Storage; archive the currently published rules. Run the new rules in an emulator or isolated test project with representative data. Use separate PI, approved PL/PM, unassigned, suspended, and unauthenticated test identities.
2. Test direct SDK reads of legacy/core/detail/output/meeting documents, not only the UI. Verify queries succeed only with the permitted scope. Test revocation and re-assignment, simultaneous subproject creation and team changes, and rejection of privilege escalation.
3. Check the personal performance rules and existing storage rules as well. Do not weaken existing protections. Verify that confirmed outputs remain PI-only, and meeting creation, task management, and own progress are independent permissions.
4. For approved rollout, schedule downtime for project editing, publish verified rules and use the matching V2 application. Create lab_config/projectAccess with numeric version=2 and string state='staging' in the Firebase console. Legacy project writes are blocked in staging.
5. PI dashboard: Migrate Projects, then Verify Migration. Resolve all errors and check source/target counts and actual record content. Meeting records remain in place. Reconcile historical participants without UID manually.
6. Set state='active' only after tests and migration verification succeed. Assign individual permissions in Core Project Information and each Detailed Project Team & Alerts tab. Confirm real student access before resuming work.
7. Keep legacy documents as read-only backup. Do not restore the previous broad member read rules or reopen legacy writes after activating V2; that would expose data or produce diverging sources of truth.

## Known constraints / review
- The migration is atomic per core project, max 450 document writes per project, and rejects invalid or duplicate IDs. Large projects require a separate controlled migration plan.
- Core membership uses the existing one-primary-PL team picker. Detailed projects can have independent PL/PM roles. New delegated subprojects initially contain the creator with read-only detailed access; PI assigns further participants and grants.
- Core and detailed document deletion is disabled in V2 to preserve records. Core-level aggregate charts for non-PI users include only accessible detailed projects.
- Legacy source is not synchronized with V2 after activation.
- Vercel build checks do not validate Firestore rule compilation or authorization behavior. Those tests and production migration must be completed before switching the live system.
