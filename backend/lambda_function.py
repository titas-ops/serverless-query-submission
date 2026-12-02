import json
import os
import uuid
import re
from datetime import datetime, timezone

import boto3
from botocore.exceptions import ClientError

# AWS clients (Mumbai region)
dynamodb = boto3.resource('dynamodb', region_name='ap-south-1')
ses = boto3.client('ses', region_name='ap-south-1')

TABLE_NAME = os.environ.get('DYNAMODB_TABLE', 'ContactSubmissions')
SENDER_EMAIL = os.environ.get('SENDER_EMAIL')
RECIPIENT_EMAIL = os.environ.get('RECIPIENT_EMAIL')

HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'OPTIONS,POST',
    'Content-Type': 'application/json'
}


def response(status_code, body):
    return {
        'statusCode': status_code,
        'headers': HEADERS,
        'body': json.dumps(body)
    }


def lambda_handler(event, context):
    # Handle browser preflight request
    http_method = (
        event.get('httpMethod')
        or event.get('requestContext', {}).get('http', {}).get('method')
    )

    if http_method == 'OPTIONS':
        return response(200, {'message': 'CORS check successful'})

    try:
        # Read request body
        body = event.get('body')

        if not body:
            return response(400, {'error': 'Missing request body'})

        data = json.loads(body) if isinstance(body, str) else body

        # Read appointment details
        name = data.get('name', '').strip()
        mobile = data.get('mobile', '').strip()
        email = data.get('email', '').strip()
        specialization = data.get('specialization', '').strip()
        gender = data.get('gender', '').strip()
        appointment_date = data.get('date', '').strip()
        appointment_time = data.get('time', '').strip()

        # Validate required fields
        if not all([
            name, mobile, specialization,
            appointment_date, appointment_time
        ]):
            return response(400, {
                'error': 'Please provide all required appointment details.'
            })

        if not re.fullmatch(r'\d{10}', mobile):
            return response(400, {
                'error': 'Mobile number must contain exactly 10 digits.'
            })

        if email and not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email):
            return response(400, {
                'error': 'Please provide a valid email address.'
            })

        # Create appointment record
        submission_id = str(uuid.uuid4())
        timestamp = datetime.now(timezone.utc).isoformat()

        appointment = {
            'submissionId': submission_id,
            'timestamp': timestamp,
            'name': name,
            'mobile': mobile,
            'email': email or 'Not provided',
            'specialization': specialization,
            'gender': gender or 'Not provided',
            'date': appointment_date,
            'time': appointment_time
        }

        # Save appointment in DynamoDB
        table = dynamodb.Table(TABLE_NAME)
        table.put_item(Item=appointment)

        # Send notification email
        email_sent = False

        try:
            ses.send_email(
                Source=SENDER_EMAIL,
                Destination={'ToAddresses': [RECIPIENT_EMAIL]},
                Message={
                    'Subject': {
                        'Data': 'New CureWell Appointment Request',
                        'Charset': 'UTF-8'
                    },
                    'Body': {
                        'Text': {
                            'Data': (
                                'A new appointment request was received.\n\n'
                                f'Name: {name}\n'
                                f'Mobile: {mobile}\n'
                                f'Email: {email or "Not provided"}\n'
                                f'Specialization: {specialization}\n'
                                f'Gender: {gender or "Not provided"}\n'
                                f'Date: {appointment_date}\n'
                                f'Time: {appointment_time}\n'
                                f'Reference: {submission_id}'
                            ),
                            'Charset': 'UTF-8'
                        }
                    }
                }
            )
            email_sent = True

        except ClientError as error:
            print('SES error:', error.response['Error']['Message'])

        return response(200, {
            'message': 'Appointment request saved successfully.',
            'submissionId': submission_id,
            'emailSent': email_sent
        })

    except json.JSONDecodeError:
        return response(400, {'error': 'Invalid JSON request.'})

    except Exception as error:
        print('Internal error:', str(error))
        return response(500, {
            'error': 'Unable to process appointment request.'
        })
