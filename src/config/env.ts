import dotenv from 'dotenv';
dotenv.config();

const requiredEnvVars = ['DATABASE_URL', 'JWT_SECRET'] as const;

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isDev: process.env.NODE_ENV !== 'production',

  jwt: {
    secret: process.env.JWT_SECRET!,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  cors: {
    origins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001')
      .split(',')
      .map((o) => o.trim()),
  },

  aws: {
    region: process.env.AWS_REGION || 'us-east-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    s3Bucket: process.env.AWS_S3_BUCKET || 's3-wedding-app',
    // Backend media proxy base URL — used to serve images if S3 is private
    mediaProxyBaseUrl: process.env.MEDIA_PROXY_BASE_URL || 'http://localhost:4000',
  },

  guestInviteBaseUrl: process.env.GUEST_INVITE_BASE_URL || 'http://localhost:3001',

  tempPassword: {
    // Minutes a freshly created/reset admin password stays valid for. After
    // this window the admin must ask the superadmin to reset it again —
    // see AuthService.loginAdmin.
    expiryMinutes: parseInt(process.env.TEMP_PASSWORD_EXPIRY_MINUTES || '10', 10),
  },

  trial: {
    // Admins created with no subscription dates start in TRIAL; past this
    // many days since createdAt, AdminExpiryService suspends them.
    days: parseInt(process.env.TRIAL_PERIOD_DAYS || '7', 10),
  },
};
