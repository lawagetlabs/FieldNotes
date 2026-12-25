# Production Redis and background worker

## Current use

The API uses Redis through BullMQ for the `fieldnotes-notifications` queue and queries queue counts in `GET /health`. The separate worker uses BullMQ/ioredis and currently runs with `concurrency: 5`. Submission-created and submission-updated events are enqueued. The worker currently logs the event type and ID; it does **not** deliver notifications or email.

Redis is therefore a current service dependency. MongoDB, Kafka, RabbitMQ, and WebSockets are not used by the repository.

## Provider and connection

Use a managed Redis-compatible service with a **TLS TCP/Redis protocol endpoint** and support for blocking Redis commands and duplicated client connections. BullMQ uses ioredis, and workers need a blocking connection. Do not configure a REST-only endpoint. Render Key Value is the simplest same-provider option in the recommended deployment; Upstash is an alternative only after verifying its Redis TCP endpoint, TLS, BullMQ commands, limits, and persistence against staging.

1. Create separate staging and production Redis/Key Value instances.
2. Put each service in the same region as its API and worker.
3. Enable authentication/TLS and private networking where available.
4. Add the provider-issued connection string as `REDIS_URL` in both the API and worker. Use `rediss://` when the provider requires TLS. Percent-encode special characters in credentials.
5. Restrict access to the application services. Do not expose Redis to the public internet.
6. Verify `GET /health` reports `services.redis: true`, then submit a test event and confirm the worker consumes it.

## Worker deployment

Deploy one independent worker process, not a worker inside each API replica:

```sh
npm ci
npm run build -w @fieldnotes/worker
npm run start -w @fieldnotes/worker
```

Required worker environment: `REDIS_URL`. `LOG_LEVEL` is optional (defaults to `info`). The worker has no HTTP port or health endpoint. Use the host's process health/restart status and logs; add queue-depth/oldest-job alerts before relying on it for important work.

The API should only enqueue jobs; scale and deploy the worker as a separate service. BullMQ prevents a job from being processed by two healthy workers at once, but adding workers does not make current handlers deliver email.

## Reliability settings and limitations

Current settings: worker concurrency 5; producer uses `notifications.add(name, data)` with no explicit `attempts`, backoff, deduplication, or completion/failure retention policy. A thrown handler error is logged as failed, but default job retry semantics are not an approved production retry policy. The current handler just logs and returns, which marks the job completed.

Before enabling real notification jobs:

- Set explicit retry attempts and exponential backoff appropriate to the operation.
- Make handlers idempotent; use stable job IDs/deduplication keys for retried events.
- Set bounded completed/failed-job retention and define a dead-letter/replay procedure.
- Never place private research content, source text, or credentials in job payloads or logs. Keep payloads to minimal record IDs.
- Alert on failed jobs, queue growth, stalled jobs, worker restarts, and Redis memory/connection pressure.
- Choose persistence/replication based on the queue's recovery requirements. Queue jobs are not the system of record; important notifications should be reproducible from database state.
- Do not share one Redis instance with unrelated workloads that could evict BullMQ data.
- Size Redis for queue backlog and BullMQ metadata; monitor memory and connections. Do not disable eviction/persistence protections without a deliberate provider-specific design.

No WebSocket or real-time push service is required by the current application.

## Free-tier caution

Upstash's current free Redis plan is advertised with 250 MB, 10 GB monthly bandwidth, and 500,000 commands/month. This is useful for development but is not a high-availability production guarantee. Its production pack is an additional $200/month/database according to its pricing page; compare provider durability/support before committing sensitive workflows to any tier.

## References

- [BullMQ connection requirements](https://docs.bullmq.io/guide/connections)
- [Upstash Redis pricing](https://upstash.com/pricing/redis)
- [Render Key Value pricing](https://render.com/pricing)
