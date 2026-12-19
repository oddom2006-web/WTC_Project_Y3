::: {align="center"}
# ITEA3express

### Logistics & Delivery Management System

**Connecting Cambodia through smarter delivery solutions.**

A full-stack logistics platform for parcel booking, branch operations,
delivery management, online payments, and real-time parcel tracking.
:::

------------------------------------------------------------------------

## Table of Contents

-   [1. Project Overview](#1-project-overview)
-   [2. Key Features](#2-key-features)
-   [3. Technology Stack](#3-technology-stack)
-   [4. System Architecture](#4-system-architecture)
-   [5. Project Structure](#5-project-structure)
-   [6. Installation and Setup](#6-installation-and-setup)
-   [7. Environment Configuration](#7-environment-configuration)
-   [8. Using the Application](#8-using-the-application)
-   [9. Order Lifecycle and Pricing](#9-order-lifecycle-and-pricing)
-   [10. Payment Integration](#10-payment-integration)
-   [11. API Overview](#11-api-overview)
-   [12. Database Overview](#12-database-overview)
-   [13. Security and Access Control](#13-security-and-access-control)
-   [14. Testing](#14-testing)
-   [15. Troubleshooting](#15-troubleshooting)
-   [16. Production Deployment](#16-production-deployment)
-   [17. Project Status and Roadmap](#17-project-status-and-roadmap)
-   [18. Acknowledgements](#18-acknowledgements)

------------------------------------------------------------------------

## 1. Project Overview

**ITEA3express** is a web-based logistics and delivery management system
designed to support the day-to-day operations of a parcel delivery
service in Cambodia.

The platform provides a centralized system where customers can create
delivery orders and make payments, administrators can manage operations,
branch employees can process incoming and outgoing parcels, and drivers
can complete assigned deliveries.

Customers and visitors can also track parcels using a tracking ID. For
active deliveries, the platform provides map-based tracking and driver
location updates.

The system is built with a **Next.js frontend**, a **Laravel REST API**,
and a **MySQL database**, with Docker Compose used to manage the
application services.

### Project Objectives

-   Digitize parcel booking and delivery operations.
-   Provide a centralized platform for customers, drivers, employees,
    and administrators.
-   Support direct delivery and branch-to-branch parcel services.
-   Improve delivery visibility through map-based tracking.
-   Provide flexible payment options, including cash and supported QR
    payment services.
-   Support operations across Cambodia through branch locations.

------------------------------------------------------------------------

## 2. Key Features

### User Roles

  -----------------------------------------------------------------------
  Role                                Main capabilities
  ----------------------------------- -----------------------------------
  **Visitor**                         Track a parcel using its tracking
                                      ID without creating an account.

  **Customer**                        Create delivery orders, review
                                      prices, make payments, view order
                                      progress, cancel eligible pending
                                      orders, and receive notifications.

  **Driver**                          View assigned deliveries, update
                                      delivery statuses, share GPS
                                      location, and record cash
                                      collection.

  **Branch Employee**                 Process parcels at an assigned
                                      branch, record parcel arrivals and
                                      handovers, create walk-in orders,
                                      and record payments.

  **Administrator**                   Manage users and branches, approve
                                      or reject orders, assign drivers,
                                      monitor driver locations, review
                                      reports, and manage payment
                                      corrections.
  -----------------------------------------------------------------------

### Platform Highlights

-   **Two delivery services:** Direct door-to-door delivery and branch
    drop-off.
-   **Server-side pricing:** Delivery prices are calculated and
    validated by the backend.
-   **Live parcel tracking:** Map-based tracking with road routes and
    estimated arrival times.
-   **Driver location updates:** Active driver locations can be shared
    with the platform.
-   **Authentication:** Email/password login, optional Google sign-in,
    and password reset.
-   **Payment options:** Cash, Bakong KHQR, and ABA PayWay integration.
-   **Role-based access:** Access is controlled by backend authorization
    rules.
-   **Bilingual interface:** English and Khmer language support.
-   **Theme support:** Light and dark interface themes.

------------------------------------------------------------------------

## 3. Technology Stack

  Layer                     Technology
  ------------------------- ---------------------------------
  Frontend framework        Next.js 14 (App Router)
  UI library                React 18
  Programming language      TypeScript
  Styling                   CSS Modules
  Backend framework         Laravel 12
  Backend language          PHP 8.2+
  API architecture          REST API
  API authentication        Laravel Sanctum bearer tokens
  Database                  MySQL 8
  Maps                      Leaflet and OpenStreetMap
  Real-time communication   Laravel Reverb and Laravel Echo
  Route calculation         OSRM
  QR payments               Bakong KHQR and ABA PayWay
  Containers                Docker and Docker Compose
  Backend testing           PHPUnit
  Frontend validation       TypeScript compiler

------------------------------------------------------------------------

## 4. System Architecture

ITEA3express uses a client-server architecture. The Next.js frontend
communicates with the Laravel backend through REST API requests. Laravel
handles business logic, authentication, authorization, database
operations, pricing, and payment processing.

``` text
                         CUSTOMER / STAFF / DRIVER
                                    |
                                    v
                         Next.js Web Application
                                Port 3000
                                    |
                              HTTPS / REST
                                    |
                                    v
                         Laravel REST API
                                Port 8000
                                    |
              +---------------------+---------------------+
              |                     |                     |
              v                     v                     v
          MySQL 8                 OSRM              Payment Services
         Database             Route Engine          Bakong / ABA
              |
              |
              +-------------------------------------------+

                         Real-time Communication
                                    |
                                    v
                         Laravel Reverb
                                Port 8080
                                    |
                                    v
                         Next.js / Laravel Echo
```

### Main Components

  -----------------------------------------------------------------------
  Component                           Responsibility
  ----------------------------------- -----------------------------------
  **Next.js frontend**                User interface, dashboards, forms,
                                      maps, and client-side interactions.

  **Laravel API**                     Business logic, authentication,
                                      permissions, order processing, and
                                      payment operations.

  **MySQL**                           Persistent storage for users,
                                      branches, orders, payments, and
                                      related records.

  **Laravel Reverb**                  WebSocket communication for
                                      real-time updates.

  **OSRM**                            Road-distance routing and estimated
                                      travel times.

  **Bakong / ABA PayWay**             QR payment services.
  -----------------------------------------------------------------------

### Real-Time Tracking Flow

1.  A driver shares their GPS location while carrying out an active
    delivery.
2.  The frontend sends location updates to the Laravel API.
3.  The backend stores the latest driver location.
4.  Authorized dashboards receive updates through Laravel Reverb.
5.  Public tracking pages retrieve limited tracking information through
    a public endpoint.

**Privacy note:** Public tracking responses are designed to expose
delivery statuses and timestamps without revealing personal contact
details, addresses, or payment information.

------------------------------------------------------------------------

## 5. Project Structure

``` text
DOM_EXPRESS/
├── docker-compose.yml
├── docker-compose.osrm.yml
├── docker-compose.mail.yml
├── docker-compose.test.yml
│
├── backend/                         # Laravel REST API
│   ├── app/
│   │   ├── Http/Controllers/Api/
│   │   │   ├── Auth
│   │   │   ├── Order
│   │   │   ├── User
│   │   │   ├── Branch
│   │   │   ├── Notification
│   │   │   ├── Payment
│   │   │   ├── DriverLocation
│   │   │   ├── Quote
│   │   │   ├── Route
│   │   │   └── PublicTracking
│   │   ├── Models/
│   │   ├── Policies/
│   │   ├── Services/
│   │   └── Support/
│   ├── config/
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/
│   ├── routes/
│   ├── tests/
│   └── docker/
│
└── frontend/                        # Next.js application
    └── src/
        ├── app/                     # Application pages and routes
        ├── components/              # Reusable UI components
        ├── context/                 # Authentication, language, and theme
        ├── lib/                     # API client and shared utilities
        ├── locales/                 # English and Khmer translations
        └── middleware.ts            # Frontend route protection
```

### Important Directories

-   `backend/app/Http/Controllers/Api/` --- API request handling.
-   `backend/app/Models/` --- Database models.
-   `backend/app/Policies/` --- Authorization rules.
-   `backend/app/Services/` --- Pricing, routing, payment, and
    authentication services.
-   `backend/database/migrations/` --- Database schema definitions.
-   `backend/database/seeders/` --- Initial and demonstration data.
-   `frontend/src/app/` --- Application pages and dashboards.
-   `frontend/src/components/` --- Reusable interface components.
-   `frontend/src/lib/` --- API communication and shared helper
    functions.

------------------------------------------------------------------------

## 6. Installation and Setup

### Prerequisites

Make sure the following tools are installed:

-   [Docker Desktop](https://www.docker.com/products/docker-desktop/)
    with Docker Compose
-   [Git](https://git-scm.com/)
-   Internet connection for map data, map tiles, and package
    installation
-   Node.js 20+ if you plan to run frontend commands outside Docker

### Step 1: Clone the Repository

``` bash
git clone <your-repository-url> DOM_EXPRESS
cd DOM_EXPRESS
```

### Step 2: Configure the Backend Environment

Copy the example environment file:

**Windows PowerShell**

``` powershell
Copy-Item backend\.env.docker.example backend\.env.docker
```

**macOS / Linux**

``` bash
cp backend/.env.docker.example backend/.env.docker
```

Edit `backend/.env.docker` and configure the required values. See
[Environment Configuration](#7-environment-configuration).

### Step 3: Install Frontend Dependencies

``` bash
cd frontend
npm install
cd ..
```

### Step 4: Build and Start the Application

``` bash
docker compose up --build -d
```

The first startup may take several minutes because the routing service
downloads and prepares Cambodia map data.

To monitor the routing setup:

``` bash
docker compose logs -f osrm-download osrm-prep osrm
```

### Step 5: Access the Application

  Service                    Local address
  -------------------------- ---------------------------
  Web application            http://localhost:3000
  Laravel API                http://localhost:8000/api
  WebSocket server           ws://localhost:8080
  Mailpit inbox (optional)   http://localhost:8025

### Everyday Docker Commands

``` bash
# Check running containers
docker compose ps

# View API logs
docker compose logs -f api

# Rebuild and restart services
docker compose up --build -d

# Stop services without deleting database data
docker compose down

# Stop services and delete volumes, including database data
docker compose down -v
```

> **Warning:** `docker compose down -v` deletes Docker volumes and can
> permanently remove your local database data. Back up important data
> before running it.

### Initial Database Setup

The API container runs Laravel migrations during startup. Demo data is
controlled by `RUN_SEEDER`.

When `RUN_SEEDER=true`, the configured demo seeder creates demonstration
accounts and data. Review `backend/database/seeders/DemoSeeder.php` for
the current demo credentials.

Disable demo seeding after initial setup:

``` env
RUN_SEEDER=false
```

Do not use default demonstration credentials in a publicly accessible
deployment.

------------------------------------------------------------------------

## 7. Environment Configuration

Backend settings are stored in:

``` text
backend/.env.docker
```

Frontend public settings are supplied as build arguments in the `web`
service of `docker-compose.yml`.

After changing a `NEXT_PUBLIC_*` build argument, rebuild the frontend
image:

``` bash
docker compose up --build -d
```

### Database Configuration

The database credentials in Docker Compose and Laravel must match.

  Docker Compose setting   Laravel environment setting
  ------------------------ -----------------------------
  `MYSQL_DATABASE`         `DB_DATABASE`
  `MYSQL_USER`             `DB_USERNAME`
  `MYSQL_PASSWORD`         `DB_PASSWORD`

Use a dedicated database user rather than the MySQL `root` account.

### Core Application Settings

  Variable             Purpose
  -------------------- ---------------------------------------------------
  `APP_ENV`            Application environment, such as `production`.
  `APP_DEBUG`          Enables or disables detailed debug output.
  `APP_URL`            Public backend URL.
  `APP_KEY`            Laravel application encryption key.
  `DB_*`               Database connection settings.
  `FRONTEND_URL`       Allowed frontend origins for CORS.
  `APP_FRONTEND_URL`   Frontend URL used in password-reset emails.
  `RUN_SEEDER`         Controls whether demo data is created at startup.

### Real-Time Tracking (Laravel Reverb)

  Variable                 Purpose
  ------------------------ -----------------------------------------------
  `BROADCAST_CONNECTION`   Set to `reverb` to enable broadcasting.
  `REVERB_APP_ID`          Reverb application ID.
  `REVERB_APP_KEY`         Reverb application key.
  `REVERB_APP_SECRET`      Reverb application secret.
  `REVERB_HOST`            Host used by the browser to connect.
  `REVERB_PORT`            WebSocket connection port.
  `REVERB_SCHEME`          Connection scheme, such as `http` or `https`.
  `REVERB_SERVER_HOST`     Internal server binding address.
  `REVERB_SERVER_PORT`     Internal server port.

The frontend's `NEXT_PUBLIC_REVERB_APP_KEY`, host, port, and scheme must
correspond to the backend Reverb configuration.

### Frontend Build Arguments

The web service may use the following public build arguments:

``` env
NEXT_PUBLIC_API_URL=
NEXT_PUBLIC_REVERB_APP_KEY=
NEXT_PUBLIC_REVERB_HOST=
NEXT_PUBLIC_REVERB_PORT=
NEXT_PUBLIC_REVERB_SCHEME=
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
```

### Routing Configuration

  -----------------------------------------------------------------------
  Setting                             Purpose
  ----------------------------------- -----------------------------------
  `ROUTING_URL`                       OSRM service address. The Docker
                                      service address is typically
                                      `http://osrm:5000`.

  `ROUTE_ETA_FACTOR`                  Multiplier used for estimated
                                      arrival time.

  `ROUTING_TIMEOUT`                   Maximum routing request duration.
  -----------------------------------------------------------------------

For local Docker deployment, use the self-hosted OSRM service rather
than relying on its public demo server for production traffic.

### Pricing Configuration

Delivery pricing is centralized in:

``` text
backend/config/pricing.php
```

This file defines the base fee, weight-based fee, distance-based fee,
minimum price, and related pricing constraints for each delivery method.

### Google Authentication

Configure:

-   `GOOGLE_CLIENT_ID` in the backend environment.
-   `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in the frontend build arguments.

Create a Web application OAuth client in Google Cloud Console and add
the correct frontend domain under authorized JavaScript origins.

### Email Configuration

The application uses Laravel mail settings for password-reset emails.

Important variables include:

``` env
MAIL_MAILER=
MAIL_HOST=
MAIL_PORT=
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM_ADDRESS=
MAIL_FROM_NAME=
```

For local testing, Mailpit can be enabled through the optional Compose
file. Alternatively, use `MAIL_MAILER=log` to write email output to the
Laravel log.

### Payment Configuration

Payment settings are stored in the backend environment.

**Bakong KHQR:**

``` env
BAKONG_ENABLED=
BAKONG_ACCOUNT_ID=
BAKONG_ACCOUNT_TYPE=
BAKONG_MERCHANT_NAME=
BAKONG_MERCHANT_CITY=
BAKONG_TOKEN=
BAKONG_API_URL=
```

**ABA PayWay:**

``` env
PAYWAY_ENABLED=
PAYWAY_MERCHANT_ID=
PAYWAY_API_KEY=
PAYWAY_BASE_URL=
PAYWAY_CALLBACK_URL=
PAYWAY_QR_TEMPLATE=
PAYWAY_AMOUNT_HASH_FORMAT=
```

Also configure:

``` env
PAYMENT_CURRENCY=USD
PAYMENT_EXPIRE_MINUTES=
```

> **Security:** Never commit `.env.docker`, API tokens, payment
> credentials, application secrets, or other sensitive configuration
> files to Git.

------------------------------------------------------------------------

## 8. Using the Application

The following workflow describes the main user journey.

### 1. Visitor --- Parcel Tracking

1.  Open the homepage.
2.  Find the parcel tracking section.
3.  Enter a valid tracking ID.
4.  View the available delivery status and tracking information.

Visitors can track parcels without signing in.

### 2. Customer --- Create a Delivery Order

1.  Sign in to a customer account.
2.  Open the order creation interface.
3.  Select a delivery method:
    -   Door-to-door delivery.
    -   Branch drop-off.
4.  Enter the sender, receiver, and parcel details.
5.  Select pickup and destination locations.
6.  Review the calculated delivery price.
7.  Select a payment method.
8.  Submit the order and keep the tracking ID.

### 3. Administrator --- Manage Orders

1.  Open the administrator dashboard.
2.  Review incoming orders.
3.  Approve or reject orders.
4.  Assign an available driver.
5.  Monitor delivery progress and driver locations.
6.  Review reports and payment records.

### 4. Driver --- Complete Deliveries

1.  Sign in to the driver dashboard.
2.  View assigned deliveries.
3.  Follow the delivery workflow.
4.  Update the order status as the parcel progresses.
5.  Share GPS location while the delivery is active.
6.  Record cash collection when applicable.

### 5. Branch Employee --- Process Parcels

1.  Sign in to the employee dashboard.
2.  View parcels associated with the employee's branch.
3.  Record parcel arrivals.
4.  Process parcel handovers.
5.  Create walk-in orders when required.
6.  Record cash or bank-transfer payments.

### 6. Customer --- Follow Delivery Progress

Customers can open their order history to view order details, payment
information, delivery progress, and available tracking information.

Order cancellation is available only while the order remains pending.

------------------------------------------------------------------------

## 9. Order Lifecycle and Pricing

### Order Status Workflow

The main order lifecycle is:

``` text
Pending
   |
   v
Approved
   |
   v
Assigned
   |
   v
Picked Up
   |
   v
In Transit
   |
   v
Arrived (when applicable)
   |
   v
Out for Delivery
   |
   v
Delivered
```

An order may also be marked as `failed` or `rejected` when applicable.

### Status Permissions

The backend validates status changes according to user roles.

  -----------------------------------------------------------------------
  Role                                Allowed actions
  ----------------------------------- -----------------------------------
  Customer                            Cancel an order while it is
                                      pending.

  Driver                              Update assigned orders through
                                      permitted delivery stages.

  Branch employee                     Process parcel arrival and handover
                                      for the employee's branch.

  Administrator                       Manage and correct order statuses.
  -----------------------------------------------------------------------

Completed orders (`delivered`, `failed`, and `rejected`) are locked
against further changes by non-admin users.

### Delivery Pricing

Pricing is calculated on the backend using the configuration in:

``` text
backend/config/pricing.php
```

The general formula is:

``` text
Delivery Price = Base Fee
               + (Weight × Price per KG)
               + (Distance × Price per KM)
```

The final price cannot be lower than the configured minimum.

**Default example values:**

  Delivery method     Base fee   Per KG   Per KM   Minimum
  ----------------- ---------- -------- -------- ---------
  Direct                \$1.50   \$0.60   \$0.15    \$2.00
  Branch drop-off       \$0.50   \$0.35   \$0.05    \$1.00

Branch drop-off pricing is additionally constrained so it cannot exceed
85% of the equivalent direct delivery price.

If the routing service is unavailable, the system can estimate distance
using straight-line distance multiplied by `1.3`.

> These are configurable demonstration values. Review
> `backend/config/pricing.php` for the actual values used by your
> deployment.

------------------------------------------------------------------------

## 10. Payment Integration

ITEA3express supports multiple payment methods.

### Cash Payment

-   A driver or branch employee can record cash collection.
-   Each payment is stored as a separate payment record.
-   The system records the user who collected the payment.

### Bakong KHQR

-   The backend generates a dynamic KHQR payment request.
-   The customer scans the QR code using a compatible banking
    application.
-   The backend checks payment status and validates the account, amount,
    and currency.

### ABA PayWay

-   The backend requests a QR payment from ABA PayWay.
-   The integration supports the configured PayWay environment.
-   Sandbox QR codes may be for visual testing only and may not
    represent a real completed transaction.

### Payment Corrections

Administrators can correct an order's payment status when necessary. A
written reason is required for the correction.

The price of an order that has been paid is protected from ordinary
changes.

### Payment Integration Notes

-   Real payment processing requires valid merchant credentials.
-   Sandbox behavior may differ from production.
-   Bakong API connectivity can depend on the hosting server's network
    location.
-   Bakong tokens may expire and require renewal.

To test the KHQR text generator:

``` bash
docker compose exec api php artisan payments:khqr-test
```

------------------------------------------------------------------------

## 11. API Overview

The backend exposes a REST API under:

``` text
/api
```

Most protected endpoints require a Laravel Sanctum bearer token:

``` http
Authorization: Bearer <token>
```

### Main API Areas

  --------------------------------------------------------------------------
  Area                                Example endpoints
  ----------------------------------- --------------------------------------
  **Authentication**                  `POST /register`, `POST /login`,
                                      `POST /auth/google`, `POST /logout`,
                                      `GET /me`

  **Password recovery**               `POST /forgot-password`,
                                      `POST /reset-password`

  **Public tracking**                 `GET /track/{trackingId}`,
                                      `GET /track/{trackingId}/live`

  **Orders**                          `GET /orders`, `GET /orders/{id}`,
                                      `POST /orders`, `PATCH /orders/{id}`,
                                      `POST /orders/{id}/status`

  **Pricing and maps**                `POST /quote`, `GET /route`,
                                      `GET /branches`

  **Branch management**               `POST /branches`, `PATCH /branches`,
                                      `DELETE /branches`

  **User management**                 `GET /users`, `GET/PATCH /users/{id}`,
                                      `POST /users`, `DELETE /users/{id}`

  **Notifications**                   `GET /notifications`,
                                      `GET /notifications/unread-count`,
                                      `POST /notifications`

  **Driver locations**                `POST /driver/location`,
                                      `GET /driver-locations`,
                                      `GET /orders/{id}/location`

  **Payments**                        `GET /payments/config`,
                                      `GET /payments/{id}`,
                                      `GET /orders/{id}/payments`

  **Payment operations**              `POST /orders/{id}/payments/online`,
                                      payment collection and administrative
                                      override operations

  **WebSocket authorization**         `POST /broadcasting/auth`

  **Payment webhook**                 `POST /webhooks/payway`
  --------------------------------------------------------------------------

The exact routes, HTTP methods, middleware, and permissions are defined
in:

``` text
backend/routes/api.php
backend/routes/channels.php
```

Rate limits are applied to sensitive operations such as authentication,
registration, password reset, route quotes, payments, and public
tracking.

------------------------------------------------------------------------

## 12. Database Overview

ITEA3express uses **MySQL 8** for persistent application data.

The database schema is maintained through Laravel migrations in:

``` text
backend/database/migrations/
```

### Main Database Tables

  -----------------------------------------------------------------------
  Table                               Description
  ----------------------------------- -----------------------------------
  `users`                             User accounts, roles, branch
                                      assignments, vehicle information,
                                      and Google account identifiers.

  `branches`                          Branch names, addresses, and
                                      geographical coordinates.

  `orders`                            Parcel information, sender and
                                      receiver details, service type,
                                      status, price, payment information,
                                      locations, assigned driver, and
                                      tracking ID.

  `order_history`                     Order status changes, timestamps,
                                      and notes.

  `payments`                          Payment attempts and receipts,
                                      including provider, amount, status,
                                      collector, and QR data.

  `notifications`                     In-app notifications associated
                                      with users.

  `driver_locations`                  Latest recorded GPS position for
                                      each driver.

  `personal_access_tokens`            Laravel Sanctum authentication
                                      tokens.

  `password_reset_tokens`             Password-reset token records.
  -----------------------------------------------------------------------

Database migrations are executed by the backend during application
startup according to the configured container startup process.

------------------------------------------------------------------------

## 13. Security and Access Control

Security is enforced primarily by the Laravel backend.

### Role-Based Authorization

-   **Customers** can access their own orders.
-   **Drivers** can access deliveries assigned to them.
-   **Branch employees** can access orders associated with their
    assigned branch.
-   **Administrators** can manage platform-wide operations.

Policies and shared order-access logic are used to enforce these
restrictions.

### Additional Security Measures

-   Passwords are securely hashed.
-   Laravel Sanctum protects authenticated API requests.
-   Backend validation controls order status transitions.
-   Delivery prices are calculated and validated on the server.
-   Google sign-in tokens are verified by the backend.
-   Public tracking responses avoid exposing personal information.
-   Sensitive endpoints use rate limiting.
-   Payment corrections require an administrative reason.
-   Environment files and credentials are kept outside version control.

Frontend route protection improves the user experience, but **backend
authorization remains the actual security boundary**.

------------------------------------------------------------------------

## 14. Testing

### Backend Tests

The Laravel test suite covers areas such as:

-   User permissions and authorization.
-   User and notification operations.
-   Payment processing.
-   Delivery pricing.
-   Authentication and password recovery.
-   Google sign-in.
-   KHQR formatting.
-   Public parcel tracking.

Run the automated backend tests with:

``` bash
docker compose --profile test run --rm api-tests
```

The test profile uses a temporary test environment and is designed to
avoid modifying the normal application database.

### Frontend Type Checking

``` bash
cd frontend
npx tsc --noEmit
```

If the TypeScript compiler completes without errors, the frontend type
check has passed.

### Manual Testing

The following areas still require real-world testing:

-   Browser end-to-end workflows.
-   GPS accuracy on physical mobile devices.
-   Real bank payment transactions.
-   Google authentication on the production domain.
-   Email delivery using a production SMTP provider.

------------------------------------------------------------------------

## 15. Troubleshooting

  -----------------------------------------------------------------------
  Problem                             Possible cause and solution
  ----------------------------------- -----------------------------------
  MySQL rejects the `root` user       Configure a dedicated database user
  configuration                       instead of `root`.

  Database access denied              Check that `MYSQL_PASSWORD` and
                                      `DB_PASSWORD` match.

  API returns HTTP 500                Review Laravel logs, check
                                      migrations, and verify environment
                                      configuration.

  Live map does not connect           Check Reverb credentials, host,
                                      port, and frontend build arguments.

  Browser reports a CORS error        Add the exact frontend origin to
                                      `FRONTEND_URL`.

  Frontend environment changes have   Rebuild the frontend image after
  no effect                           changing `NEXT_PUBLIC_*` values.

  Google sign-in does not appear      Verify
                                      `NEXT_PUBLIC_GOOGLE_CLIENT_ID` and
                                      rebuild the web image.

  Password-reset email does not       Check SMTP settings or use
  arrive                              Mailpit/log mailer for local
                                      testing.

  Routes appear as straight lines     Check OSRM startup and routing
                                      configuration.

  ABA QR reports transaction not      This can be expected when using a
  found                               sandbox QR for visual testing.

  Phone does not share GPS            Use HTTPS on deployed sites.
                                      Browser geolocation is generally
                                      restricted to secure contexts.

  Port is already in use              Stop the conflicting service or
                                      change the host-side port mapping
                                      in Docker Compose.
  -----------------------------------------------------------------------

### Useful Diagnostic Commands

``` bash
# Check containers
docker compose ps

# View all service logs
docker compose logs

# View Laravel API logs
docker compose logs -f api

# Check OSRM preparation
docker compose logs -f osrm-prep

# Open a shell inside the API container
docker compose exec api sh

# Inspect the Laravel log
docker compose exec api sh -c "tail -n 60 storage/logs/laravel.log"
```

------------------------------------------------------------------------

## 16. Production Deployment

Before making ITEA3express available to real users, review the following
checklist.

### Infrastructure

-   [ ] Prepare a production server with sufficient CPU, memory, and
    storage.
-   [ ] Configure a domain name.
-   [ ] Enable HTTPS for the frontend and API.
-   [ ] Configure secure WebSocket access using WSS.
-   [ ] Configure a reverse proxy for the application services.
-   [ ] Keep the MySQL database private and do not expose its port
    publicly.

### Application Configuration

-   [ ] Set `APP_ENV=production`.
-   [ ] Set `APP_DEBUG=false`.
-   [ ] Use strong database credentials and application secrets.
-   [ ] Set `RUN_SEEDER=false`.
-   [ ] Remove demonstration accounts and demo login information.
-   [ ] Configure the correct production CORS origins.
-   [ ] Update frontend public environment variables.
-   [ ] Rebuild the frontend after changing build-time variables.

### External Services

-   [ ] Configure production SMTP credentials.
-   [ ] Register the production domain for Google OAuth.
-   [ ] Configure real Bakong merchant credentials.
-   [ ] Configure real ABA PayWay credentials.
-   [ ] Verify GPS tracking over HTTPS.
-   [ ] Confirm that the routing service is accessible.

### Maintenance

-   [ ] Configure automated database backups.
-   [ ] Set up application monitoring and uptime alerts.
-   [ ] Review application and server logs regularly.
-   [ ] Establish a secure application update process.

### Updating the Application

After deploying new code:

``` bash
git pull
docker compose up --build -d
```

Always review migrations and configuration changes before updating a
production database.

------------------------------------------------------------------------

## 17. Project Status and Roadmap

### Implemented Features

-   [x] User authentication and role-based dashboards.
-   [x] Customer parcel booking.
-   [x] Direct and branch drop-off delivery methods.
-   [x] Server-side delivery pricing.
-   [x] Branch management.
-   [x] Driver assignment and delivery status management.
-   [x] Map-based route display.
-   [x] Driver GPS location updates.
-   [x] Public parcel tracking.
-   [x] Cash payment recording.
-   [x] Bakong KHQR integration.
-   [x] ABA PayWay integration.
-   [x] Google sign-in and password recovery.
-   [x] In-app notifications.
-   [x] English and Khmer language support.
-   [x] Automated backend tests.

### Areas Requiring Further Validation

-   Real transactions with bank accounts.
-   Google sign-in on a public production domain.
-   Production email delivery.
-   GPS tracking on physical mobile devices.
-   Khmer translation review across all screens.

### Planned Improvements

-   [ ] Production deployment with HTTPS.
-   [ ] CI/CD pipeline for automated builds and tests.
-   [ ] Proof of delivery using photos and PIN verification.
-   [ ] Telegram or SMS notifications.
-   [ ] Improved customer tracking-link sharing.
-   [ ] Driver and branch cash-settlement workflows.
-   [ ] Reports with CSV export.
-   [ ] Background GPS tracking in a dedicated driver mobile
    application.

------------------------------------------------------------------------

## 18. Acknowledgements

ITEA3express is developed using the following technologies and services:

-   [Next.js](https://nextjs.org/)
-   [React](https://react.dev/)
-   [Laravel](https://laravel.com/)
-   [MySQL](https://www.mysql.com/)
-   [Docker](https://www.docker.com/)
-   [Leaflet](https://leafletjs.com/)
-   [OpenStreetMap](https://www.openstreetmap.org/) --- © OpenStreetMap
    contributors
-   [OSRM](https://project-osrm.org/)
-   [Geofabrik](https://www.geofabrik.de/)
-   [Bakong](https://bakong.nbc.gov.kh/)
-   [ABA Bank](https://www.ababank.com/)

AI-assisted tools were used during development for code generation,
debugging assistance, and documentation support. This statement should
be adjusted to comply with the applicable course or institutional AI-use
policy.

------------------------------------------------------------------------

::: {align="center"}
**ITEA3express --- Logistics & Delivery Management System**

*Connecting Cambodia through smarter delivery solutions.*
:::

**License:** Coursework project --- all rights reserved, unless
otherwise specified.
