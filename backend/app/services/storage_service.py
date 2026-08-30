"""Client S3/MinIO minimal — stockage des contrats PDF et justificatifs locataires.

Les fichiers ne sont jamais servis directement au navigateur (l'endpoint MinIO
interne, ex. http://minio:9000, n'est pas joignable depuis l'extérieur du
réseau docker) : on les fait toujours transiter par l'API (download_bytes +
StreamingResponse côté routers).
"""
import boto3
from botocore.client import Config as BotoConfig
from botocore.exceptions import ClientError

from app.config import settings

_client = None


def get_client():
    global _client
    if _client is None:
        _client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url,
            aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=settings.s3_secret_key,
            config=BotoConfig(signature_version="s3v4"),
            region_name="us-east-1",
        )
        try:
            _client.head_bucket(Bucket=settings.s3_bucket)
        except ClientError:
            _client.create_bucket(Bucket=settings.s3_bucket)
    return _client


def upload_bytes(key: str, data: bytes, content_type: str) -> str:
    get_client().put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=content_type)
    return key


def download_bytes(key: str) -> bytes:
    obj = get_client().get_object(Bucket=settings.s3_bucket, Key=key)
    return obj["Body"].read()


def delete_object(key: str) -> None:
    get_client().delete_object(Bucket=settings.s3_bucket, Key=key)
