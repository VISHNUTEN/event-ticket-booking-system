import { Router } from 'express';
import { validateRequest } from '../../middleware/validate.middleware';
import type { AuthController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schema';

export function createAuthRouter(authController: AuthController): Router {
  const router = Router();

  router.post('/register', validateRequest({ body: registerSchema }), authController.register);
  router.post('/login', validateRequest({ body: loginSchema }), authController.login);

  return router;
}
