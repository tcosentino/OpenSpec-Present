## Context

The platform currently has a basic event logging system that records user actions for audit purposes. This system captures events but does not route them to users. We will build on this existing event infrastructure rather than creating a parallel system.

The notification system needs to handle both synchronous (real-time WebSocket) and asynchronous (email digest) delivery patterns.

## Goals / Non-Goals

### Goals
- Deliver notifications within 2 seconds for real-time channels
- Support at least 3 delivery channels: in-app, email instant, email digest
- Allow users to configure per-event-type preferences
- Ensure no duplicate notifications are delivered
- Scale to 10,000 notifications per minute

### Non-Goals
- Push notifications to mobile devices (future phase)
- SMS delivery channel
- Notification templating engine (use simple string interpolation for now)
- Analytics dashboard for notification metrics

## Decisions

### Event Bus Architecture
We will use an in-process event emitter for the MVP rather than a message queue (e.g., RabbitMQ). This simplifies deployment and is sufficient for our current scale. The interface will be designed so we can swap to a message queue later without changing producers.

### Storage Model
Notifications will be stored in a PostgreSQL table with the following key fields:
- `id`, `user_id`, `event_type`, `payload` (JSONB), `channel`, `status`, `read_at`, `created_at`

An index on `(user_id, read_at, created_at)` supports the primary query pattern: fetching unread notifications ordered by recency.

### Digest Scheduling
Email digests will use a cron-based worker that runs every 15 minutes. It collects undelivered notifications for users who have digest mode enabled, groups them, and sends a single email per user. This avoids the complexity of per-user scheduling while keeping digest delivery reasonably timely.

### Deduplication Strategy
Each event will include a deterministic `idempotency_key` derived from the event type, source entity, and actor. The notification service checks this key before creating a notification record, preventing duplicates from retry logic or event bus replay.

## Risks / Trade-offs

- **In-process event bus** means notifications are lost if the process crashes between event emission and persistence. Acceptable for MVP; mitigated by the existing audit log which can be replayed.
- **15-minute digest window** is a compromise. Shorter windows increase email volume; longer windows reduce timeliness. We may need to make this configurable per-user later.
- **No mobile push** may frustrate users who expect it. We've scoped this out explicitly to keep the MVP focused.
- **WebSocket dependency** for real-time delivery adds infrastructure complexity. Users behind corporate proxies may not get real-time updates (they'll fall back to polling).
