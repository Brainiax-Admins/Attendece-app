# Database recommendation

Use provisioned PostgreSQL. At the specification's illustrative size of 200 staff, two punches per person per working day is about 100,000 events per year. The important constraints are transactional correctness, availability before the first morning punch, and recoverability—not document-store throughput. A unique index can reject a concurrent duplicate even if two API instances receive it; the same transaction writes the event, hash chain and daily summary.

## Production target
`infra/rds.yaml` describes an encrypted, non-public AWS RDS PostgreSQL primary with a synchronous Multi-AZ standby, at least 14 days of automated backups for point-in-time recovery, TLS required, a managed bootstrap password and deletion protection. This is a deployment template, **not an already running database**. Choose a nearby region after measuring latency from the actual office. Supply private subnets in different zones and the security group of the API or proxy.

Run the API and managed Redis in the same region. Use the migration identity only to create the schema; run the API as the restricted role described by the backend. Use a CA-verified TLS connection and bounded connection pools; use RDS Proxy if autoscaling adds more API connections than the database can comfortably serve. Redis holds short-lived challenges and limits, not the attendance ledger. Treat a Redis outage as “punch temporarily unavailable,” never as permission to accept an unsigned or offline punch.

Before putting employees on it, exercise a standby failover during test traffic, restore a backup into a separate instance and verify the event chains and day totals there. Monitor API readiness, latency, database connections, failover events, free storage and backup freshness. Multi-AZ limits downtime; it does not eliminate the need for retry-safe clients, monitoring or backup restore tests.

## Alternatives
A paid Supabase PostgreSQL deployment can run the relational design behind the same API. Select it only if the specific plan/configuration meets the same non-pausing, zone failover, private connectivity and PITR requirements; a paid plan name alone does not establish that. Cloud SQL HA and Azure zone-redundant PostgreSQL are also suitable. Firestore would require a different data model, transaction strategy and reporting implementation without solving a demonstrated problem here.

Local development services are not a substitute for this deployment. A workstation turned off overnight cannot keep attendance available, regardless of which database engine it runs.
