"""
Cakewalk backend.

Request routing
---------------
The payload field "type" selects the flow ("contact" or "order").
If "type" is missing we fall back to the old behaviour so the live frontend
keeps working untouched:  payload has "items"  -> order,  otherwise -> contact.

Adding a new flow later = write one handle_xxx(data) function, add it to ROUTES,
add its env vars. Nothing else changes.

Environment variables
---------------------
SENDER_EMAIL         verified SES sender                       (required)
CONTACT_TABLE        DynamoDB table for contact form           (default: DYNAMODB_TABLE or "ContactSubmissions")
ORDERS_TABLE         DynamoDB table for orders                 (default: "Orders")
CONTACT_RECIPIENTS   comma-separated emails for contact mails  (falls back to RECIPIENT_EMAIL)
ORDER_RECIPIENTS     comma-separated emails for order mails    (falls back to RECIPIENT_EMAIL)
"""
import base64
import binascii
import html
import json
import os
import re
import uuid
from datetime import datetime, timezone

import boto3
from botocore.exceptions import ClientError

REGION = os.environ.get('AWS_REGION', 'ap-south-1')
dynamodb = boto3.resource('dynamodb', region_name=REGION)
ses = boto3.client('ses', region_name=REGION)

HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'OPTIONS,POST',
    'Content-Type': 'application/json'
}

EMAIL_RE = re.compile(r'[^@\s]+@[^@\s]+\.[^@\s]+')
PHONE_RE = re.compile(r'\d{10}')
UUID_RE = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')

MAX_LINES = 30        # distinct cart lines per order
MAX_QTY = 20          # per line (matches the frontend clamp)


# ---------------------------------------------------------------------------
# Server-side catalogue.  KEEP IN SYNC WITH PRODUCTS / size lists in script.js.
# The client's prices and names are never trusted; they are re-resolved here.
# Sizes are matched on the label the frontend sends (whitespace/case ignored).
# ---------------------------------------------------------------------------
BOX = ['Box of 4', 'Box of 6', 'Box of 10']
CAKE = ['0.5 lb/226 g', '1 lb /453 g']
BENTO = ['Bento (0.33 lb/150 g)']


def _norm(label):
    return re.sub(r'\s+', '', label).lower()


def _product(name, labels, prices):
    return {'name': name,
            'sizes': {_norm(l): (l, p) for l, p in zip(labels, prices)}}


CATALOG = {
    'cookies-classic':  _product('Signature Cookies',            BOX,   [399, 549, 849]),
    'cookies-assorted': _product('Love Cravings Box',            BOX,   [429, 579, 899]),
    'cookies-stuffed':  _product('Stuffed Cookies',              BOX,   [449, 629, 979]),
    'cookies-jar':      _product('Almond Choco Cookies',         BOX,   [419, 589, 899]),
    'cookies-platter':  _product('Cookie Platter',               BOX,   [459, 639, 999]),
    'brownies':         _product('Fudgy Choco Brownies',         BOX,   [349, 479, 729]),
    'macarons':         _product('Macarons',                     BOX,   [449, 649, 999]),
    'cake':             _product('Pistachio cake',               BOX,   [329, 459, 699]),
    'cake-choco':       _product('Chocolate Strawberry Cake',    CAKE,  [499, 899]),
    'cake-stack':       _product('Strawberry Cream Cake',        CAKE,  [459, 849]),
    'tarts':            _product('Chocolate strawberry Tarts',   BOX,   [379, 529, 819]),
    'tarts-2':          _product('Ganache Raspberry Tarts',      BOX,   [389, 539, 829]),
    'donuts':           _product('Luxe Dough Donuts',            BOX,   [399, 569, 879]),
    'muffins':          _product('Muffins',                      BOX,   [299, 419, 649]),
    'bento':            _product('Bento Cake',                   BENTO, [299]),
}


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
class RequestError(Exception):
    """A problem with the request that should be reported to the client."""
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


def response(status_code, body):
    return {'statusCode': status_code, 'headers': HEADERS, 'body': json.dumps(body)}


def env_list(*names):
    """First env var that holds at least one comma-separated address wins."""
    for name in names:
        items = [x.strip() for x in os.environ.get(name, '').split(',') if x.strip()]
        if items:
            return items
    return []


def text_field(data, key, label, max_len):
    """Return a stripped string ('' if absent). Rejects non-strings / over-long values."""
    value = data.get(key)
    if value is None:
        return ''
    if not isinstance(value, str):
        raise RequestError(f'{label} is invalid.')
    value = value.strip()
    if len(value) > max_len:
        raise RequestError(f'{label} is too long (max {max_len} characters).')
    return value


def check_phone_email(mobile, email):
    if not PHONE_RE.fullmatch(mobile):
        raise RequestError('Mobile number must contain exactly 10 digits.')
    if not EMAIL_RE.fullmatch(email):
        raise RequestError('Please provide a valid email address.')


def rupee(n):
    """Format with Indian digit grouping: 123456 -> ₹1,23,456."""
    s = str(int(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        s = re.sub(r'(\d)(?=(\d\d)+$)', r'\1,', head) + ',' + tail
    return '₹' + s


def send_email(recipients, subject, text_body, html_body=None, reply_to=None):
    """Best-effort send. Returns True/False; never raises (the DB write already succeeded)."""
    sender = os.environ.get('SENDER_EMAIL')
    if not sender or not recipients:
        print('Email skipped: SENDER_EMAIL or recipients not configured')
        return False
    body = {'Text': {'Data': text_body, 'Charset': 'UTF-8'}}
    if html_body:
        body['Html'] = {'Data': html_body, 'Charset': 'UTF-8'}
    kwargs = {
        'Source': sender,
        'Destination': {'ToAddresses': recipients},
        'Message': {'Subject': {'Data': subject, 'Charset': 'UTF-8'}, 'Body': body},
    }
    if reply_to:
        kwargs['ReplyToAddresses'] = [reply_to]
    try:
        ses.send_email(**kwargs)
        return True
    except ClientError as error:
        print('SES error:', error.response['Error']['Message'])
        return False


# ---------------------------------------------------------------------------
# Flow 1: contact form  ("Questions? Ask here")
# ---------------------------------------------------------------------------
def handle_contact(data):
    name = text_field(data, 'name', 'Name', 100)
    mobile = text_field(data, 'mobileno', 'Mobile number', 20)
    email = text_field(data, 'email', 'Email', 200)
    address = text_field(data, 'address', 'Address', 500)
    message = text_field(data, 'query', 'Message', 2000)

    if not all([name, mobile, email, message]):
        raise RequestError('Please provide all required contact details.')
    check_phone_email(mobile, email)

    submission_id = str(uuid.uuid4())
    submission = {
        'submissionId': submission_id,
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'name': name,
        'mobileno': mobile,
        'email': email,
        'address': address or 'Not provided',
        'query': message,
    }
    table_name = (os.environ.get('CONTACT_TABLE')
                  or os.environ.get('DYNAMODB_TABLE')
                  or 'ContactSubmissions')
    dynamodb.Table(table_name).put_item(Item=submission)

    recipients = env_list('CONTACT_RECIPIENTS', 'RECIPIENT_EMAIL')
    email_sent = send_email(
        recipients,
        'New Cakewalk Inquiry',
        ('A new inquiry was received on Cakewalk.\n\n'
         f'Name: {name}\n'
         f'Phone: {mobile}\n'
         f'Email: {email}\n'
         f'Address/Location: {address or "Not provided"}\n'
         f'Query: {message}\n'
         f'Reference: {submission_id}'),
        reply_to=email,
    )
    return 200, {
        'message': 'Message sent successfully.',
        'submissionId': submission_id,
        'emailSent': email_sent,
    }


# ---------------------------------------------------------------------------
# Flow 2: cart checkout  ("Place Order")
# ---------------------------------------------------------------------------
def parse_items(raw_items):
    """Validate the cart and rebuild it from the server catalogue. Returns (items, total)."""
    if not isinstance(raw_items, list) or not raw_items:
        raise RequestError('Your cart is empty.')
    if len(raw_items) > MAX_LINES:
        raise RequestError('Too many items in one order. Please split it into two orders.')

    items, total = [], 0
    for raw in raw_items:
        if not isinstance(raw, dict):
            raise RequestError('Invalid item in cart.')

        product_id = raw.get('id')
        product = CATALOG.get(product_id) if isinstance(product_id, str) else None
        if not product:
            raise RequestError('One of the items in your cart is no longer available. '
                               'Please refresh the page and try again.')

        size_label = text_field(raw, 'size', 'Size', 60)
        size = product['sizes'].get(_norm(size_label))
        if not size:
            raise RequestError(f'Invalid size for {product["name"]}. '
                               'Please refresh the page and try again.')
        canonical_size, unit_price = size

        qty = raw.get('qty')
        if isinstance(qty, bool) or not isinstance(qty, int) or not 1 <= qty <= MAX_QTY:
            raise RequestError(f'Quantity must be between 1 and {MAX_QTY}.')

        line_total = unit_price * qty
        total += line_total
        items.append({
            'id': product_id,
            'name': product['name'],               # from server, not client
            'size': canonical_size,
            'flavour': text_field(raw, 'flavour', 'Flavour', 100),
            'custom': text_field(raw, 'custom', 'Customisation note', 300),
            'qty': qty,
            'unitPrice': unit_price,               # from server, not client
            'lineTotal': line_total,
        })
    return items, total


def build_order_email(order):
    short_id = order['orderId'][:8].upper()
    subject = f'New Cakewalk Order #{short_id} ({rupee(order["total"])})'

    text_lines = [
        f'New order received on Cakewalk  (#{short_id})', '',
        f'Name:    {order["name"]}',
        f'Phone:   {order["mobileno"]}',
        f'Email:   {order["email"]}',
        f'Address: {order["address"]}', '',
        'Items:',
    ]
    html_rows = []
    for n, it in enumerate(order['items'], 1):
        detail = ' | '.join(x for x in (it['size'], it['flavour']) if x)
        text_lines.append(f'{n}. {it["name"]}' + (f' ({detail})' if detail else ''))
        text_lines.append(f'   {it["qty"]} x {rupee(it["unitPrice"])} = {rupee(it["lineTotal"])}')
        if it['custom']:
            text_lines.append(f'   Note: {it["custom"]}')
        html_rows.append(
            '<tr>'
            f'<td style="padding:6px 10px;border-bottom:1px solid #eee">{html.escape(it["name"])}'
            f'<br><small style="color:#777">{html.escape(detail)}</small>'
            + (f'<br><small style="color:#b8860b">Note: {html.escape(it["custom"])}</small>' if it['custom'] else '')
            + '</td>'
            f'<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:center">{it["qty"]}</td>'
            f'<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right">{rupee(it["lineTotal"])}</td>'
            '</tr>')
    text_lines += ['', f'TOTAL: {rupee(order["total"])}', f'Reference: {order["orderId"]}']

    e = html.escape
    html_body = (
        '<div style="font-family:Arial,sans-serif;max-width:560px">'
        f'<h2 style="margin-bottom:4px">New order #{short_id}</h2>'
        f'<p style="margin-top:0;color:#777">{e(order["createdAt"])}</p>'
        f'<p><b>{e(order["name"])}</b><br>{e(order["mobileno"])}<br>{e(order["email"])}<br>'
        f'{e(order["address"]).replace(chr(10), "<br>")}</p>'
        '<table style="border-collapse:collapse;width:100%">'
        '<tr><th align="left" style="padding:6px 10px;border-bottom:2px solid #ddd">Item</th>'
        '<th style="padding:6px 10px;border-bottom:2px solid #ddd">Qty</th>'
        '<th align="right" style="padding:6px 10px;border-bottom:2px solid #ddd">Amount</th></tr>'
        + ''.join(html_rows) +
        f'<tr><td colspan="2" style="padding:10px;text-align:right"><b>Total</b></td>'
        f'<td style="padding:10px;text-align:right"><b>{rupee(order["total"])}</b></td></tr>'
        '</table>'
        f'<p style="color:#999;font-size:12px">Reference: {e(order["orderId"])}</p>'
        '</div>')
    return subject, '\n'.join(text_lines), html_body


def handle_order(data):
    name = text_field(data, 'name', 'Name', 100)
    mobile = text_field(data, 'mobileno', 'Mobile number', 20)
    email = text_field(data, 'email', 'Email', 200)
    address = text_field(data, 'address', 'Delivery address', 500)

    if not all([name, mobile, email, address]):
        raise RequestError('Please provide your name, phone, email and delivery address.')
    check_phone_email(mobile, email)

    items, total = parse_items(data.get('items'))

    # Customer saw a total on screen; if it differs from ours the catalogue changed -> don't surprise them.
    client_total = data.get('total')
    if client_total is not None and (isinstance(client_total, bool) or client_total != total):
        raise RequestError('Prices have changed since you added these items. '
                           'Please refresh the page and review your cart.', status=409)

    # Idempotency: optional client-generated UUID. Same id twice => same order, no 2nd email.
    order_id = data.get('orderId')
    if order_id is None:
        order_id = str(uuid.uuid4())
    elif not isinstance(order_id, str) or not UUID_RE.fullmatch(order_id.lower()):
        raise RequestError('Invalid order reference.')
    else:
        order_id = order_id.lower()

    order = {
        'orderId': order_id,
        'createdAt': datetime.now(timezone.utc).isoformat(),
        'status': 'NEW',
        'name': name,
        'mobileno': mobile,
        'email': email,
        'address': address,
        'items': items,
        'total': total,
    }
    table = dynamodb.Table(os.environ.get('ORDERS_TABLE', 'Orders'))
    try:
        table.put_item(Item=order, ConditionExpression='attribute_not_exists(orderId)')
    except ClientError as error:
        if error.response['Error']['Code'] == 'ConditionalCheckFailedException':
            return 200, {'message': 'Order already received.', 'orderId': order_id,
                         'duplicate': True, 'emailSent': False}
        raise

    subject, text_body, html_body = build_order_email(order)
    email_sent = send_email(env_list('ORDER_RECIPIENTS', 'RECIPIENT_EMAIL'),
                            subject, text_body, html_body, reply_to=email)
    return 200, {'message': 'Order placed successfully.', 'orderId': order_id,
                 'total': total, 'emailSent': email_sent}


# ---------------------------------------------------------------------------
# Router + entry point
# ---------------------------------------------------------------------------
ROUTES = {
    'contact': handle_contact,
    'order': handle_order,
}


def detect_flow(data):
    flow = data.get('type')
    if isinstance(flow, str) and flow.strip():
        return flow.strip().lower()
    return 'order' if 'items' in data else 'contact'     # backward compatible


def lambda_handler(event, context):
    method = (event.get('httpMethod')
              or event.get('requestContext', {}).get('http', {}).get('method'))
    if method == 'OPTIONS':
        return response(200, {'message': 'CORS check successful'})
    if method and method != 'POST':
        return response(405, {'error': 'Method not allowed.'})

    try:
        body = event.get('body')
        if not body:
            return response(400, {'error': 'Missing request body'})
        if event.get('isBase64Encoded') and isinstance(body, str):
            body = base64.b64decode(body).decode('utf-8')
        data = json.loads(body) if isinstance(body, (str, bytes)) else body
        if not isinstance(data, dict):
            return response(400, {'error': 'Invalid request.'})

        flow = detect_flow(data)
        handler = ROUTES.get(flow)
        if handler is None:
            return response(400, {'error': 'Unknown request type.'})

        status, payload = handler(data)
        return response(status, payload)

    except RequestError as error:
        return response(error.status, {'error': error.message})
    except (json.JSONDecodeError, UnicodeDecodeError, binascii.Error):
        return response(400, {'error': 'Invalid JSON request.'})
    except Exception as error:      # noqa: BLE001 - last-resort guard, details go to CloudWatch only
        print('Internal error:', repr(error))
        return response(500, {'error': 'Unable to process your request.'})