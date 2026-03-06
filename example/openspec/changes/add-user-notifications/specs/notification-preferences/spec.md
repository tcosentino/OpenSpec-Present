# Notification Preferences

### [MODIFIED] Email Notification Toggle

The system SHALL allow users to enable or disable email notifications on a per-event-type basis through their account settings. Users can set a global default and override it for specific event types.

#### Scenario: User disables email globally
WHEN a user sets the global email_notifications preference to false
THEN no email notifications are sent for any event type
AND in-app notifications continue to function

#### Scenario: User overrides for specific event
WHEN a user has email globally disabled but enables it for "comment" events
THEN email notifications are sent only for comment events
AND all other event types respect the global setting

### [MODIFIED] Preference Persistence

User notification preferences SHALL be stored persistently and survive session restarts. Preferences include: channel selection per event type, digest frequency, and quiet hours.

#### Scenario: Preferences survive logout
WHEN a user configures preferences and logs out
THEN upon logging back in their preferences are unchanged

#### Scenario: New preference fields have defaults
WHEN an existing user accesses notification preferences for the first time after upgrade
THEN new fields (digest_frequency, quiet_hours) are populated with system defaults
AND existing preferences (email_notifications) are preserved

### [ADDED] Channel Selection

The system SHALL allow users to select their preferred notification channels (in-app, email-instant, email-digest) independently for each event type.

#### Scenario: Configure per-event channels
WHEN a user sets comment events to email-instant and task events to email-digest
THEN comment notifications are emailed immediately
AND task notifications are batched into the next digest

### [ADDED] Quiet Hours

The system SHALL support quiet hours during which real-time notifications are suppressed and batched for later delivery.

#### Scenario: Notification during quiet hours
WHEN a notification is generated during a user's configured quiet hours
THEN the notification is stored but not delivered via real-time channels
AND it is included in the next delivery window after quiet hours end
