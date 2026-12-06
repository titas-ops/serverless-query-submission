# Cakewalk

A serverless bakery storefront for **Cakewalk**, Kolkata. Customers browse the menu, build a cart and place an order, or send a question through the "Ask here" form. Everything the shop needs to know lands in DynamoDB and in the owner's inbox.

**Live demo:** `https://titas-ops.github.io/CakeWalk/` *(replace with your CloudFront domain)*

---

## About Cakewalk

Welcome to Cakewalk, where the art of baking meets the pleasure of indulgence.

Based in Sector V, Kolkata, Cakewalk is a boutique bakery and pâtisserie dedicated to creating delightful experiences through thoughtfully crafted desserts. From delicate pastries and indulgent brownies to freshly baked cookies, exquisite macarons and beautifully finished celebration cakes, every creation is made to make life's little moments a little more special.

We believe exceptional desserts begin with quality ingredients, thoughtful preparation and an appreciation for the finer details. Whether you're celebrating a milestone, sharing a quiet afternoon treat or simply indulging a craving, there's always something special waiting at Cakewalk.

*Crafted with care. Made to be remembered.*

📍 EM-4/1, EM Block, Sector V, Bidhannagar, Kolkata, West Bengal – 700091

---

## Features

**Storefront**
- 14 products across Cookies, Brownies, Macarons, Bento Cake, Cakes and Tarts & Treats, with category filters and "choose your mood" shortcuts
- Per-product size and flavour selection, plus an optional customisation note (name on cake, message, special request)
- Cart drawer with quantity controls, saved in the browser (`localStorage`) for up to 7 days
- Order form with inline validation: name, 10-digit phone, email, delivery address
- "Questions? Ask here" contact form

**Backend**
- One Lambda function serves every flow and routes on a `type` field (`contact` or `order`)
- Prices are **never trusted from the browser**: the Lambda rebuilds every item and the total from its own catalogue
- Safe retries: an optional client-generated `orderId` makes order submission idempotent
- Owner notification email per submission, with the customer's address set as Reply-To

---

## Architecture

```mermaid
flowchart LR
    U["Customer browser"]
    CF["CloudFront<br/>HTTPS + CDN"]
    B["S3 bucket<br/>HTML, CSS, JS, images"]
    G["API Gateway<br/>POST /contact"]
    L["Lambda function<br/>Python + boto3"]
    D1[("DynamoDB<br/>ContactSubmissions")]
    D2[("DynamoDB<br/>Orders")]
    S["Amazon SES"]
    O["Shop owner inbox"]

    U -- "loads the site" --> CF
    CF -- "private origin access" --> B
    U -- "HTTPS JSON" --> G
    G -- "invoke" --> L
    L -- "type: contact" --> D1
    L -- "type: order" --> D2
    L -- "SendEmail" --> S
    S -- "notification" --> O
```

| Component | Role |
|---|---|
| **S3 bucket** | Private bucket that holds the static frontend (vanilla HTML/CSS/JS and images). Not publicly readable. |
| **CloudFront** | Serves the site over HTTPS from the bucket using Origin Access Control, with caching at edge locations. |
| **API Gateway** | Public HTTPS endpoint, route `POST /contact`. |
| **Lambda** | Validates the request, writes to the right table, sends the right email. |
| **DynamoDB `ContactSubmissions`** | Stores questions from the contact form. Partition key: `submissionId` (String). |
| **DynamoDB `Orders`** | Stores orders. Partition key: `orderId` (String). |
| **SES** | Sends the notification email to the shop owner. |

### Order flow

```mermaid
sequenceDiagram
    participant U as Customer browser
    participant G as API Gateway
    participant L as Lambda
    participant D as DynamoDB Orders
    participant S as SES

    U->>G: POST /contact (order payload)
    G->>L: invoke
    L->>L: validate fields, rebuild items and total from server catalogue
    L->>D: PutItem if orderId does not exist
    D-->>L: saved (or duplicate)
    L->>S: SendEmail to shop recipients
    L-->>U: 200 with orderId, total, emailSent
```

---

## Project structure

```
CakeWalk/
├── backend/
│   ├── lambda_function.py    # Lambda handler: routing, validation, DynamoDB, SES
│   ├── test_lambda.py        # Offline tests (no AWS account needed)
│   ├── test_events/          # Sample events for the Lambda console
│   └── iam_policy.json       # Minimum permissions for the Lambda role
└── frontend/
    ├── index.html
    ├── style.css
    ├── script.js             # Products, cart, order form, API calls
    └── assets/               # Product and hero images
```

---

## API reference

All requests go to the same endpoint: `POST /contact`. The `type` field selects the flow. If `type` is missing, a payload containing `items` is treated as an order and anything else as a contact message.

### Contact message

```json
{
  "type": "contact",
  "name": "Asha Roy",
  "email": "asha@example.com",
  "mobileno": "9876543210",
  "address": "Salt Lake, Kolkata",
  "query": "Do you make eggless cakes?"
}
```

`address` is optional. Success response:

```json
{ "message": "Message sent successfully.", "submissionId": "…", "emailSent": true }
```

### Order

```json
{
  "type": "order",
  "orderId": "3f2b8c1e-5a4d-4e7f-9b60-1c2d3e4f5a6b",
  "name": "Asha Roy",
  "email": "asha@example.com",
  "mobileno": "9876543210",
  "address": "12 Park Street, Kolkata 700016",
  "items": [
    { "id": "cookies-classic", "qty": 2, "size": "Box of 6", "flavour": "Chocolate Chip", "custom": "" },
    { "id": "cake-choco", "qty": 1, "size": "1 lb /453 g", "flavour": "", "custom": "Happy Birthday Riya" }
  ],
  "total": 1997
}
```

- `orderId` is optional. When present it must be a UUID. Sending the same one twice returns the original result with `"duplicate": true` and creates no second order or email.
- Each item is identified by `id` and `size`. The `name` and `price` fields the browser sends are ignored and replaced with the server's values.
- `total` must equal the server-calculated total, otherwise the request is rejected.

Success response:

```json
{ "message": "Order placed successfully.", "orderId": "…", "total": 1997, "emailSent": true }
```

### Status codes

| Code | Meaning |
|---|---|
| `200` | Saved. Check `emailSent` to see whether the notification email went out. |
| `400` | Invalid input: missing fields, bad phone or email, unknown product or size, quantity outside 1–20, empty cart, malformed JSON. |
| `405` | Method other than `POST` or `OPTIONS`. |
| `409` | The total sent by the browser does not match current prices. Refresh and retry. |
| `500` | Unexpected error. Details are written to CloudWatch Logs only. |

An order is saved even if the email fails (`emailSent: false`), so no order is lost to an email problem.

---

## Setup and deployment

### 1. DynamoDB (region `ap-south-1`)

Create two on-demand tables:

| Table | Partition key |
|---|---|
| `ContactSubmissions` | `submissionId` (String) |
| `Orders` | `orderId` (String, lowercase `o`, capital `I`) |

### 2. SES

Verify the sender address and every recipient address. In the SES sandbox both sender and recipient must be verified.

### 3. Lambda

Create a Python function, paste in `backend/lambda_function.py`, set the timeout to about 10 seconds and attach the permissions in `backend/iam_policy.json` (`dynamodb:PutItem` on both tables and `ses:SendEmail`) plus the basic logging role.

**Environment variables**

| Variable | Purpose | Default |
|---|---|---|
| `SENDER_EMAIL` | Verified "From" address | required |
| `CONTACT_TABLE` | Table for contact messages | `DYNAMODB_TABLE`, then `ContactSubmissions` |
| `ORDERS_TABLE` | Table for orders | `Orders` |
| `CONTACT_RECIPIENTS` | Comma-separated emails notified of questions | `RECIPIENT_EMAIL` |
| `ORDER_RECIPIENTS` | Comma-separated emails notified of orders | `RECIPIENT_EMAIL` |
| `RECIPIENT_EMAIL` | Single fallback recipient | none |

No secrets are stored in the code. The Lambda uses its IAM role for AWS access.

### 4. API Gateway

Create an API with a `POST /contact` route integrated with the Lambda, and enable CORS. Set API throttling to limit abuse.

### 5. Frontend: S3 + CloudFront

1. Set `API_URL` in `frontend/script.js` to your API Gateway URL.
2. Create an S3 bucket and keep **Block all public access** turned on.
3. Upload the site files (`index.html`, `style.css`, `script.js` and the `assets/` folder). S3 is case-sensitive, so image filenames must match the paths used in the code exactly.
4. Create a CloudFront distribution:
   - **Origin:** the S3 bucket. If the files sit inside a folder such as `frontend/`, set the **Origin path** to `/frontend`.
   - **Origin access:** allow private access with **Origin Access Control (OAC)** and let CloudFront update the bucket policy.
   - **Viewer protocol policy:** redirect HTTP to HTTPS.
   - **Default root object:** `index.html`.
5. Open the distribution's `https://<id>.cloudfront.net` domain once its status changes from *Deploying* to a date.
6. After every update, upload the changed files to S3 and create a CloudFront **invalidation** (for example `/*`) so visitors get the new version.

---

## Keeping the product catalogue in sync

The Lambda holds its own copy of the product ids, sizes and prices (`CATALOG` at the top of `lambda_function.py`). That is what makes server-side price checking possible. **Whenever you change products, sizes or prices in `script.js`, make the same change in `CATALOG`**, or orders for those items will be rejected.

---

It covers routing, validation, price tampering, duplicate orders, CORS preflight and email-failure behaviour.

---

## Known limitations and next steps

- **SES sandbox:** emails can only go to verified addresses. Requesting SES production access (and verifying a sending domain) would also allow order confirmation emails to customers and improve inbox delivery.
- **Custom domain:** the site uses the default `cloudfront.net` domain. A custom domain with an ACM certificate would give a branded URL.
- **Alerting:** a CloudWatch alarm on the `SES error` log line would flag emails that fail to send.

---

## Tech stack

HTML, CSS and vanilla JavaScript · Amazon S3 + CloudFront · Amazon API Gateway · AWS Lambda (Python, boto3) · Amazon DynamoDB · Amazon SES · region `ap-south-1` (Mumbai)
