import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { patchNestJsSwagger } from 'nestjs-zod';
import { AppModule } from './app.module';
import { config } from './config/env';

// Lets @nestjs/swagger read the shape of nestjs-zod DTOs (createZodDto
// classes) when generating the OpenAPI document — without this, every
// zod-validated request body would show up as an empty object in /v1/docs.
patchNestJsSwagger();

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', 1); // Trust first proxy (Nginx)
  app.use(helmet());
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow requests with no origin (mobile apps, Postman)
      if (!origin) return callback(null, true);
      if (config.cors.origins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS policy: origin ${origin} not allowed`));
    },
    credentials: true,
  });

  app.setGlobalPrefix('v1', { exclude: ['health'] });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Wedding Backend API')
    .setDescription('Wedding Invitation Management System — Backend API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('v1/docs', app, document);

  await app.listen(config.port);

  console.log(`\n🚀 Wedding Backend API running`);
  console.log(`   Environment : ${config.nodeEnv}`);
  console.log(`   Port        : ${config.port}`);
  console.log(`   Health      : http://localhost:${config.port}/health`);
  console.log(`   Docs        : http://localhost:${config.port}/v1/docs\n`);
}

bootstrap();
