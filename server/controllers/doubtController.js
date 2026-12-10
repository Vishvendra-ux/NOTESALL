const Doubt = require('../models/Doubt');
const Answer = require('../models/Answer');
const Comment = require('../models/Comment');
const User = require('../models/User');
const escapeRegex = require('../utils/escapeRegex');
const { isSafeHttpUrl, asSafeString } = require('../utils/urlValidator');
const {
  ensureAiTutorUser,
  generateDoubtAiSolution,
  reserveAiQuotaSlot,
  releaseAiQuotaSlot,
  FREE_DAILY_LIMIT,
  getNextResetUtc,
} = require('./aiAssistantController');

// @desc    Get all doubts with GateOverflow filtering, sorting & search
// @route   GET /api/doubts
// @access  Public
exports.list = async (req, res, next) => {
  try {
    const search = asSafeString(req.query.search, '');
    const subject = asSafeString(req.query.subject, '');
    const tag = asSafeString(req.query.tag, '');
    const examCategory = asSafeString(req.query.examCategory, '');
    const questionType = asSafeString(req.query.questionType, '');
    const filter = asSafeString(req.query.filter, 'all');
    const sort = asSafeString(req.query.sort, 'latest');
    const page = asSafeString(req.query.page, '1');
    const limit = asSafeString(req.query.limit, '20');

    const query = {};

    // Text search (Optimized using MongoDB $text index instead of COLLSCAN $regex)
    if (search && search.trim()) {
      query.$text = { $search: search.trim() };
    }

    // Filter by Subject
    if (subject && subject !== 'All') {
      query.subjectName = { $regex: new RegExp(`^${escapeRegex(subject)}$`, 'i') };
    }

    // Filter by Tag
    if (tag) {
      query.tags = tag.toLowerCase().trim();
    }

    // Filter by Exam Category
    if (examCategory && examCategory !== 'All') {
      query.examCategory = examCategory;
    }

    // Filter by Question Type
    if (questionType && questionType !== 'All') {
      query.questionType = questionType;
    }

    // Filter status / ownership
    if (filter === 'unanswered') {
      query.answersCount = 0;
    } else if (filter === 'solved') {
      query.hasAcceptedAnswer = true;
    } else if (filter === 'my' && req.user) {
      query.askerId = req.user._id;
    } else if (filter === 'bookmarked' && req.user) {
      query.bookmarkedBy = req.user._id;
    }

    // Sorting
    let sortOption = { createdAt: -1 };
    if (sort === 'trending' || sort === 'hot') {
      sortOption = { upvotes: -1, answersCount: -1, lastActivityAt: -1 };
    } else if (sort === 'votes' || sort === 'most-voted') {
      sortOption = { upvotes: -1, createdAt: -1 };
    } else if (sort === 'activity') {
      sortOption = { lastActivityAt: -1 };
    } else if (sort === 'unanswered') {
      sortOption = { createdAt: -1 };
    }

    // Clamp pagination so a huge ?limit= can't dump the whole collection
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const take = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * take;

    const [doubts, total] = await Promise.all([
      Doubt.find(query)
        .populate('askerId', 'name profilePhoto reputation badges collegeName isBot')
        .sort(sortOption)
        .skip(skip)
        .limit(take)
        .lean(),
      Doubt.countDocuments(query)
    ]);

    // Format doubts with helper flags if user is logged in
    const userIdStr = req.user ? req.user._id.toString() : null;
    const formattedDoubts = doubts.map(d => ({
      ...d,
      hasUpvoted: userIdStr ? d.upvotedBy?.some(id => id.toString() === userIdStr) : false,
      hasDownvoted: userIdStr ? d.downvotedBy?.some(id => id.toString() === userIdStr) : false,
      isBookmarked: userIdStr ? d.bookmarkedBy?.some(id => id.toString() === userIdStr) : false,
      netVotes: (d.upvotes || 0) - (d.downvotes || 0)
    }));

    res.json({
      doubts: formattedDoubts,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / take)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get community stats, subject counts and top contributors
// @route   GET /api/doubts/stats
// @access  Public
exports.stats = async (req, res, next) => {
  try {
    const [totalDoubts, solvedDoubts, unansweredDoubts, totalAnswers, subjectCounts, topContributors] = await Promise.all([
      Doubt.countDocuments(),
      Doubt.countDocuments({ hasAcceptedAnswer: true }),
      Doubt.countDocuments({ answersCount: 0 }),
      Answer.countDocuments(),
      Doubt.aggregate([
        { $group: { _id: '$subjectName', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      User.find({ reputation: { $gt: 0 } })
        .select('name profilePhoto reputation badges collegeName')
        .sort({ reputation: -1 })
        .limit(6)
        .lean()
    ]);

    res.json({
      totalDoubts,
      solvedDoubts,
      unansweredDoubts,
      totalAnswers,
      solvedRate: totalDoubts > 0 ? Math.round((solvedDoubts / totalDoubts) * 100) : 0,
      subjects: subjectCounts.map(s => ({ name: s._id || 'General', count: s.count })),
      topContributors
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single doubt with full details & related questions
// @route   GET /api/doubts/:id
// @access  Public
exports.get = async (req, res, next) => {
  try {
    const doubt = await Doubt.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { returnDocument: 'after' }
    ).populate('askerId', 'name profilePhoto reputation badges collegeName isBot');

    if (!doubt) {
      return res.status(404).json({ message: 'Doubt not found' });
    }

    // Fetch comments on this doubt
    const comments = await Comment.find({ parentId: doubt._id, onModel: 'Doubt' })
      .populate('authorId', 'name profilePhoto reputation isBot')
      .sort({ createdAt: 1 })
      .lean();

    // Fetch related doubts in same subject
    const related = await Doubt.find({
      _id: { $ne: doubt._id },
      $or: [
        { subjectName: doubt.subjectName },
        { tags: { $in: doubt.tags || [] } }
      ]
    })
      .select('title subjectName upvotes answersCount hasAcceptedAnswer createdAt')
      .sort({ upvotes: -1 })
      .limit(5)
      .lean();

    const userIdStr = req.user ? req.user._id.toString() : null;

    res.json({
      ...doubt.toObject(),
      hasUpvoted: userIdStr ? doubt.upvotedBy?.some(id => id.toString() === userIdStr) : false,
      hasDownvoted: userIdStr ? doubt.downvotedBy?.some(id => id.toString() === userIdStr) : false,
      isBookmarked: userIdStr ? doubt.bookmarkedBy?.some(id => id.toString() === userIdStr) : false,
      netVotes: (doubt.upvotes || 0) - (doubt.downvotes || 0),
      comments,
      related
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new doubt
// @route   POST /api/doubts
// @access  Private
exports.create = async (req, res, next) => {
  try {
    const {
      title,
      description,
      subjectName,
      topic,
      tags,
      examCategory,
      examYear,
      questionType,
      marks,
      options,
      correctOption,
      attachments
    } = req.body;

    if (typeof title !== 'string' || !title.trim() || typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ message: 'Title and description are required' });
    }

    // Process tags
    let processedTags = [];
    if (Array.isArray(tags)) {
      processedTags = tags.map(t => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 10);
    } else if (typeof tags === 'string') {
      processedTags = tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean).slice(0, 10);
    }

    const safeAttachments = Array.isArray(attachments)
      ? attachments.filter((u) => isSafeHttpUrl(u)).slice(0, 10)
      : [];

    const doubt = await Doubt.create({
      title: title.trim().slice(0, 300),
      description: description.trim().slice(0, 10000),
      subjectName: typeof subjectName === 'string' && subjectName.trim() ? subjectName.trim() : 'Operating Systems',
      topic: typeof topic === 'string' ? topic.trim().slice(0, 120) : '',
      tags: processedTags,
      examCategory: typeof examCategory === 'string' && examCategory.trim() ? examCategory.trim() : 'GATE CSE',
      examYear: typeof examYear === 'string' ? examYear.trim().slice(0, 20) : '',
      questionType: typeof questionType === 'string' && questionType.trim() ? questionType.trim() : 'General',
      marks: Number(marks) || 2,
      options: Array.isArray(options) ? options.slice(0, 10) : [],
      correctOption: typeof correctOption === 'string' ? correctOption.trim().slice(0, 50) : '',
      attachments: safeAttachments,
      askerId: req.user._id,
      collegeName: req.user.collegeName || ''
    });

    // Reward asker with reputation points
    await User.findByIdAndUpdate(req.user._id, { $inc: { reputation: 5 } });

    // Auto-AI First Responder: subject to the student's daily AI quota so it cannot be abused
    if (req.body.autoAiAnswer !== false) {
      let quotaSlot = null;
      try {
        quotaSlot = await reserveAiQuotaSlot(req.user);
        if (quotaSlot.allowed) {
          const aiTutor = await ensureAiTutorUser();
          const aiSolution = await generateDoubtAiSolution(doubt);
          await Answer.create({
            doubtId: doubt._id,
            answererId: aiTutor._id,
            content: aiSolution.content,
            isAiGenerated: true,
            aiModel: aiSolution.aiModel || 'gemini-2.5-flash'
          });
        }
      } catch (aiErr) {
        if (quotaSlot?.allowed) {
          await releaseAiQuotaSlot(req.user._id, quotaSlot.today);
        }
        console.warn('Auto-AI First Responder skipped on doubt creation:', aiErr.message);
      }
    }

    const populated = await Doubt.findById(doubt._id).populate('askerId', 'name profilePhoto reputation badges collegeName isBot');
    res.status(201).json(populated);
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a doubt
// @route   DELETE /api/doubts/:id
// @access  Private (Asker or Admin)
exports.deleteDoubt = async (req, res, next) => {
  try {
    const doubt = await Doubt.findById(req.params.id);
    if (!doubt) return res.status(404).json({ message: 'Doubt not found' });

    const isOwner = doubt.askerId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this question' });
    }

    // Delete associated answers and comments (both doubt comments and answer comments)
    const answers = await Answer.find({ doubtId: doubt._id }).select('_id');
    const answerIds = answers.map(a => a._id);
    await Comment.deleteMany({
      $or: [
        { parentId: doubt._id, onModel: 'Doubt' },
        { parentId: { $in: answerIds }, onModel: 'Answer' }
      ]
    });
    await Answer.deleteMany({ doubtId: doubt._id });
    await Doubt.findByIdAndDelete(doubt._id);
    // Deduct creation reputation to prevent create-delete reputation farming
    await User.updateOne({ _id: doubt.askerId, reputation: { $gte: 5 } }, { $inc: { reputation: -5 } });

    res.json({ message: 'Doubt removed successfully', id: req.params.id });
  } catch (error) {
    next(error);
  }
};

// @desc    Upvote a doubt
// @route   POST /api/doubts/:id/upvote
// @access  Private
exports.upvote = async (req, res, next) => {
  try {
    const doubtId = req.params.id;
    const userId = req.user._id;
    const doubt = await Doubt.findById(doubtId).select('askerId').lean();
    if (!doubt) return res.status(404).json({ message: 'Doubt not found' });

    const askerId = doubt.askerId;

    // Atomic toggle: first try to withdraw an existing upvote
    const withdrawn = await Doubt.updateOne(
      { _id: doubtId, upvotedBy: userId },
      { $pull: { upvotedBy: userId }, $inc: { upvotes: -1 }, $set: { lastActivityAt: new Date() } }
    );

    if (withdrawn.modifiedCount > 0) {
      await User.findByIdAndUpdate(askerId, { $inc: { reputation: -5 } });
    } else {
      // Guarded add: the $ne filter is re-evaluated under Mongo's document lock,
      // so concurrent double-clicks cannot double-count
      const added = await Doubt.updateOne(
        { _id: doubtId, upvotedBy: { $ne: userId } },
        { $addToSet: { upvotedBy: userId }, $inc: { upvotes: 1 }, $set: { lastActivityAt: new Date() } }
      );
      if (added.modifiedCount > 0) {
        await User.findByIdAndUpdate(askerId, { $inc: { reputation: 5 } });

        // If the user had downvoted before, remove that vote too
        const cleared = await Doubt.updateOne(
          { _id: doubtId, downvotedBy: userId },
          { $pull: { downvotedBy: userId }, $inc: { downvotes: -1 } }
        );
        if (cleared.modifiedCount > 0) {
          await User.findByIdAndUpdate(askerId, { $inc: { reputation: 2 } });
        }
      }
    }

    const fresh = await Doubt.findById(doubtId).select('upvotes downvotes upvotedBy downvotedBy').lean();
    if (!fresh) return res.status(404).json({ message: 'Doubt not found' });
    const uid = userId.toString();
    res.json({
      _id: doubt._id,
      upvotes: fresh.upvotes,
      downvotes: fresh.downvotes,
      netVotes: (fresh.upvotes || 0) - (fresh.downvotes || 0),
      hasUpvoted: fresh.upvotedBy.some(id => id.toString() === uid),
      hasDownvoted: fresh.downvotedBy.some(id => id.toString() === uid)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Downvote a doubt
// @route   POST /api/doubts/:id/downvote
// @access  Private
exports.downvote = async (req, res, next) => {
  try {
    const doubtId = req.params.id;
    const userId = req.user._id;
    const doubt = await Doubt.findById(doubtId).select('askerId').lean();
    if (!doubt) return res.status(404).json({ message: 'Doubt not found' });

    const askerId = doubt.askerId;

    // Atomic toggle: first try to withdraw an existing downvote
    const withdrawn = await Doubt.updateOne(
      { _id: doubtId, downvotedBy: userId },
      { $pull: { downvotedBy: userId }, $inc: { downvotes: -1 }, $set: { lastActivityAt: new Date() } }
    );

    if (withdrawn.modifiedCount > 0) {
      await User.findByIdAndUpdate(askerId, { $inc: { reputation: 2 } });
    } else {
      const added = await Doubt.updateOne(
        { _id: doubtId, downvotedBy: { $ne: userId } },
        { $addToSet: { downvotedBy: userId }, $inc: { downvotes: 1 }, $set: { lastActivityAt: new Date() } }
      );
      if (added.modifiedCount > 0) {
        await User.findByIdAndUpdate(askerId, { $inc: { reputation: -2 } });

        // If the user had upvoted before, remove that vote too
        const cleared = await Doubt.updateOne(
          { _id: doubtId, upvotedBy: userId },
          { $pull: { upvotedBy: userId }, $inc: { upvotes: -1 } }
        );
        if (cleared.modifiedCount > 0) {
          await User.findByIdAndUpdate(askerId, { $inc: { reputation: -5 } });
        }
      }
    }

    const fresh = await Doubt.findById(doubtId).select('upvotes downvotes upvotedBy downvotedBy').lean();
    if (!fresh) return res.status(404).json({ message: 'Doubt not found' });
    const uid = userId.toString();
    res.json({
      _id: doubt._id,
      upvotes: fresh.upvotes,
      downvotes: fresh.downvotes,
      netVotes: (fresh.upvotes || 0) - (fresh.downvotes || 0),
      hasUpvoted: fresh.upvotedBy.some(id => id.toString() === uid),
      hasDownvoted: fresh.downvotedBy.some(id => id.toString() === uid)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle bookmark on a doubt
// @route   POST /api/doubts/:id/bookmark
// @access  Private
exports.toggleBookmark = async (req, res, next) => {
  try {
    const doubtId = req.params.id;
    const userId = req.user._id;
    const exists = await Doubt.findById(doubtId).select('_id').lean();
    if (!exists) return res.status(404).json({ message: 'Doubt not found' });

    const removed = await Doubt.updateOne(
      { _id: doubtId, bookmarkedBy: userId },
      { $pull: { bookmarkedBy: userId } }
    );

    let isBookmarked;
    if (removed.modifiedCount > 0) {
      isBookmarked = false;
    } else {
      await Doubt.updateOne(
        { _id: doubtId, bookmarkedBy: { $ne: userId } },
        { $addToSet: { bookmarkedBy: userId } }
      );
      isBookmarked = true;
    }

    const fresh = await Doubt.findById(doubtId).select('bookmarkedBy').lean();
    res.json({
      _id: exists._id,
      isBookmarked,
      bookmarksCount: fresh.bookmarkedBy.length
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Accept an answer as best answer
// @route   POST /api/doubts/:id/accept/:answerId
// @access  Private (Asker or Admin)
exports.acceptAnswer = async (req, res, next) => {
  try {
    const doubt = await Doubt.findById(req.params.id);
    if (!doubt) return res.status(404).json({ message: 'Doubt not found' });

    const isAsker = doubt.askerId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isAsker && !isAdmin) {
      return res.status(403).json({ message: 'Only the question author or an admin can accept an answer' });
    }

    const answer = await Answer.findById(req.params.answerId);
    if (!answer || answer.doubtId.toString() !== doubt._id.toString()) {
      return res.status(404).json({ message: 'Answer not found for this question' });
    }

    // Toggle acceptance: if already accepted, unaccept it
    if (answer.isAccepted) {
      answer.isAccepted = false;
      await answer.save();

      doubt.hasAcceptedAnswer = false;
      doubt.status = 'open';
      await doubt.save();

      await User.findByIdAndUpdate(answer.answererId, { $inc: { reputation: -15 } });
      return res.json({ message: 'Answer unaccepted', isAccepted: false, answerId: answer._id });
    }

    // Reset any previously accepted answer for this doubt and deduct reputation
    const previousAccepted = await Answer.findOne({ doubtId: doubt._id, isAccepted: true });
    if (previousAccepted && previousAccepted._id.toString() !== answer._id.toString()) {
      previousAccepted.isAccepted = false;
      await previousAccepted.save();
      await User.findByIdAndUpdate(previousAccepted.answererId, { $inc: { reputation: -15 } });
    }

    answer.isAccepted = true;
    await answer.save();

    doubt.hasAcceptedAnswer = true;
    doubt.status = 'resolved';
    await doubt.save();

    // Reward answerer
    await User.findByIdAndUpdate(answer.answererId, { $inc: { reputation: 15 } });

    res.json({ message: 'Answer accepted as best solution', isAccepted: true, answerId: answer._id });
  } catch (error) {
    next(error);
  }
};

// @desc    Generate or return an instant AI-Verified First Responder solution for a doubt
// @route   POST /api/doubts/:id/ai-answer
// @access  Private
exports.generateAiAnswer = async (req, res, next) => {
  let reservedSlot = null;
  try {
    const doubt = await Doubt.findById(req.params.id);
    if (!doubt) {
      return res.status(404).json({ message: 'Doubt not found' });
    }

    const regenerate = Boolean(req.body?.regenerate);
    if (regenerate) {
      const isAsker = doubt.askerId && doubt.askerId.toString() === req.user._id.toString();
      const isAdmin = req.user.role === 'admin';
      if (!isAsker && !isAdmin) {
        return res.status(403).json({
          message: 'Only the question author or an admin can regenerate an existing AI solution.',
        });
      }
    }

    const aiTutor = await ensureAiTutorUser();

    // Check if an AI answer already exists for this doubt
    const existingAiAnswer = await Answer.findOne({
      doubtId: doubt._id,
      $or: [{ isAiGenerated: true }, { answererId: aiTutor._id }]
    }).populate('answererId', 'name profilePhoto reputation badges collegeName isBot');

    if (existingAiAnswer && !regenerate) {
      return res.json({
        ...existingAiAnswer.toObject(),
        comments: [],
        hasUpvoted: false,
        hasDownvoted: false,
        netVotes: (existingAiAnswer.upvotes || 0) - (existingAiAnswer.downvotes || 0),
        alreadyExists: true
      });
    }

    // Atomically enforce daily AI quota before calling Gemini
    const reservation = await reserveAiQuotaSlot(req.user);
    if (!reservation.allowed) {
      return res.status(429).json({
        message: `Daily free AI study quota reached (${FREE_DAILY_LIMIT}/${FREE_DAILY_LIMIT} questions used today). Quota resets at midnight UTC.`,
        quota: {
          isPro: false,
          limit: FREE_DAILY_LIMIT,
          used: reservation.used,
          remaining: 0,
          resetsAt: getNextResetUtc(),
        },
      });
    }
    reservedSlot = reservation;

    const aiSolution = await generateDoubtAiSolution(doubt);

    let savedAnswer;
    if (existingAiAnswer && regenerate) {
      existingAiAnswer.content = aiSolution.content;
      existingAiAnswer.aiModel = aiSolution.aiModel || 'gemini-2.5-flash';
      existingAiAnswer.isAiGenerated = true;
      await existingAiAnswer.save();
      savedAnswer = existingAiAnswer;
    } else {
      savedAnswer = await Answer.create({
        doubtId: doubt._id,
        answererId: aiTutor._id,
        content: aiSolution.content,
        isAiGenerated: true,
        aiModel: aiSolution.aiModel || 'gemini-2.5-flash'
      });
    }

    const populated = await Answer.findById(savedAnswer._id)
      .populate('answererId', 'name profilePhoto reputation badges collegeName isBot');

    res.status(201).json({
      ...populated.toObject(),
      comments: [],
      hasUpvoted: false,
      hasDownvoted: false,
      netVotes: (populated.upvotes || 0) - (populated.downvotes || 0)
    });
  } catch (error) {
    if (reservedSlot && req.user) {
      await releaseAiQuotaSlot(req.user._id, reservedSlot.today);
    }
    next(error);
  }
};

