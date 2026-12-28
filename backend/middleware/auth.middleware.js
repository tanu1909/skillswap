import jwt from 'jsonwebtoken';
import User from '../models/User.model.js';

function authenticate(optional) {
    return async (req, res, next) => {
        const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
        if (!token) return optional ? next() : res.status(401).json({ message: 'Not authorized' });

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            if (optional) return next();
            return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
        }

        try {
            req.user = await User.findById(decoded.id).select(optional ? '_id skillsOffered authVersion' : '-passwordHash');
        } catch (error) {
            return next(error);
        }
        if ((req.user?.authVersion||0)!==(decoded.version||0)) req.user=null;
        if (!req.user && !optional) return res.status(401).json({ message: 'User unavailable' });
        return next();
    };
}

export const protect = authenticate(false);
export const optionalAuth = authenticate(true);
