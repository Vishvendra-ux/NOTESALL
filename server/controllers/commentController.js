const Comment = require('../models/Comment');
const Doubt = require('../models/Doubt');
const Answer = require('../models/Answer');
const { asSafeString } = require('../utils/urlValidator');

exports.create = async (req, res, next) => {
  try {
    const { content, onModel, parentId } = req.body;

    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ message: 'Comment content cannot be empty' });
    }
    if (content.trim().length > 1500) {
      return res.status(400).json({ message: 'Comment must be 1500 characters or less' });
    }
    if (onModel !== 'Doubt' && onModel !== 'Answer') {
      return res.status(400).json({ message: 'onModel must be Doubt or Answer' });
    }
    if (!parentId || typeof parentId !== 'string') {
      return res.status(400).json({ message: 'parentId is required' });
    }

    // Validate parent exists
    const parentExists =
      onModel === 'Doubt'
        ? await Doubt.exists({ _id: parentId })
        : await Answer.exists({ _id: parentId });

    if (!parentExists) return res.status(404).json({ message: `${onModel} not found` });

    const comment = await Comment.create({
      content: content.trim(),
      onModel,
      parentId,
      authorId: req.user._id
    });

    const populated = await Comment.findById(comment._id)
      .populate('authorId', 'name profilePhoto reputation isBot');

    res.status(201).json(populated);
  } catch (error) { next(error); }
};

exports.list = async (req, res, next) => {
  try {
    const parentId = asSafeString(req.query.parentId, '');
    const onModel = asSafeString(req.query.onModel, '');
    if (!parentId || !onModel) {
      return res.status(400).json({ message: 'parentId and onModel are required' });
    }

    const comments = await Comment.find({ parentId, onModel })
      .populate('authorId', 'name profilePhoto reputation isBot')
      .sort({ createdAt: 1 })
      .limit(100);

    res.json(comments);
  } catch (error) { next(error); }
};

