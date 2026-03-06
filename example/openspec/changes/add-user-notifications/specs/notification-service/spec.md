# Notification Service

### [ADDED] Event Reception

The notification service SHALL accept typed events from the event bus containing at minimum: event_type, actor_id, target_entity_type, target_entity_id, and payload.

#### Scenario: Valid event received
WHEN a valid event is emitted on the event bus
THEN the notification service creates a notification record for each subscribed user
AND routes the notification to the user's configured channels

#### Scenario: Malformed event
WHEN an event missing required fields is received
THEN the service logs a warning and discards the event
AND no notification records are created

### [ADDED] Channel Routing

The notification service SHALL route each notification to the delivery channel(s) configured in the recipient's preferences. If no preferences exist, the default channel is in-app only.

#### Scenario: User with multiple channels
WHEN a user has configured both in-app and email-instant channels
THEN the notification is delivered to both channels
AND each delivery is tracked independently

#### Scenario: User with no preferences
WHEN a user has no notification preferences configured
THEN the notification is delivered to the in-app channel only

### [ADDED] Deduplication

The notification service SHALL generate an idempotency key for each event and check for existing notifications with the same key before creating a new record.

#### Scenario: Duplicate event
WHEN an event with an existing idempotency key is received
THEN no new notification record is created
AND the existing notification is not modified

#### Scenario: Similar but distinct events
WHEN two events have the same type and target but different actors
THEN both produce separate notification records with different idempotency keys
