## 1. Core Infrastructure

- [x] 1.1 Create notification database schema and migrations
- [x] 1.2 Implement event bus with typed event definitions
- [x] 1.3 Build notification service with channel routing logic
- [ ] 1.4 Add idempotency key generation and deduplication check

## 2. Delivery Channels

- [x] 2.1 Implement in-app notification storage and retrieval API
- [ ] 2.2 Add WebSocket notification push for real-time delivery
- [ ] 2.3 Implement instant email notification sender
- [ ] 2.4 Build email digest worker with 15-minute batch processing

## 3. User Preferences

- [x] 3.1 Add notification preferences to user settings schema
- [ ] 3.2 Build preferences API endpoints (GET/PUT)
- [ ] 3.3 Integrate preference lookup into notification routing

## 4. API & Integration

- [ ] 4.1 Create /api/notifications endpoints (list, mark-read, mark-all-read)
- [ ] 4.2 Wire up platform events (spec changes, comments, task updates)
- [ ] 4.3 Add notification badge/count to the application header

## 5. Testing & Hardening

- [ ] 5.1 Unit tests for notification service routing logic
- [ ] 5.2 Integration tests for digest worker
- [ ] 5.3 Load test: verify 10k notifications/minute throughput
- [ ] 5.4 End-to-end test: event -> notification -> delivery
