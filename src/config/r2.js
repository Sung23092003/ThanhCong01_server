import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import env from './env.js';

// Singleton S3Client kết nối Cloudflare R2, khởi tạo lười dùng một lần
// duy nhất cho toàn bộ process (không tạo lại theo từng request).
// Credentials chỉ lấy từ env (server/src/config/env.js), không hardcode,
// không log ra console.
let client = null;

export function isR2Enabled() {
  return Boolean(env.storage?.r2?.enabled);
}

export function getR2Client() {
  if (!isR2Enabled()) {
    throw new Error(
      'R2 chưa được cấu hình: cần R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, ' +
        'R2_PUBLIC_URL và (R2_ENDPOINT hoặc R2_ACCOUNT_ID).',
    );
  }

  if (!client) {
    client = new S3Client({
      region: env.storage.r2.region || 'auto',
      endpoint: env.storage.r2.endpoint,
      credentials: {
        accessKeyId: env.storage.r2.accessKeyId,
        secretAccessKey: env.storage.r2.secretAccessKey,
      },
    });
  }

  return client;
}

// Chỉ dùng trong automated tests để tiêm fake S3 client (send(command)).
// Production code không gọi hàm này.
export function __setS3ClientForTests(fakeClient) {
  client = fakeClient;
}

const bucketName = () => env.storage.r2.bucket;

export async function putObjectToR2(key, body, contentType) {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: bucketName(),
      Key: key,
      Body: body,
      ContentType: contentType || 'application/octet-stream',
    }),
  );
}

export async function deleteObjectFromR2(key) {
  await getR2Client().send(
    new DeleteObjectCommand({
      Bucket: bucketName(),
      Key: key,
    }),
  );
}

export async function deleteObjectsFromR2(keys) {
  const list = [...new Set((keys || []).filter(Boolean))];
  for (let i = 0; i < list.length; i += 1000) {
    const chunk = list.slice(i, i + 1000);
    const result = await getR2Client().send(
      new DeleteObjectsCommand({
        Bucket: bucketName(),
        Delete: {
          Objects: chunk.map((key) => ({ Key: key })),
          Quiet: false,
        },
      }),
    );
    if (result?.Errors?.length) {
      const first = result.Errors[0];
      throw new Error(
        `R2 delete failed for key ${first.Key || chunk[0]}: ${first.Message || first.Code || 'unknown error'}`,
      );
    }
  }
}

export async function copyObjectInR2(sourceKey, targetKey) {
  const copySource = [
    bucketName(),
    ...String(sourceKey).split('/').map((segment) => encodeURIComponent(segment)),
  ].join('/');
  await getR2Client().send(
    new CopyObjectCommand({
      Bucket: bucketName(),
      CopySource: copySource,
      Key: targetKey,
    }),
  );
}

export function buildR2PublicUrl(fileKey) {
  const encoded = String(fileKey)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${env.storage.r2.publicUrl}/${encoded}`;
}

export default {
  isR2Enabled,
  getR2Client,
  putObjectToR2,
  deleteObjectFromR2,
  deleteObjectsFromR2,
  copyObjectInR2,
  buildR2PublicUrl,
  __setS3ClientForTests,
};
