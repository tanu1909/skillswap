import {session,revoke} from '../utils/credentials.js';
import User from '../models/User.model.js';
import bcrypt from 'bcryptjs';
import { findPartners, optionsFor, suggestPartners } from '../utils/partners.js';

async function discover(req, res, matches) {
  try {
    const options = optionsFor(req.user, req.query, matches);
    if (!options) return res.status(400).json({ message: 'Invalid search or filter' });
    if (!options.terms.length) return res.json([]);
    if (!matches && req.query.suggest === '1') return res.json(await suggestPartners(options));
    const { partners, engine } = await findPartners(options);
    res.set('X-Search-Engine', engine);
    if (!matches) {
      res.set('X-Has-More', String(partners.length > 20));
      return res.json(partners.slice(0, 20));
    }
    res.json(partners);
  } catch (error) {
    console.error('Partner search failed:', error.message);
    res.status(500).json({ message: 'Unable to search partners' });
  }
}

export const searchUsersBySkill = (req, res) => discover(req, res, false);
export const getMatches = (req, res) => discover(req, res, true);

// GET /api/users/:id
export const getUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-passwordHash -googleTokens -authVersion');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/users/me
export const updateMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Update allowed fields
    if (req.body.name !== undefined) {
      const trimmedName = req.body.name.trim();
      if (!trimmedName) return res.status(400).json({ message: 'Name cannot be empty' });
      user.name = trimmedName;
    }
    user.bio = req.body.bio !== undefined ? req.body.bio : user.bio;
    user.location = req.body.location !== undefined ? req.body.location : user.location;
    user.avatar = req.body.avatar !== undefined ? req.body.avatar : user.avatar;

    user.skillsOffered = req.body.skillsOffered !== undefined ? req.body.skillsOffered : user.skillsOffered;
    user.skillsWanted = req.body.skillsWanted !== undefined ? req.body.skillsWanted : user.skillsWanted;
    user.availability = req.body.availability !== undefined ? req.body.availability : user.availability;

    const updatedUser = await user.save();

    // Return safe user object
    const plainUser = updatedUser.toObject();
    delete plainUser.passwordHash;
    delete plainUser.googleTokens;
    delete plainUser.authVersion;

    res.json(plainUser);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

// POST /api/users/me/change-password
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword!=='string'||typeof newPassword!=='string'||Buffer.byteLength(newPassword)>72) {
      return res.status(400).json({ message: 'Current and new password are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    user.passwordHash = await bcrypt.hash(newPassword, salt);
    user.authVersion++;
    await user.save();
    await revoke(user,req.app.get('io'));
    await session(res,user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
