# Data model and planned entity relationships

The applied foundation migration `20261229164250_rentping_foundation.sql` establishes the implemented foundation entities. `20261229164453_rentping_foundation_hardening.sql` adds six foreign-key indexes and removes publicly callable privileges from Supabase's automatic RLS event-trigger function while keeping that trigger active. Later tables are design targets. Every organization-scoped relationship should enforce matching organization IDs using composite foreign keys.

```mermaid
erDiagram
  PROFILES ||--o{ ORGANIZATION_MEMBERS : joins
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : contains
  ORGANIZATIONS ||--|| ORGANIZATION_SETTINGS : configures
  ORGANIZATIONS ||--o{ PROPERTIES : owns
  PROPERTIES ||--o{ RENTAL_UNITS : contains
  ORGANIZATIONS ||--o{ TENANTS : registers
  TENANTS ||--o{ TENANCY_AGREEMENTS : signs
  RENTAL_UNITS ||--o{ TENANCY_AGREEMENTS : houses
  TENANCY_AGREEMENTS ||--o{ INVOICES : billed
  INVOICES ||--o{ INVOICE_ITEMS : contains
  INVOICES ||--o{ PAYMENT_ALLOCATIONS : credited
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
  PAYMENTS ||--o{ PAYMENT_PROOFS : evidenced
  RENTAL_UNITS ||--o{ UTILITY_READINGS : meters
  ORGANIZATIONS ||--o{ UTILITY_RATES : defines
  TENANCY_AGREEMENTS ||--o{ SECURITY_DEPOSITS : holds
  ORGANIZATIONS ||--o{ EXPENSES : incurs
  TENANTS ||--o{ MAINTENANCE_REQUESTS : submits
  MAINTENANCE_REQUESTS ||--o{ MAINTENANCE_COMMENTS : discusses
  ORGANIZATIONS ||--o{ NOTIFICATIONS : sends
  NOTIFICATION_TEMPLATES ||--o{ NOTIFICATIONS : formats
  NOTIFICATIONS ||--o{ NOTIFICATION_LOGS : attempts
  ORGANIZATIONS ||--o{ ANNOUNCEMENTS : posts
  SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTIONS : defines
  ORGANIZATIONS ||--o{ SUBSCRIPTIONS : subscribes
  SUBSCRIPTIONS ||--o{ SUBSCRIPTION_PAYMENTS : renews
  ORGANIZATIONS ||--o{ USAGE_RECORDS : tracks
  ORGANIZATIONS ||--o{ INVITATIONS : issues
  ORGANIZATIONS ||--o{ SUPPORT_TICKETS : creates
  ORGANIZATIONS ||--o{ AUDIT_LOGS : records
```

Implemented: profiles, organizations, organization_members, organization_settings, subscription_plans, subscriptions, properties, rental_units, tenants, tenancy_agreements, invoices, invoice_items, payments, payment_allocations, audit_logs. Planned additional tables: payment_proofs, utility_readings, utility_rates, security_deposits, expenses, maintenance_requests, maintenance_comments, notifications, notification_templates, notification_logs, announcements, subscription_payments, usage_records, invitations, support_tickets, webhook_events, scheduled_job_runs. Provider event IDs and job period identifiers must be unique for idempotency. No destructive data deletion on plan expiry.
