## Why

Users currently have no way to receive timely updates about events that matter to them within the platform. When a collaborator comments on their spec, when a proposal they're watching gets updated, or when a task they own is modified, they only find out by manually checking.

This creates friction in collaborative workflows and slows down the feedback loop between team members working on specifications together.

## What Changes

We are adding a notification system that delivers real-time and batched notifications to users across multiple channels (in-app, email, webhook). The system will be event-driven, extensible, and respect user preferences for delivery timing and channel selection.

Key additions:
- Event bus for capturing platform events (spec changes, comments, task updates)
- Notification service that routes events to the appropriate channels
- User preference management for controlling notification behavior
- In-app notification center with read/unread state
- Email digest system for batched delivery

## Capabilities

### New Capabilities
- `notification-service`: Core notification routing engine that receives events and dispatches to configured channels
- `notification-digest`: Email digest system that batches notifications and delivers on user-configured schedule

### Modified Capabilities
- `notification-preferences`: Updated user preference system to include notification channel and frequency settings

## Impact

- New database tables for notification storage and user preferences
- New background worker for digest processing
- WebSocket integration for real-time in-app delivery
- Email service dependency (SendGrid or similar)
- API surface addition: /api/notifications/* endpoints
