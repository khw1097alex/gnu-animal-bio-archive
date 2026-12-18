# Access management deployment checklist

Do not merge or activate before reviewing current production rules and testing the proposed rules with the Firebase Emulator. The existing app has public reads and the live rules were not accessible from the GitHub connector. This proposal changes legacy collection access; confirm any other clients/collections before replacement.

1. Verify the existing owner Google account matches the verified email in src/config/admin.js and firestore.rules. Back up existing rules.
2. Test unauthenticated, unverified, pending, active, suspended, rejected, admin, and each feature permission; test direct API reads, self-approval, cross-user reads, PL writes, and admin access. Do not use real profiles in tests.
3. Deploy firestore.rules to the existing Firebase project (Firebase CLI or console) after testing. Use firebase deploy --only firestore:rules --project gnu-animal-archive. No credentials are included.
4. Confirm deployed rules are restrictive; then in the Firebase console create document lab_config/access with numeric field version: 1. Clients cannot write this configuration under the proposed rules. This activation marker is a deployment procedure, not a substitute for server rules.
5. Merge the PR and verify Vercel production deployment. Test real Google sign-in and access revocation with separate test accounts.
6. Confirm privacy notice, retention and deletion procedures before inviting students. Photos are resized to 320px JPEG and stored inside private lab_users documents; no public image URLs. National researcher ID and ORCID are optional. Admin and owner alone may read private profiles.
7. Existing individual/lab performance functions remain session-only demos; no production student assessment or payroll storage is provided. Feature grants allow navigation, not new data-write authority; existing project PI/PL restrictions remain. Project grant allows reading all project documents, not per-project isolation. Review before granting to collaborators.
8. Google Authentication remains available to any eligible Google account; app and database access require approval. Authentication-level blocking is not implemented.

Rollback: remove lab_config/access activation marker via console, review before reverting rules or app. Do not reopen private profile collection access.

Role policy: the existing verified owner is PI; applicants default to PM with no grants. Only PI may assign PL or PM and module checkboxes. A PL preset does not grant administrator access. Project updates require both system PL role and matching project leader email; PM project access is read-only pending finer-grained contributions. Existing role-less records need PI review before PL access. Test escalation and role downgrade, including an assigned project leader whose global role becomes PM.
