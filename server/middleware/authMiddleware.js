const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    try {
      token = req.headers.authorization.slice(7).trim();
      if (!token) {
        return res.status(401).json({ message: 'Not authorized, no token' });
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        return res.status(401).json({ message: 'User not found' });
      }
      return next();
    } catch (error) {
      if (error?.name !== 'TokenExpiredError' && error?.name !== 'JsonWebTokenError') {
        console.error('[Auth] Unexpected token verification error:', error.message);
      }
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  return res.status(401).json({ message: 'Not authorized, no token' });
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'User role not authorized' });
    }
    next();
  };
};

const blockDemoWrites = (req, res, next) => {
  if (req.user?.isDemo) {
    return res.status(403).json({
      message: 'One-Time Demo Mode is read-only. Sign in with Google or create a free account to save changes or interact.',
      code: 'DEMO_READ_ONLY',
    });
  }
  return next();
};

const optionalProtect = async (req, res, next) => {
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    try {
      const token = req.headers.authorization.slice(7).trim();
      if (token) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = await User.findById(decoded.id).select('-password');
      }
    } catch {
      // Invalid/expired token: ignore and treat as unauthenticated
      req.user = null;
    }
  }
  next();
};

module.exports = { protect, optionalProtect, authorize, blockDemoWrites };

