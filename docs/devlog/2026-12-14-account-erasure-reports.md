# Account deletion: reports and diagnostics no longer keep the id (R-ACCOUNT-DELETE-03)

2026-12-14. Owner: "Fix them", after the privacy-policy survey found tables that hold a player id with no foreign
key to `auth.users`: crash reports, bug reports (inside the stored JSON), message reports, name flags, the
moderation log, and the client write-failure log. Deleting the account left the id behind in all of them, and
crash reports had no expiry at all.

`2027-01-04-account-erasure-reports.sql` adds an erasure step the purge calls, and a daily prune (crash reports
180 days, client write failures 90). It does not use `ops.retention_run`: that function's rules are one hard-coded
`case`, and rewriting it for two more tables was more risk than a small separate job.

Lesson for new tables: a uuid column that names a player needs a foreign key to `auth.users`, or a line in
`maint.account__erase_reports`. Nothing checks this automatically yet.
