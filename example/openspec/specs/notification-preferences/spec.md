# Notification Preferences

### Email Notification Toggle

The system SHALL allow users to enable or disable email notifications globally through their account settings.

#### Scenario: User disables email
WHEN a user sets email_notifications to false
THEN no email notifications are sent to that user
AND in-app notifications continue to function

### Preference Persistence

User notification preferences SHALL be stored persistently and survive session restarts.

#### Scenario: Preferences survive logout
WHEN a user configures preferences and logs out
THEN upon logging back in their preferences are unchanged
