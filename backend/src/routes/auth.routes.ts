import { Router, Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { requireBearerToken, AuthenticatedRequest } from '../middlewares/auth.middleware';
import { config } from '../config';

const router = Router();
const authService = AuthService.getInstance();

// Provide sample credentials for testing & frontend demo helper
router.get('/sample-credentials', (req: Request, res: Response) => {
  res.json({
    email: config.testUserEmail,
    password: config.testUserPassword,
    description: 'Sample test credentials configured in .env and seeded into PostgreSQL.'
  });
});

// User Registration / Sign-in
const handleRegister = async (req: Request, res: Response) => {
  try {
    const { name, email, password, role } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Email and password are required.'
      });
    }

    if (password.length < 4) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Password must be at least 4 characters.'
      });
    }

    const { token, user } = await authService.registerUser(name, email, password, role);
    return res.status(201).json({
      status: 'success',
      message: 'Operator account registered successfully.',
      token,
      user
    });
  } catch (err: any) {
    return res.status(400).json({
      error: 'Registration Failed',
      message: err.message || 'Unable to register user.'
    });
  }
};

router.post('/register', handleRegister);
router.post('/signin', handleRegister); // Support both /register and /signin

// User Login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Email and password are required.'
      });
    }

    const { token, user } = await authService.loginUser(email, password);
    return res.json({
      status: 'success',
      message: 'Authentication successful.',
      token,
      user
    });
  } catch (err: any) {
    return res.status(401).json({
      error: 'Authentication Failed',
      message: err.message || 'Invalid credentials.'
    });
  }
});

// Current User Profile (Protected by JWT)
router.get('/me', requireBearerToken, async (req: AuthenticatedRequest, res: Response) => {
  if (req.user) {
    return res.json({
      status: 'success',
      user: req.user
    });
  }

  return res.json({
    status: 'success',
    user: {
      type: 'apiKey',
      description: 'Authenticated via static API Bearer token'
    }
  });
});

export default router;
