const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const { sanitizeOptionalHttpUrl } = require('../utils/urlValidator');

function sanitizeUserDoc(userDoc) {
  if (!userDoc) return null;
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  delete obj.password;
  delete obj.lastPaymentId;
  obj.isPro = Boolean(obj.isPro) && (!obj.proExpiresAt || new Date(obj.proExpiresAt) > new Date());
  return obj;
}

exports.me = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password -lastPaymentId')
      .populate('collegeId', 'name location');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(sanitizeUserDoc(user));
  } catch (error) {
    next(error);
  }
};

exports.profile = async (req, res, next) => { 
  try { 
    const username = (req.params.username || '').trim();
    if (!username) {
      return res.status(400).json({ message: 'Username or identifier is required' });
    }

    const safeRegex = new RegExp(`^${username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const queryConditions = [{ name: safeRegex }];
    if (/^[0-9a-fA-F]{24}$/.test(username)) {
      queryConditions.push({ _id: username });
    }

    const user = await User.findOne({ $or: queryConditions })
      .select('name bio collegeName course year semester github linkedin reputation badges profilePhoto createdAt')
      .populate('collegeId', 'name location'); 
    
    if (!user) return res.status(404).json({ message: 'Student not found' }); 
    res.json(user); 
  } catch (error) { 
    next(error); 
  } 
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { name, bio, collegeName, course, year, semester, github, linkedin, profilePhoto, careerGoal, skills } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.isDemo) {
      return res.status(403).json({
        message: 'Demo account profile is read-only. Sign in with Google or register to customize your own profile.'
      });
    }

    if (typeof name === 'string' && name.trim()) user.name = name.trim().slice(0, 100);
    if (typeof bio === 'string') user.bio = bio.trim().slice(0, 600);
    if (typeof collegeName === 'string' && collegeName.trim()) user.collegeName = collegeName.trim().slice(0, 120);
    if (typeof course === 'string' && course.trim()) user.course = course.trim().slice(0, 80);
    if (typeof year === 'string' && year.trim()) user.year = year.trim().slice(0, 40);
    if (typeof semester === 'string' && semester.trim()) user.semester = semester.trim().slice(0, 40);
    if (github !== undefined) user.github = sanitizeOptionalHttpUrl(github, 'GitHub URL');
    if (linkedin !== undefined) user.linkedin = sanitizeOptionalHttpUrl(linkedin, 'LinkedIn URL');
    if (profilePhoto !== undefined && profilePhoto !== '') {
      user.profilePhoto = sanitizeOptionalHttpUrl(profilePhoto, 'Profile photo URL');
    }
    if (typeof careerGoal === 'string') user.careerGoal = careerGoal.trim().slice(0, 120);
    if (Array.isArray(skills)) user.skills = skills.map(s => String(s).trim()).filter(Boolean).slice(0, 25);

    await user.save();

    const updatedUser = await User.findById(user._id).select('-password -lastPaymentId');
    console.log(`✅ Profile updated for: ${updatedUser.email}`);
    res.json(sanitizeUserDoc(updatedUser));
  } catch (error) {
    next(error);
  }
};

exports.uploadResume = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please upload a valid resume file (PDF, DOC, DOCX)' });
    }

    const fileUrl = req.file.path && req.file.path.startsWith('http') ? req.file.path : `/uploads/${req.file.filename}`;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.isDemo) {
      return res.status(403).json({
        message: 'Demo account profile is read-only. Sign in with Google or register to customize your own profile.'
      });
    }

    user.resume = fileUrl;
    user.resumeOriginalName = req.file.originalname;
    await user.save();

    const updatedUser = await User.findById(user._id).select('-password -lastPaymentId');
    console.log(`📄 Resume successfully uploaded for ${updatedUser.email}: ${fileUrl}`);
    res.json(sanitizeUserDoc(updatedUser));
  } catch (error) {
    next(error);
  }
};

exports.deleteResume = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.isDemo) {
      return res.status(403).json({
        message: 'Demo account profile is read-only. Sign in with Google or register to customize your own profile.'
      });
    }

    const oldResume = user.resume;
    user.resume = '';
    user.resumeOriginalName = '';
    await user.save();

    // Best-effort removal of local uploaded resume file so deleted PII does not remain downloadable
    if (oldResume && oldResume.startsWith('/uploads/')) {
      const localPath = path.join(__dirname, '..', 'uploads', path.basename(oldResume));
      fs.unlink(localPath, () => {});
    }

    const updatedUser = await User.findById(user._id).select('-password -lastPaymentId');
    console.log(`🗑️ Resume deleted for ${updatedUser.email}`);
    res.json(sanitizeUserDoc(updatedUser));
  } catch (error) {
    next(error);
  }
};

exports.togglePro = async (req, res, next) => {
  try {
    // Defense-in-depth: never allow non-admins to modify Pro subscriptions directly
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only administrators can update Pro subscriptions.' });
    }

    const { userId, email, isPro, durationDays } = req.body || {};

    let targetUser = null;
    if (userId !== undefined && userId !== null && String(userId).trim() !== '') {
      const cleanId = String(userId).trim();
      if (!mongoose.isValidObjectId(cleanId)) {
        return res.status(400).json({ message: 'Invalid target userId format.' });
      }
      targetUser = await User.findById(cleanId);
    } else if (email !== undefined && email !== null && String(email).trim() !== '') {
      targetUser = await User.findOne({ email: String(email).toLowerCase().trim() });
    } else {
      targetUser = await User.findById(req.user._id);
    }

    if (!targetUser) {
      return res.status(404).json({ message: 'Target user not found.' });
    }

    let parsedDays = 365;
    if (durationDays !== undefined) {
      const numDays = Number(durationDays);
      if (!Number.isFinite(numDays) || numDays < 1 || numDays > 3650) {
        return res.status(400).json({ message: 'durationDays must be a number between 1 and 3650.' });
      }
      parsedDays = Math.floor(numDays);
    }

    const setProTo = isPro !== undefined ? Boolean(isPro) : !targetUser.isPro;
    targetUser.isPro = setProTo;
    targetUser.proExpiresAt = setProTo ? new Date(Date.now() + parsedDays * 24 * 60 * 60 * 1000) : null;
    targetUser.proProvider = setProTo ? 'admin' : '';
    await targetUser.save();

    const updatedUser = await User.findById(targetUser._id).select('-password -lastPaymentId');
    console.log(`⭐ Pro status updated for ${updatedUser.email}: ${updatedUser.isPro} (by admin ${req.user.email})`);
    res.json({
      message: updatedUser.isPro ? 'Successfully upgraded to NOTESX Pro!' : 'Downgraded to free plan.',
      user: sanitizeUserDoc(updatedUser)
    });
  } catch (error) {
    next(error);
  }
};

