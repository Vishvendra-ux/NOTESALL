const Question = require('../models/Question');
const { asSafeString } = require('../utils/urlValidator');

exports.list = async (req, res, next) => {
  try {
    const filter = {};
    ['subjectId', 'topic', 'difficulty', 'type'].forEach((key) => {
      const val = asSafeString(req.query[key], '').trim();
      if (val) filter[key] = val;
    });
    const limit = Math.min(100, Math.max(1, parseInt(asSafeString(req.query.limit, '50'), 10) || 50));
    const questions = await Question.find(filter)
      .select('-correctAnswer')
      .sort({ createdAt: -1 })
      .limit(limit);
    res.json(questions);
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { questionText, options, correctAnswer, explanation, topic, difficulty, type, marks, negativeMarks, subjectId } = req.body;
    const created = await Question.create({
      questionText,
      options,
      correctAnswer,
      explanation,
      topic,
      difficulty,
      type,
      marks,
      negativeMarks,
      subjectId,
      createdBy: req.user._id,
    });
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
};
