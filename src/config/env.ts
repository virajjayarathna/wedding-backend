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

  // 's3' (default) or 'local' — 'local' stores media on disk instead of S3,
  // for dev when AWS credentials aren't available. Same /v1/media/ proxy.
  storageDriver: (process.env.STORAGE_DRIVER || 's3') as 'local' | 's3',
  localStorage: {
    dir: process.env.LOCAL_STORAGE_DIR || './uploads',
  },

  guestInviteBaseUrl: process.env.GUEST_INVITE_BASE_URL || 'http://localhost:3001',

  // Shared secret the guest invite site (Next.js server) sends so the
  // throttler can key on the guest IP it forwards. Empty = feature off.
  internalApiKey: process.env.INTERNAL_API_KEY || '',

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

  // Where the admin panel's login page lives — linked from the welcome
  // email. Separate from CORS_ORIGINS because this one must be a single,
  // human-facing URL rather than a list of allowed API origins.
  adminPanelLoginUrl: process.env.ADMIN_PANEL_LOGIN_URL || 'http://localhost:3002/login',

  email: {
    // Off by default: nothing sends mail until this is explicitly set to
    // "true" and SMTP credentials are filled in — see AdminManagementService
    // and src/email/email.service.ts.
    enabled: process.env.EMAIL_ENABLED === 'true',
    from: process.env.EMAIL_FROM || 'Wedding Admin <onboarding@resend.dev>',
    smtp: {
      host: process.env.SMTP_HOST || '',
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER || '',
      password: process.env.SMTP_PASSWORD || '',
    },
  },
};
