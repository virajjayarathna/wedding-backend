import { Request } from 'express';
import { JwtPayload } from './jwt-auth.guard';

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}
