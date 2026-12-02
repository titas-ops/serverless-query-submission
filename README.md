# Serverless Contact Form

A serverless appointment booking system for CureWell Hospital, built using Amazon Web Services (AWS). Patients can submit appointment requests, which are stored in DynamoDB, and an email notification is sent to the hospital through Amazon SES.

## 🚀 Architecture Flow
1. **Frontend**: Hosted on Amazon S3 (secured via CloudFront / HTTPS).
2. **API Layer**: Amazon API Gateway (`POST /contact`).
3. **Compute**: AWS Lambda (Python `boto3`).
4. **Database**: Amazon DynamoDB (`ContactSubmissions`).
5. **Notifications**: Amazon SES (Simple Email Service).

---

