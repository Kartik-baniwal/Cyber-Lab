"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_service_1 = require("../services/auth.service");
const auth_middleware_1 = require("../middlewares/auth.middleware");
const config_1 = require("../config");
const router = (0, express_1.Router)();
const authService = auth_service_1.AuthService.getInstance();
// Provide sample credentials for testing & frontend demo helper
router.get('/sample-credentials', (req, res) => {
    res.json({
        email: config_1.config.testUserEmail,
        password: config_1.config.testUserPassword,
        description: 'Sample test credentials configured in .env and seeded into PostgreSQL.'
    });
});
// User Registration / Sign-in
const handleRegister = async (req, res) => {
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
    }
    catch (err) {
        return res.status(400).json({
            error: 'Registration Failed',
            message: err.message || 'Unable to register user.'
        });
    }
};
router.post('/register', handleRegister);
router.post('/signin', handleRegister); // Support both /register and /signin
// User Login
router.post('/login', async (req, res) => {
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
    }
    catch (err) {
        return res.status(401).json({
            error: 'Authentication Failed',
            message: err.message || 'Invalid credentials.'
        });
    }
});
// Current User Profile (Protected by JWT)
router.get('/me', auth_middleware_1.requireBearerToken, async (req, res) => {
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
exports.default = router;
